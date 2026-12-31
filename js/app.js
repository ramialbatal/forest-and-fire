// Forest and Fire: a globe of the world's forest fires, and of places where forest could return.
//
// This file connects the parts. The rest is split by job:
//   model/  calculations and wording, with no knowledge of the page (unit tested)
//   scene/  everything drawn on the globe
//   maps/   the two maps: how their lights look, and what their cards say
//   ui/     the panel, card, windows and story around the globe

import { loadFires, loadIdeas, loadSeries } from "./data.js";
import { FiresMap } from "./maps/fires.js";
import { MORE_FIRE, ReplantMap } from "./maps/replant.js";
import { firstDay, lastDay } from "./model/calendar.js";
import { clamp } from "./model/sphere.js";
import { REGIONS } from "./regions.js";
import { CloseUp } from "./scene/closeup.js";
import { listenToGestures } from "./scene/gestures.js";
import { uniforms, updateLights } from "./scene/lights.js";
import { addPlanet } from "./scene/planet.js";
import { View, prefersCalm } from "./scene/view.js";
import { Card } from "./ui/card.js";
import { listenToDialogs } from "./ui/dialogs.js";
import { byId, make, setPressed } from "./ui/dom.js";
import { Hint } from "./ui/hint.js";
import { Story, storySeen } from "./ui/story.js";
import { Timeline } from "./ui/timeline.js";

/** @typedef {FiresMap | ReplantMap} AnyMap */

const BUTTON_ZOOM = 1.9; // how much one press of + or - changes the zoom
const SEASON_SPEED = 60; // days per second when a famous season plays
const NOTICED_ZOOM = 1.6; // zoomed in this far, the visitor clearly knows how
const DRIFT = 3; // degrees per second
const REFRESH_EVERY = 14; // frames between updates of names and tiles

const status = byId("status");

function start(/** @type {View} */ view, /** @type {Awaited<ReturnType<typeof loadSeries>>} */ series) {
  const panel = byId("panel");
  const hint = new Hint();
  const closeUp = new CloseUp(view, byId("names", HTMLCanvasElement));

  const timeline = new Timeline(series.world, {
    onChange: () => {
      uniforms.day.value = timeline.day;
      if (story.active) story.showDay(timeline.day);
      updateHint();
    },
    onTouch: () => {
      select([]);
      markSeason(null);
    },
  });

  const fires = new FiresMap(view, () => timeline.day, () =>
    loadFires((bytes) => { status.textContent = `Loading fires… ${(bytes / 1e6).toFixed(1)} MB`; }));
  const replant = new ReplantMap(view, loadIdeas);
  const maps = { fires, replant };
  /** @type {AnyMap} */
  let map = fires;
  let lightsOn = true;
  /** @type {import("./regions.js").Region | null} */
  let region = null;
  /** Lights under the last tap, and which of them is open. */
  let found = { lights: /** @type {number[]} */ ([]), position: 0 };

  // ---------------------------------------------------------------- choosing a light

  const card = new Card({
    onClose: () => select([]),
    onNext: () => select(found.lights, (found.position + 1) % found.lights.length),
  });

  /** Open the card of one of these lights, or close it when there are none. @param {number[]} lights @param {number} [position] */
  function select(lights, position = 0) {
    found = { lights, position };
    const light = lights[position] ?? -1;
    map.lights?.select(light);
    if (light < 0) card.hide();
    else {
      hint.tapped();
      card.show(map.card(light));
      card.offerNext(map.word, position, view.zoom < 4 ? 1 : lights.length);
      if (view.zoom >= 2) reveal(light);
    }
    updateHint();
  }

  /** Move the globe up a little when the card covers the chosen light. @param {number} light */
  function reveal(light) {
    const { positions } = /** @type {import("./scene/lights.js").Lights} */ (map.lights).data;
    const at = view.project(positions[light * 3], positions[light * 3 + 1], positions[light * 3 + 2]);
    const box = card.box;
    const lowest = box.top - 34;
    if (!at || lowest < 140 || at[0] < box.left || at[0] > box.right || at[1] < lowest) return;
    const target = clamp((150 + box.top) / 2, 120, lowest);
    const degrees = ((at[1] - target) * (180 / Math.PI)) / view.scale;
    view.flyTo({ lon: view.lon, lat: view.lat - degrees, zoom: view.zoom });
  }

  // ---------------------------------------------------------------- maps, regions and seasons

  function showLights() {
    for (const each of Object.values(maps)) each.lights?.show(each === map && lightsOn);
  }

  /** Make a map the current one, loading it the first time. @param {AnyMap} next */
  function switchTo(next) {
    select([]);
    timeline.pause();
    map = next;
    showRegion(null);
    document.body.dataset.map = map.id;
    byId("title").textContent = map.title;
    for (const button of mapButtons) setPressed(button, button.dataset.map === map.id);
    showLights();
    layout();
    load(map);
  }

  /** @param {AnyMap} wanted */
  async function load(wanted) {
    if (wanted.lights || loading.has(wanted)) return;
    loading.add(wanted);
    try {
      await wanted.load();
      if (wanted === replant) showTotals();
      status.textContent = "";
    } catch (error) {
      console.error(error);
      status.textContent = "This map did not load. Tap its button to try again.";
    }
    loading.delete(wanted);
    showLights();
    updateHint();
  }
  /** @type {Set<AnyMap>} */
  const loading = new Set();

  /** Limit lights, bars and numbers to one region, or go back to the whole world with null. @param {typeof region} next */
  function showRegion(next) {
    if (next === region) return;
    region = next;
    markSeason(null);
    byId("region").hidden = !region;
    byId("title").textContent = region ? `Fires in ${region.name}` : map.title;
    if (region) {
      const what = byId("region-story");
      what.dataset.sheet = `region-${region.id}`;
      what.textContent = `What happened in ${region.year}?`;
    }
    fires.showRegion(region);
    timeline.setRegion(region, series[region?.id ?? "world"]);
    layout();
  }

  /** @param {import("./regions.js").Region} season */
  function playSeason(season) {
    select([]);
    timeline.pause();
    showRegion(season);
    markSeason(season);
    view.flyTo(season.view);
    timeline.setDay(firstDay(season.year));
    timeline.playUntil(lastDay(season.year), SEASON_SPEED);
  }

  /** @param {typeof region} season */
  function markSeason(season) {
    seasonButtons.forEach((button, i) => setPressed(button, REGIONS[i] === season));
  }

  /** @param {number} factor */
  function setFireFactor(factor) {
    replant.setFactor(factor);
    setPressed(byId("fire-today"), factor === 1);
    setPressed(byId("fire-more"), factor !== 1);
    byId("fire-reset").hidden = factor === 1;
    showTotals();
    if (map === replant) select(found.lights, found.position);
  }

  function showTotals() {
    const { area, co2 } = replant.totals;
    byId("replant-area").textContent = `${Math.round(area)} million hectares`;
    byId("replant-co2").textContent = `~${Math.round(co2)} billion tonnes of CO₂`;
  }

  // ---------------------------------------------------------------- the space around the globe

  function layout() {
    view.layout(story.active ? story.height : panel.offsetHeight);
    timeline.setDay(timeline.day); // the bars may have a new width
  }

  function updateHint() {
    hint.update({
      busy: timeline.playing || story.active || found.lights.length > 0 || !map.lights,
      tryBars: map === fires && timeline.used.play && !timeline.used.bar,
    });
  }

  /** Zooming by hand pauses the film, so there is time to look around. */
  function onZoom() {
    timeline.pause();
    if (view.zoom > NOTICED_ZOOM) {
      hint.zoomed();
      updateHint();
    }
  }

  // ---------------------------------------------------------------- the story

  const story = new Story({
    timeline,
    show: (id, on) => {
      lightsOn = on;
      if (map === maps[id]) showLights();
      else switchTo(maps[id]);
    },
    flyTo: (place, seconds) => view.flyTo(place, seconds),
    onLayout: layout,
    onStart: () => {
      select([]);
      showRegion(null);
      uniforms.frequentShown.value = 0;
    },
    onEnd: (id) => {
      uniforms.frequentShown.value = 1;
      lightsOn = true;
      timeline.reset();
      switchTo(maps[id]);
      view.flyTo(map.view);
    },
  });

  // ---------------------------------------------------------------- buttons

  const mapButtons = [...document.querySelectorAll("button[data-map]")].filter((b) => b instanceof HTMLButtonElement);
  for (const button of mapButtons) {
    button.addEventListener("click", () => {
      switchTo(maps[/** @type {keyof typeof maps} */ (button.dataset.map)]);
      view.flyTo(map.view); // every map opens on the whole globe, at its own starting place
    });
  }

  const seasonButtons = REGIONS.map((season) => {
    const button = make("button", "", season.button);
    button.dataset.close = "";
    button.addEventListener("click", () => playSeason(season));
    return button;
  });
  byId("seasons").replaceChildren(...seasonButtons);
  markSeason(null);

  byId("region-close").addEventListener("click", () => {
    select([]);
    timeline.pause();
    showRegion(null);
    view.flyTo(fires.view);
  });
  byId("fire-today").addEventListener("click", () => setFireFactor(1));
  byId("fire-more").addEventListener("click", () => setFireFactor(MORE_FIRE));
  byId("fire-reset").addEventListener("click", () => setFireFactor(1));
  byId("zoom-in").addEventListener("click", () => {
    hint.zoomed();
    timeline.pause();
    view.zoomBy(BUTTON_ZOOM);
  });
  byId("zoom-out").addEventListener("click", () => {
    timeline.pause();
    view.zoomBy(1 / BUTTON_ZOOM);
  });

  listenToDialogs(() => timeline.pause());
  const gestures = listenToGestures(byId("globe", HTMLCanvasElement), view, {
    onZoom,
    onTap: (x, y) => select(map.lights?.under(view, x, y, map.tier) ?? []),
    onSpace: () => { if (map === fires) timeline.toggle(); },
  });
  addEventListener("resize", layout);
  document.fonts.ready.then(layout);

  // ---------------------------------------------------------------- start

  addPlanet(view);
  switchTo(fires);
  if (!storySeen()) story.start();

  let frames = 0;
  let before = performance.now();
  view.renderer.setAnimationLoop((now) => {
    const seconds = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (fires.lights) timeline.update(seconds);
    // The Earth turns slowly while all years play, unless the visitor is looking at something.
    const watching = region || found.lights.length || view.zoom >= 1.5 || prefersCalm();
    if (timeline.playingAll && !watching) view.lon += DRIFT * seconds;
    view.update(seconds, gestures.held);
    updateLights(view);
    if (frames++ % REFRESH_EVERY === 0) closeUp.refresh(view.height - panel.offsetHeight);
    view.render();
    closeUp.draw();
  });

  return { view, timeline, story, maps };
}

/** @returns {View | null} */
function createView() {
  try {
    return new View(byId("globe", HTMLCanvasElement));
  } catch {
    status.textContent = "This globe needs WebGL, which is switched off in this browser.";
    return null;
  }
}

const view = createView();
/** The running page, for the browser console and scripts/smoke.js. Null if it could not start. */
export const app = view && await loadSeries().then((series) => start(view, series), (error) => {
  console.error(error);
  status.textContent = "The fire data did not load. Please reload the page.";
  return null;
});
