// Loading and unpacking the files in data/. They are built by the scripts in pipeline/.

import { makeSeries } from "./model/series.js";

/** @param {string} path @returns {Promise<Response>} */
async function get(path) {
  const response = await fetch(`data/${path}`);
  if (!response.ok) throw new Error(`Could not load data/${path} (${response.status})`);
  return response;
}

/** @param {string} path */
export const loadJson = async (path) => (await get(path)).json();

/** Text of a large file, reporting the bytes received so far. @param {string} path @param {(bytes: number) => void} onProgress */
async function loadText(path, onProgress) {
  const { body } = await get(path);
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    received += value.length;
    text += decoder.decode(value, { stream: true });
    onProgress(received);
  }
}

/** Rows of a simple CSV file (no quotes, first line is the header). @param {string} text */
const parseCsv = (text) => text.trimEnd().split("\n").slice(1).map((line) => line.split(","));

/** @returns {Promise<Record<string, import("./model/series.js").Series>>} the world and each region, by id */
export async function loadSeries() {
  const months = await loadJson("series.json");
  return Object.fromEntries(Object.entries(months).map(([id, values]) => [id, makeSeries(values)]));
}

/**
 * @typedef {object} Fire
 * @property {number} lon @property {number} lat
 * @property {number} start day number @property {number} days how long it lasted
 * @property {number} hectares @property {number} kind position in FOREST_KINDS
 * @property {string} country @property {string} area @property {boolean} amazon
 * @property {string} town @property {number} townKm @property {number} townDirection
 */

/** @param {(bytes: number) => void} onProgress @returns {Promise<Fire[]>} */
export async function loadFires(onProgress) {
  const [text, places] = await Promise.all([loadText("fires.csv", onProgress), loadJson("places.json")]);
  return parseCsv(text).map((c) => ({
    lon: Number(c[0]) / 100,
    lat: Number(c[1]) / 100,
    start: Number(c[2]),
    days: Number(c[3]),
    hectares: Number(c[4]),
    country: c[5],
    area: c[6] === "" ? "" : places.areas[Number(c[6])],
    town: places.towns[Number(c[7])],
    townKm: Number(c[8]),
    townDirection: Number(c[9]),
    kind: Number(c[10]),
    amazon: c[11] === "1",
  }));
}

/**
 * @typedef {object} Idea a square of about 25 km where forest could return
 * @property {number} lon @property {number} lat
 * @property {number} yearly share of the land that burns in a year
 * @property {number} seriousYears years since 2002 in which at least 1% burned
 * @property {number} worstShare percent burned in the worst year @property {number} worstYear
 * @property {number} hectares grazing land @property {number} pasture percent @property {number} crops percent
 * @property {string} country @property {string} area @property {number} growth position in GROWTH
 * @property {string} town @property {number} townKm @property {number} townDirection
 */

/** @returns {Promise<Idea[]>} */
export async function loadIdeas() {
  const text = await (await get("replant.csv")).text();
  return parseCsv(text).map((c) => ({
    lon: Number(c[0]) / 100,
    lat: Number(c[1]) / 100,
    yearly: Number(c[2]) / 1e6,
    seriousYears: Number(c[3]),
    worstShare: Number(c[4]) / 10,
    worstYear: Number(c[5]),
    hectares: Number(c[6]),
    pasture: Number(c[7]),
    crops: Number(c[8]),
    country: c[9],
    area: c[10],
    town: c[11],
    townKm: Number(c[12]),
    townDirection: Number(c[13]),
    growth: Number(c[14]),
  }));
}
