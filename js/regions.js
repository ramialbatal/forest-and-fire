// The famous fire seasons. Each opens a view with that region's own lights, bars and numbers.
// What happened is told in index.html, in <template id="region-...">. Totals come from data/series.json, by the same id.

/**
 * @typedef {object} Region
 * @property {string} id @property {string} button @property {string} name @property {number} year
 * @property {import("./scene/view.js").Place} view
 * @property {(fire: import("./data.js").Fire) => boolean} contains must match regions() in pipeline/website_fires.py
 * @property {boolean} [onPeat] most CO₂ came from peat, which we cannot count
 */

const SOUTH_AMERICA = new Set("AR BO BR CL CO EC GF GY PE PY SR UY VE".split(" "));

/** @type {Region[]} */
export const REGIONS = [
  {
    id: "south-america",
    button: "South America 2024",
    name: "South America",
    year: 2024,
    view: { lon: -60, lat: -17, zoom: 1.2 },
    contains: (fire) => SOUTH_AMERICA.has(fire.country),
  },
  {
    id: "canada",
    button: "Canada 2023",
    name: "Canada",
    year: 2023,
    view: { lon: -98, lat: 58, zoom: 1.45 },
    contains: (fire) => fire.country === "CA",
  },
  {
    id: "australia",
    button: "Australia 2019-20",
    name: "Australia",
    year: 2019,
    view: { lon: 139, lat: -29, zoom: 1.75 },
    contains: (fire) => fire.country === "AU",
  },
  {
    id: "siberia",
    button: "Siberia 2021",
    name: "Siberia",
    year: 2021,
    view: { lon: 112, lat: 62, zoom: 1.35 },
    contains: (fire) => fire.country === "RU" && fire.lon > 60,
  },
  {
    id: "indonesia",
    button: "Indonesia 2015",
    name: "Indonesia",
    year: 2015,
    view: { lon: 117, lat: -3, zoom: 1.8 },
    contains: (fire) => fire.country === "ID",
    onPeat: true,
  },
  {
    id: "amazon",
    button: "Amazon 2010",
    name: "the Amazon",
    year: 2010,
    view: { lon: -61, lat: -7, zoom: 1.55 },
    contains: (fire) => fire.amazon,
  },
];
