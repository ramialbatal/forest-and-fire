// The years: one bar each, a play button, and the numbers for the chosen day.

import { FIRST_YEAR, LAST_DAY, MONTHS, YEARS, dateOf, firstDay, formatDate, lastDay } from "../model/calendar.js";
import { compareYear, yearToDate } from "../model/series.js";
import { clamp } from "../model/sphere.js";
import { compareCountry, describeRegionYear, describeWorldYear } from "../model/words.js";
import { byId, make } from "./dom.js";

const PLAY_SPEED = 146; // days per second: all 24 years in a minute
const DEFAULT_DAY = 8290; // 12 September 2024, the height of the largest fire year
const PLAY_ICON = "M6 3l15 9-15 9z";
const PAUSE_ICON = "M5 3h5v18H5zM14 3h5v18h-5z";

const BAR_HEIGHT = 80;
const LABELLED_YEARS = [0, 6, 12, 18, 23];
const COLOURS = { past: "#e0564e", now: "#ffc46b", nowEmpty: "#6a4a5c", future: "#2c3762", text: "#a3b0d0", ink: "#eef2ff" };

export class Timeline {
  day = DEFAULT_DAY;
  playing = false;
  /** Whether Play has been used, and whether a bar has been tapped: the hint depends on it. */
  used = { play: false, bar: false };

  #untouched = true;
  #speed = PLAY_SPEED;
  #stopAt = LAST_DAY;
  /** @type {import("../regions.js").Region | null} */
  #region = null;
  #series;
  #world;
  #onChange;
  #onTouch;
  #play = byId("play", HTMLButtonElement);
  #slider = byId("day", HTMLInputElement);
  #track = byId("track");
  #bars = byId("bars", HTMLCanvasElement);

  /**
   * @param {import("../model/series.js").Series} world
   * @param {{onChange: () => void, onTouch: () => void}} actions onChange: the day, or whether we are playing, changed.
   *   onTouch: the visitor used the timeline by hand.
   */
  constructor(world, { onChange, onTouch }) {
    this.#world = this.#series = world;
    this.#onChange = onChange;
    this.#onTouch = onTouch;
    this.#slider.max = String(LAST_DAY);
    this.#play.addEventListener("click", () => this.toggle());
    this.#slider.addEventListener("input", () => {
      this.#touch();
      this.setDay(this.#slider.valueAsNumber);
    });
    this.#listenToBars();
  }

  /** Whether all years are playing, rather than one season. */
  get playingAll() {
    return this.playing && this.#stopAt === LAST_DAY;
  }

  /** Show the numbers of one region, or of the world with null.
   * @param {import("../regions.js").Region | null} region @param {import("../model/series.js").Series} series */
  setRegion(region, series) {
    this.#region = region;
    this.#series = series;
    this.setDay(this.day);
  }

  /** @param {number} day */
  setDay(day) {
    this.day = clamp(day, 0, LAST_DAY);
    this.#draw();
    this.#onChange();
  }

  /** Back to how the page opens. */
  reset() {
    this.pause();
    this.#untouched = true;
    this.setDay(DEFAULT_DAY);
  }

  toggle() {
    this.#onTouch();
    if (this.playing) return this.pause();
    if (this.#untouched || this.day >= LAST_DAY - 1) this.day = 0;
    this.used.play = true;
    this.playUntil(LAST_DAY, PLAY_SPEED);
  }

  /** @param {number} stopAt @param {number} speed days per second */
  playUntil(stopAt, speed) {
    this.#untouched = false;
    this.#stopAt = stopAt;
    this.#speed = speed;
    this.#setPlaying(true);
  }

  pause() {
    if (this.playing) this.#setPlaying(false);
  }

  /** @param {number} seconds since the last step */
  update(seconds) {
    if (!this.playing) return;
    const next = this.day + this.#speed * seconds;
    if (next >= this.#stopAt) this.pause();
    this.setDay(Math.min(next, this.#stopAt));
  }

  /** @param {boolean} playing */
  #setPlaying(playing) {
    this.playing = playing;
    this.#play.querySelector("path")?.setAttribute("d", playing ? PAUSE_ICON : PLAY_ICON);
    this.#play.setAttribute("aria-label", playing ? "Pause" : "Play");
    this.#onChange();
  }

  #touch() {
    this.#untouched = false;
    this.pause();
    this.#onTouch();
  }

  /** Tap a bar to see that year complete. Slide across the bars to move through time by hand. */
  #listenToBars() {
    /** @type {number | null} */
    let startX = null;
    let sliding = false;
    const position = (/** @type {PointerEvent} */ event) => {
      const box = this.#track.getBoundingClientRect();
      return clamp(((event.clientX - box.left) / box.width) * YEARS, 0, YEARS - 0.001);
    };
    this.#track.addEventListener("pointerdown", (event) => {
      this.#track.setPointerCapture(event.pointerId);
      startX = event.clientX;
      sliding = false;
      this.#touch();
    });
    this.#track.addEventListener("pointermove", (event) => {
      if (startX === null || (!sliding && Math.abs(event.clientX - startX) < 7)) return;
      sliding = true;
      const at = position(event);
      const year = FIRST_YEAR + Math.floor(at);
      this.setDay(firstDay(year) + (at % 1) * (lastDay(year) - firstDay(year)));
    });
    this.#track.addEventListener("pointerup", (event) => {
      if (startX === null) return;
      startX = null;
      if (sliding) return;
      this.used = { play: true, bar: true };
      this.setDay(lastDay(FIRST_YEAR + Math.floor(position(event))));
    });
    this.#track.addEventListener("pointercancel", () => { startX = null; });
  }

  #draw() {
    const { year, month, day } = dateOf(this.day);
    const burned = yearToDate(this.#series, this.day);
    const complete = !this.playing && this.day >= lastDay(year);
    this.#slider.value = String(this.day);
    this.#slider.setAttribute("aria-valuetext", formatDate(this.day));

    // While the bars move only the numbers change; the comparisons appear once a year is complete.
    const comparison = compareYear(this.#series, year);
    const ending = !complete ? ` by ${day} ${MONTHS[month]}`
      : this.#region ? `, ${describeRegionYear(comparison)}`
      : `, about the size of ${compareCountry(burned.area)}`;
    const decimals = this.#series.averageArea < 1 ? 2 : 1;
    byId("area").textContent = `${burned.area.toFixed(decimals)} million hectares`;
    byId("when").replaceChildren("burned in ", make("strong", "", String(year)), ending);
    byId("co2").textContent = this.#region
      ? this.#regionCo2(this.#region, burned.co2, year, complete)
      : `${complete ? `${describeWorldYear(comparison)}. ` : ""}~${(burned.co2 / 1000).toFixed(1)} billion t CO₂`;
    this.#drawBars(year - FIRST_YEAR, burned.area, complete);
  }

  /** @param {import("../regions.js").Region} region @param {number} co2 million tonnes @param {number} year @param {boolean} complete */
  #regionCo2(region, co2, year, complete) {
    // One unit per region, so the number is easy to follow while it runs.
    const inBillions = Math.max(...this.#series.co2PerYear) >= 1000;
    const amount = inBillions ? `${(co2 / 1000).toFixed(1)} billion`
      : co2 < 10 ? `${co2.toFixed(1)} million`
      : `${complete && co2 >= 100 ? Math.round(co2 / 10) * 10 : Math.round(co2)} million`;
    const share = Math.round((co2 / this.#world.co2PerYear[year - FIRST_YEAR]) * 100);
    return `~${amount} t CO₂${region.onPeat ? ", without peat" : complete ? `, ${share}% of the world's` : ""}`;
  }

  /** One bar per year, as tall as the land burned. The current bar fills as the months pass.
   * @param {number} now current year, counted from 2002 @param {number} area burned so far @param {boolean} complete */
  #drawBars(now, area, complete) {
    const canvas = this.#bars;
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    if (!width) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    Object.assign(canvas, { width: width * ratio, height: height * ratio });
    const pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    pen.scale(ratio, ratio);
    const floor = BAR_HEIGHT + 4;
    const slot = width / YEARS;
    const perArea = BAR_HEIGHT / Math.max(...this.#series.areaPerYear);

    this.#series.areaPerYear.forEach((total, year) => {
      const filled = year === now ? area : year < now || complete ? total : 0;
      const [x, w] = [(year + 0.14) * slot, slot * 0.72];
      pen.fillStyle = year === now ? COLOURS.nowEmpty : COLOURS.future;
      pen.fillRect(x, floor, w, -total * perArea);
      pen.fillStyle = year === now ? COLOURS.now : COLOURS.past;
      pen.fillRect(x, floor, w, -filled * perArea);
    });

    if (complete) {
      const y = floor - this.#series.averageArea * perArea;
      pen.strokeStyle = COLOURS.ink;
      pen.lineWidth = 1.5;
      pen.setLineDash([4, 4]);
      pen.beginPath();
      pen.moveTo(0, y);
      pen.lineTo(width, y);
      pen.stroke();
    }

    pen.font = '500 13px "Outfit", system-ui, sans-serif';
    pen.textAlign = "center";
    const label = (/** @type {number} */ year) => clamp((year + 0.5) * slot, 16, width - 16);
    const write = (/** @type {number} */ year) => pen.fillText(String(FIRST_YEAR + year), label(year), height - 4);
    pen.fillStyle = COLOURS.text;
    LABELLED_YEARS.filter((year) => Math.abs(label(year) - label(now)) >= 36).forEach(write);
    pen.fillStyle = COLOURS.ink;
    write(now);
  }
}
