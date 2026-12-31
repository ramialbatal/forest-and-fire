import assert from "node:assert/strict";
import { test } from "node:test";
import { angleBetween, toXYZ, turn } from "../js/model/sphere.js";
import {
  compareCountry, comparePlace, describeArea, describePlace, describeRegionYear, describeWorldYear, formatChance,
  formatCount, formatHectares, formatTonnes,
} from "../js/model/words.js";

test("numbers are rounded to what people can read", () => {
  assert.equal(formatTonnes(1_412_000_000), "1.4 billion t");
  assert.equal(formatTonnes(85_400_000), "85 million t");
  assert.equal(formatTonnes(1_250_000), "1.3 million t");
  assert.equal(formatTonnes(63_988), "64,000 t");
  assert.equal(formatCount(33_260), "33,000");
  assert.equal(formatCount(1_230_000), "1.2 million");
  assert.equal(formatHectares(8997), "8,997 hectares");
  assert.equal(formatChance(0.004), "under 1%");
  assert.equal(formatChance(0.068), "about 7%");
});

test("sizes are compared with places people know", () => {
  assert.equal(comparePlace(6000), "an area the size of Manhattan");
  assert.equal(comparePlace(8997), "an area about 1½ times Manhattan");
  assert.equal(comparePlace(25_000_000), "an area about 12 times Wales");
  assert.equal(compareCountry(36.7), "Germany");
});

test("years are described against the average", () => {
  assert.equal(describeWorldYear({ rank: 0, ratio: 1.4 }), "Most land of any year");
  assert.equal(describeWorldYear({ rank: 23, ratio: 0.7 }), "Least land of any year");
  assert.equal(describeWorldYear({ rank: 5, ratio: 1.194 }), "19% more land than usual");
  assert.equal(describeWorldYear({ rank: 11, ratio: 1.01 }), "An average year");
  assert.equal(describeRegionYear({ ratio: 2.61 }), "2.6 times its average year");
  assert.equal(describeRegionYear({ ratio: 0.53 }), "47% less than usual");
});

test("places are named by distance, direction, region and country", () => {
  assert.equal(describePlace("Marolambo", 7, 5), "7 km southwest of Marolambo");
  assert.equal(describePlace("Marolambo", 2, 5), "Near Marolambo");
  assert.equal(describePlace("Smith River", 87, 0), "85 km north of Smith River");
  assert.equal(describeArea("Équateur", "CD"), "Équateur, DR Congo");
  assert.equal(describeArea("", "BR"), "Brazil");
  assert.equal(describeArea("", "-1"), "-1");
});

test("the globe turns the short way round", () => {
  assert.equal(turn(170, -170), 20);
  assert.equal(turn(-170, 170), -20);
  assert.equal(Math.round(angleBetween(0, 0, 90, 0)), 90);
  assert.equal(Math.round(angleBetween(10, 90, 200, -90)), 180);
  assert.ok(Math.abs(Math.hypot(...toXYZ(12, 34, 1)) - 1) < 1e-12);
});
