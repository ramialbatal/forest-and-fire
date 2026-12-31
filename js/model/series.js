// Monthly totals of one place (the world or a region), and what they add up to.

import { FIRST_YEAR, YEARS, dateOf } from "./calendar.js";

/**
 * @typedef {object} Series
 * @property {number[]} area thousand hectares burned, per month
 * @property {number[]} co2 thousand tonnes of CO₂ released, per month
 * @property {number[]} areaPerYear million hectares
 * @property {number[]} co2PerYear million tonnes
 * @property {number} averageArea million hectares in an average year
 */

/** @param {number[]} months @returns {number[]} yearly totals, a thousand times larger unit */
const perYear = (months) =>
  Array.from({ length: YEARS }, (_, y) => months.slice(y * 12, y * 12 + 12).reduce((a, b) => a + b, 0) / 1000);

/** @param {{area: number[], co2: number[]}} months @returns {Series} */
export function makeSeries({ area, co2 }) {
  const areaPerYear = perYear(area);
  return {
    area,
    co2,
    areaPerYear,
    co2PerYear: perYear(co2),
    averageArea: areaPerYear.reduce((a, b) => a + b, 0) / YEARS,
  };
}

/**
 * Totals from 1 January up to a day of the same year: million hectares and million tonnes of CO₂.
 * @param {Series} series @param {number} day
 */
export function yearToDate(series, day) {
  const { year, month, monthDone } = dateOf(day);
  const january = (year - FIRST_YEAR) * 12;
  /** @param {number[]} months */
  const total = (months) => {
    let sum = months[january + month] * monthDone;
    for (let m = 0; m < month; m++) sum += months[january + m];
    return sum / 1000;
  };
  return { area: total(series.area), co2: total(series.co2) };
}

/** How a full year compares with the others: its rank (0 is the largest) and its size relative to the average.
 * @param {Series} series @param {number} year */
export function compareYear(series, year) {
  const area = series.areaPerYear[year - FIRST_YEAR];
  return { rank: series.areaPerYear.filter((other) => other > area).length, ratio: area / series.averageArea };
}
