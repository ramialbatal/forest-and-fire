// The timeline counts whole days from 1 January 2002 (day 0) to 31 December 2025.

export const FIRST_YEAR = 2002;
export const YEARS = 24;
const DAY_MS = 86_400_000;
const START = Date.UTC(FIRST_YEAR, 0, 1);

export const MONTHS =
  "January February March April May June July August September October November December".split(" ");

/** Day number of a date. Months count from 1. @param {number} year @param {number} month @param {number} day */
export const dayNumber = (year, month, day) => Math.round((Date.UTC(year, month - 1, day) - START) / DAY_MS);

/** @param {number} year */
export const firstDay = (year) => dayNumber(year, 1, 1);
/** @param {number} year */
export const lastDay = (year) => dayNumber(year + 1, 1, 1) - 1;

export const LAST_DAY = lastDay(FIRST_YEAR + YEARS - 1);

/**
 * The calendar date of a day number, and how far its month has progressed (1 on the last day).
 * @param {number} number
 */
export function dateOf(number) {
  const date = new Date(START + Math.floor(number) * DAY_MS);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { year, month, day, monthDone: day / daysInMonth };
}

/** For example "5 December 2016". @param {number} number */
export function formatDate(number) {
  const { year, month, day } = dateOf(number);
  return `${day} ${MONTHS[month]} ${year}`;
}
