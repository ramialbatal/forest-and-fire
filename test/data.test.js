// Checks that the published data, the page and the pipeline agree with each other.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { totals } from "../js/maps/replant.js";
import { LAST_DAY } from "../js/model/calendar.js";
import { FOREST_KINDS, GROWTH, NOT_COUNTED } from "../js/model/carbon.js";
import { makeSeries } from "../js/model/series.js";
import { loadFires, loadIdeas } from "../js/data.js";
import { REGIONS } from "../js/regions.js";

const read = (/** @type {string} */ path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
globalThis.fetch = async (path) => new Response(read(String(path))); // the loaders read from disk instead of the web

const html = read("index.html");
const months = JSON.parse(read("data/series.json"));
const world = makeSeries(months.world);
const fires = await loadFires(() => {});
const ideas = await loadIdeas();
const sum = (/** @type {number[]} */ list) => list.reduce((a, b) => a + b, 0);

test("every fire is complete and in range", () => {
  for (const fire of fires) {
    const fine = Math.abs(fire.lon) <= 180 && Math.abs(fire.lat) <= 90 && fire.start >= 0 && fire.start <= LAST_DAY
      && fire.days > 0 && fire.hectares >= 1000 && FOREST_KINDS[fire.kind] && fire.town && fire.townDirection < 8;
    assert.ok(fine, JSON.stringify(fire));
  }
});

test("every idea is complete, and no two have the same name", () => {
  for (const idea of ideas) assert.ok(GROWTH[idea.growth] && idea.hectares > 0 && idea.yearly > 0 && idea.town, JSON.stringify(idea));
  const names = ideas.map((idea) => `${idea.townKm} ${idea.townDirection} ${idea.town} ${idea.area}`);
  assert.equal(new Set(names).size, names.length);
});

test("the numbers written on the page match the data", () => {
  const counted = fires.filter((fire) => fire.kind !== NOT_COUNTED).length;
  const says = (/** @type {string} */ text) => assert.ok(html.includes(text), `index.html does not say "${text}"`);
  says(`${counted.toLocaleString("en-GB")} forest fires of 1,000 hectares or more`);
  says(`Another ${(fires.length - counted).toLocaleString("en-GB")} fires are shown in blue`);
  says(`An average year burns ${world.averageArea.toFixed(1)} million hectares`);
  says(`about ${Math.round(sum(world.co2PerYear) / 1000)} billion tonnes of CO₂ from 2002 to 2025`);
  const { area, co2 } = totals(ideas, 1);
  says(`about ${Math.round(co2)} billion tonnes over 30 years if all ${Math.round(area)} million hectares became forest`);
  says(`Our map shows ${makeSeries(months.canada).areaPerYear[2023 - 2002].toFixed(1)} million`);
});

test("what the story says about the worst years is true", () => {
  const ranked = world.co2PerYear.map((co2, i) => ({ co2, year: 2002 + i })).sort((a, b) => b.co2 - a.co2);
  assert.deepEqual(ranked.slice(0, 3).map(({ year }) => year), [2023, 2024, 2003]);
  assert.ok(ranked[1].co2 / ranked[2].co2 < 1.05, "2024 and 2003 are almost level");
});

test("each region has its numbers, its story and at least one fire in its famous year", () => {
  for (const region of REGIONS) {
    assert.equal(months[region.id]?.area.length, 288, region.id);
    assert.ok(html.includes(`<template id="region-${region.id}">`), region.id);
    assert.ok(fires.some(region.contains), region.id);
  }
});

test("the map uses the same CO₂ per hectare as the pipeline", () => {
  const list = /RELEASED = np\.array\(\[([^\]]+)\]\)/.exec(read("pipeline/forest.py"))?.[1];
  assert.deepEqual(list?.split(",").map(Number), FOREST_KINDS.map(({ released }) => released));
});

test("every explanation, window and file the page asks for exists", () => {
  const code = html + readdirSync(new URL("../js", import.meta.url), { recursive: true })
    .filter((file) => String(file).endsWith(".js")).map((file) => read(`js/${file}`)).join("\n");
  for (const [, id] of code.matchAll(/(?:data-sheet=|sheet: )"([^"]+)"/g)) assert.ok(html.includes(`<template id="${id}">`), id);
  for (const [, id] of html.matchAll(/data-open="([^"]+)"/g)) assert.ok(html.includes(`<dialog id="${id}">`), id);
  const { tiles, towns } = JSON.parse(read("data/index.json"));
  for (const [folder, names] of Object.entries(tiles)) {
    const files = new Set(readdirSync(new URL(`../data/earth/${folder}`, import.meta.url)));
    for (const name of names) assert.ok(files.delete(`${name}.webp`), `${folder}/${name}`);
    assert.equal(files.size, 0, `unused files in ${folder}`);
  }
  const townFiles = new Set(readdirSync(new URL("../data/towns", import.meta.url)));
  for (const file of new Set(Object.values(towns))) assert.ok(townFiles.delete(`${file}.json`), String(file));
  assert.equal(townFiles.size, 0, "unused town files");
});
