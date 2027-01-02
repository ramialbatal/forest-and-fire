// All carbon arithmetic. Every constant names its source; the page explains each one in plain words.

/**
 * What one hectare of each kind of forest does, in tonnes of CO₂.
 * released: lost when it burns. Tropical: Withey et al. 2018 and Silva et al. 2020. Temperate, Mediterranean and other
 *   northern: van Leeuwen et al. 2014. North America: 3.55 kg of carbon per square metre, Veraverbeke et al. 2021.
 *   Eastern Siberia: Delcourt et al. 2025.
 * absorbed: taken up per year when healthy. Harris et al. 2021, spread over FAO forest areas.
 * docs/method.md, section 3, shows how each was converted to CO₂.
 * The position in this list is the "kind" column of data/fires.csv; pipeline/forest.py uses the same released values.
 */
export const FOREST_KINDS = [
  { name: "", released: 0, absorbed: 0 }, // burns almost every year, so not counted as forest
  { name: "tropical", released: 34, absorbed: 3.8 },
  { name: "temperate", released: 95, absorbed: 4 },
  { name: "Mediterranean", released: 46, absorbed: 4 },
  { name: "northern", released: 52, absorbed: 2.2 },
  { name: "northern", released: 113, absorbed: 2.2 }, // North America
  { name: "northern", released: 102, absorbed: 2.2 }, // eastern Siberia
];
export const NOT_COUNTED = 0;

/** Our assumption: after a fire, uptake returns evenly over 20 years, which adds up to 10 full years lost. Amiro et al. 2010
 * found most burned North American forests absorbing again after 10 to 20 years. */
export const YEARS_LOST = 10;

/** Tonnes of CO₂ a typical US petrol car emits in a year (US EPA). */
const CAR_PER_YEAR = 4.6;
/** @param {number} tonnes CO₂ per year */
export const carsFor = (tonnes) => tonnes / CAR_PER_YEAR;

/**
 * Growth of returning forest: tonnes of trunks, branches and leaves per hectare per year, in the first 20 years and
 * after that (Requena Suarez et al. 2019, Table 1). Position = "growth" column of data/replant.csv.
 */
export const GROWTH = [
  [5.55, 2.5], // humid tropics, Americas
  [5.25, 2.2], // humid tropics, Africa
  [2.9, 2.7], // humid tropics, Asia-Pacific
  [3.9, 1.6], // dry tropics
  [4.4, 1.8], // tropical pine and mountain forest
  [2.5, 1.0], // subtropics
];
/** From dry wood to CO₂: 47% carbon, 44/12 from carbon to CO₂, plus 25% for roots. */
export const CO2_PER_WOOD = 0.47 * (44 / 12) * 1.25;

export const HORIZON = 30; // years
/** Places more likely than this to burn within 30 years are not suggested. */
export const MAX_CHANCE = 0.2;

/** Tonnes of CO₂ held per hectare after this many years of undisturbed growth. @param {number} growth @param {number} age */
export function stored(growth, age) {
  const [young, older] = GROWTH[growth];
  return CO2_PER_WOOD * (Math.min(age, 20) * young + Math.max(age - 20, 0) * older);
}

/** Chance that a given spot burns at least once in 30 years. @param {number} yearly share that burns each year */
export const chanceOfFire = (yearly) => 1 - (1 - yearly) ** HORIZON;

/**
 * Expected CO₂ per hectare after 30 years, when a share of the land burns every year and starts again from zero.
 * @param {number} growth row of GROWTH @param {number} yearly share that burns each year
 */
export function regrowth(growth, yearly) {
  const undisturbed = stored(growth, HORIZON);
  let expected = (1 - yearly) ** HORIZON * undisturbed;
  for (let age = 0; age < HORIZON; age++) expected += yearly * (1 - yearly) ** age * stored(growth, age);
  return { undisturbed, expected, lostToFire: 1 - expected / undisturbed };
}
