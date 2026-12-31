// Turning numbers into words people can picture.

import { YEARS } from "./calendar.js";

/** @param {number} n */
export const withCommas = (n) => n.toLocaleString("en-GB");
/** Two meaningful digits. @param {number} n */
const roughly = (n) => Number(n.toPrecision(2));

/** For example "1.4 billion t", "85 million t", "9,800 t". @param {number} tonnes */
export function formatTonnes(tonnes) {
  if (tonnes >= 1e9) return `${(tonnes / 1e9).toFixed(1)} billion t`;
  if (tonnes >= 1e7) return `${Math.round(tonnes / 1e6)} million t`;
  if (tonnes >= 1e6) return `${(tonnes / 1e6).toFixed(1)} million t`;
  return `${withCommas(roughly(tonnes))} t`;
}

/** For example "33,000" or "1.2 million". @param {number} n */
export function formatCount(n) {
  if (n >= 1e7) return `${Math.round(n / 1e6)} million`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return withCommas(roughly(n));
}

/** @param {number} hectares */
export const formatHectares = (hectares) =>
  `${hectares >= 1e6 ? `${(hectares / 1e6).toFixed(1)} million` : withCommas(hectares)} hectares`;

/** A chance between 0 and 1, for example "about 7%". @param {number} share */
export const formatChance = (share) => (share < 0.01 ? "under 1%" : `about ${Math.round(share * 100)}%`);

/** Well-known places by size in hectares, largest first. @type {[number, string][]} */
const PLACES = [
  [2_078_000, "Wales"],
  [1_045_000, "Lebanon"],
  [258_600, "Luxembourg"],
  [157_000, "Greater London"],
  [10_500, "the city of Paris"],
  [5_900, "Manhattan"],
  [340, "New York's Central Park"],
];

/** For example "an area about 1½ times Manhattan". @param {number} hectares */
export function comparePlace(hectares) {
  const [size, name] = PLACES.find(([size]) => hectares >= size) ?? PLACES[PLACES.length - 1];
  const times = hectares / size;
  if (times < 1.15) return `an area the size of ${name}`;
  const halves = Math.round(times * 2) / 2;
  const count = times >= 10 ? Math.round(times) : `${Math.floor(halves)}${halves % 1 ? "½" : ""}`;
  return `an area about ${count} times ${name}`;
}

/** Countries by size in million hectares, chosen so that every year on the map has a close match. @type {[number, string][]} */
const COUNTRIES = [
  [17.6, "Uruguay"],
  [19.7, "Senegal"],
  [20.8, "Belarus"],
  [23.7, "Laos"],
  [24.4, "the UK"],
  [26.8, "New Zealand"],
  [30.2, "Italy"],
  [33.1, "Vietnam"],
  [35.8, "Germany"],
];
/** The country closest in size. @param {number} area million hectares */
export function compareCountry(area) {
  const gap = (/** @type {number} */ size) => Math.abs(Math.log(size / area));
  return COUNTRIES.reduce((best, next) => (gap(next[0]) < gap(best[0]) ? next : best))[1];
}

/** How the world's year compares with the others. @param {{rank: number, ratio: number}} comparison */
export function describeWorldYear({ rank, ratio }) {
  if (rank === 0) return "Most land of any year";
  if (rank === YEARS - 1) return "Least land of any year";
  const percent = Math.round((ratio - 1) * 100);
  if (Math.abs(percent) < 2) return "An average year";
  return `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"} land than usual`;
}

/** How a region's year compares with its own average. @param {{ratio: number}} comparison */
export function describeRegionYear({ ratio }) {
  if (ratio >= 1.5) return `${Number(ratio.toFixed(1))} times its average year`;
  const percent = Math.round((ratio - 1) * 100);
  if (Math.abs(percent) < 2) return "an average year";
  return `${Math.abs(percent)}% ${percent > 0 ? "more" : "less"} than usual`;
}

const DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];

/** For example "18 km southwest of Khomustakh". @param {string} town @param {number} km @param {number} direction 0 to 7 */
export function describePlace(town, km, direction) {
  if (km < 4) return `Near ${town}`;
  const rounded = km < 20 ? km : km < 100 ? Math.round(km / 5) * 5 : Math.round(km / 10) * 10;
  return `${rounded} km ${DIRECTIONS[direction]} of ${town}`;
}

/** Shorter or clearer names than the browser's own. @type {Record<string, string>} */
const COUNTRY_NAMES = { CD: "DR Congo", CG: "Republic of the Congo", CI: "Côte d'Ivoire", MM: "Myanmar", ZZ: "Coastal area" };
const browserNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });

/** @param {string} code two letters */
function countryName(code) {
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  try {
    return browserNames.of(code) ?? code;
  } catch {
    return code; // Natural Earth uses codes such as "-1" for disputed areas
  }
}

/** For example "Sakha Republic, Russia". @param {string} area @param {string} code */
export function describeArea(area, code) {
  const country = countryName(code);
  return area && area !== country ? `${area}, ${country}` : country;
}
