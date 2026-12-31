import assert from "node:assert/strict";
import { test } from "node:test";
import { CO2_PER_WOOD, HORIZON, carsFor, chanceOfFire, regrowth, stored } from "../js/model/carbon.js";

const near = (/** @type {number} */ a, /** @type {number} */ b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not close to ${b}`);

test("a forest grows at one speed for 20 years and at another after that", () => {
  near(stored(0, 10), CO2_PER_WOOD * 55.5);
  near(stored(0, 30), CO2_PER_WOOD * (20 * 5.55 + 10 * 2.5));
});

test("the chance of fire adds up over 30 years", () => {
  assert.equal(chanceOfFire(0), 0);
  assert.equal(chanceOfFire(1), 1);
  near(chanceOfFire(0.01), 0.2603, 1e-4);
});

test("without fire nothing is lost, and with certain fire nothing is left", () => {
  assert.equal(regrowth(0, 0).lostToFire, 0);
  near(regrowth(0, 1).expected, 0);
});

test("the formula agrees with following many patches of forest year by year", () => {
  const [growth, yearly, patches] = [3, 0.02, 40_000];
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same numbers on every run
  let total = 0;
  for (let patch = 0; patch < patches; patch++) {
    let age = 0;
    for (let year = 0; year < HORIZON; year++) age = random() < yearly ? 0 : age + 1;
    total += stored(growth, age);
  }
  const { expected } = regrowth(growth, yearly);
  near(total / patches, expected, expected * 0.01);
});

test("a typical car emits 4.6 tonnes a year", () => near(carsFor(46), 10));
