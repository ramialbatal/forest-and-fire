import assert from "node:assert/strict";
import { test } from "node:test";
import { LAST_DAY, dateOf, dayNumber, firstDay, formatDate, lastDay } from "../js/model/calendar.js";
import { compareYear, makeSeries, yearToDate } from "../js/model/series.js";

test("days count from 1 January 2002 to 31 December 2025", () => {
  assert.equal(dayNumber(2002, 1, 1), 0);
  assert.equal(formatDate(LAST_DAY), "31 December 2025");
  assert.equal(lastDay(2004) - firstDay(2004), 365); // a leap year
});

test("a moment within a day belongs to that day", () => {
  assert.deepEqual(dateOf(31.9), { year: 2002, month: 1, day: 1, monthDone: 1 / 28 });
});

// 1,000 thousand hectares every month, twice as much in the second year
const area = Array.from({ length: 288 }, (_, month) => (month >= 12 && month < 24 ? 2000 : 1000));
const series = makeSeries({ area, co2: area });

test("totals grow through the year and start again in January", () => {
  assert.equal(yearToDate(series, dayNumber(2002, 1, 31)).area, 1);
  assert.equal(yearToDate(series, dayNumber(2002, 6, 15)).area, 5.5);
  assert.equal(yearToDate(series, lastDay(2002)).area, 12);
  assert.equal(yearToDate(series, lastDay(2003)).area, 24);
  assert.ok(yearToDate(series, firstDay(2004)).area < 0.1);
});

test("years are compared with the average and with each other", () => {
  assert.equal(series.averageArea, 12.5);
  assert.deepEqual(compareYear(series, 2003), { rank: 0, ratio: 24 / 12.5 });
  assert.equal(compareYear(series, 2002).rank, 1);
});
