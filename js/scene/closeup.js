// What appears when you zoom in: sharper satellite pictures, borders, and the names of towns and villages.
// Nothing here is downloaded until it is needed.

import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Mesh, SphereGeometry } from "../../vendor/three.js";
import { loadJson } from "../data.js";
import { RADIANS, angleBetween, clamp, toXYZ, turn } from "../model/sphere.js";
import { landMaterial, setPicture } from "./planet.js";

/** Two sets of tiles. from: zoom where they start. size: degrees per tile. keep: most tiles held in memory. */
const LEVELS = [
  { folder: "coarse", from: 2.2, hideBelow: 2, size: 45, keep: 9, radius: 1.0004, segments: 48 },
  { folder: "fine", from: 8, hideBelow: 7, size: 11.25, keep: 10, radius: 1.0006, segments: 16 },
];
const START_ZOOM = 2.2;
const TOWN_SQUARE = 15; // degrees per square of town names
const RETRY_MS = 5000;
const FONT = '"Outfit", system-ui, sans-serif';

/** Smallest town, in people, that gets a name at each zoom. @param {number} zoom */
const smallestTown = (zoom) => (zoom > 13 ? 0 : zoom > 11 ? 5000 : zoom > 8 ? 30_000 : zoom > 6 ? 150_000 : 1e9);
/** Most names on screen at each zoom. @param {number} zoom */
const mostNames = (zoom) => (zoom > 18 ? 34 : zoom > 13 ? 24 : 14);
/** Least important rank of city shown at each zoom (0 is a world city). @param {number} zoom */
const leastRank = (zoom) => (zoom > 13 ? 10 : Math.min(10, Math.floor(Math.log2(zoom) * 2 - 1)));

/** @typedef {[name: string, lon100: number, lat100: number, rankOrPeople: number]} Town largest first in every list */
/** @typedef {{text: string, small: boolean, at: [number, number, number]}} Label */
/** @typedef {{mesh: Mesh | null, lastSeen: number, level: typeof LEVELS[number]}} Tile */

export class CloseUp {
  #view;
  #canvas;
  #pen;
  #step = 0;
  /** @type {{tiles: Record<string, string[]>, towns: Record<string, string>} | null} */
  #index = null;
  /** @type {{coasts: LineSegments, countries: LineSegments, provinces: LineSegments, cities: Town[]} | null} */
  #basemap = null;
  #requested = new Set(); // files on their way or already here
  /** @type {Map<string, Tile>} */
  #tiles = new Map();
  /** @type {Map<string, Town[]>} */
  #towns = new Map();
  /** @type {Label[]} */
  #labels = [];
  #blank = true; // nothing on the canvas, so nothing to clear

  /** @param {import("./view.js").View} view @param {HTMLCanvasElement} canvas for the names, above the globe */
  constructor(view, canvas) {
    this.#view = view;
    this.#canvas = canvas;
    this.#pen = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  }

  /** Work out what should be visible now. Cheap enough to call a few times a second. @param {number} bottom free pixels end here */
  refresh(bottom) {
    this.#step++;
    const { zoom } = this.#view;
    if (zoom > START_ZOOM) {
      this.#request("index", async () => { this.#index = await loadJson("index.json"); });
      this.#request("basemap", () => this.#loadBasemap());
      for (const level of LEVELS) if (zoom >= level.from) this.#refreshTiles(level);
    }
    for (const { mesh, level } of this.#tiles.values()) if (mesh) mesh.visible = zoom > level.hideBelow;
    if (this.#basemap) {
      this.#basemap.coasts.visible = this.#basemap.countries.visible = zoom > START_ZOOM;
      this.#basemap.provinces.visible = zoom > 4;
    }
    this.#labels = zoom > 3.5 ? this.#chooseLabels(bottom) : [];
  }

  /** Load something once; try again later if it fails. @param {string} name @param {() => Promise<void>} load */
  #request(name, load) {
    if (this.#requested.has(name)) return;
    this.#requested.add(name);
    load().catch(() => setTimeout(() => this.#requested.delete(name), RETRY_MS));
  }

  async #loadBasemap() {
    const map = await loadJson("basemap.json");
    this.#basemap = {
      coasts: this.#drawLines(map.coasts, 0x7f9be0, 0.55),
      countries: this.#drawLines(map.countries, 0x9db4f0, 0.7),
      provinces: this.#drawLines(map.provinces, 0x6f86c0, 0.4),
      cities: map.cities,
    };
  }

  /** @param {number[][]} lines each is a start point, then steps, in hundredths of a degree @param {number} color @param {number} opacity */
  #drawLines(lines, color, opacity) {
    const segments = lines.reduce((sum, line) => sum + line.length / 2 - 1, 0);
    const positions = new Float32Array(segments * 6);
    let next = 0;
    for (const line of lines) {
      let [x, y] = line;
      let from = toXYZ(x / 100, y / 100, 1.0009);
      for (let i = 2; i < line.length; i += 2) {
        x += line[i];
        y += line[i + 1];
        const to = toXYZ(x / 100, y / 100, 1.0009);
        positions.set(from, next);
        positions.set(to, next + 3);
        next += 6;
        from = to;
      }
    }
    const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(positions, 3));
    const mesh = new LineSegments(geometry, new LineBasicMaterial({ color, transparent: true, opacity }));
    mesh.renderOrder = 1;
    this.#view.globe.add(mesh);
    return mesh;
  }

  /** Load the closest tiles of one level and let go of the ones we left behind. @param {typeof LEVELS[number]} level */
  #refreshTiles(level) {
    const { centre, lat, reach } = this.#view;
    const { size, folder } = level;
    /** @type {[number, string][]} */
    const near = [];
    for (const name of this.#index?.tiles[folder] ?? []) {
      const [col, row] = name.split("-").map(Number);
      const middle = -180 + (col + 0.5) * size;
      const north = 90 - row * size;
      const closestLon = middle + clamp(turn(middle, centre), -size / 2, size / 2);
      const away = angleBetween(centre, lat, closestLon, clamp(lat, north - size, north));
      if (away < reach) near.push([away, name]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, name] of near.slice(0, level.keep)) {
      const key = `${folder}/${name}`;
      const known = this.#tiles.get(key);
      if (known) known.lastSeen = this.#step;
      else this.#loadTile(key, name, level);
    }
    const all = [...this.#tiles].filter(([, tile]) => tile.level === level).sort((a, b) => a[1].lastSeen - b[1].lastSeen);
    for (const [key, tile] of all.slice(0, Math.max(0, all.length - level.keep))) {
      if (tile.mesh && tile.lastSeen < this.#step) this.#dropTile(key, tile.mesh);
    }
  }

  /** @param {string} key @param {string} name @param {typeof LEVELS[number]} level */
  async #loadTile(key, name, level) {
    /** @type {Tile} */
    const tile = { mesh: null, lastSeen: this.#step, level };
    this.#tiles.set(key, tile);
    const material = landMaterial();
    try {
      await setPicture(material, `data/earth/${key}.webp`, this.#view.renderer);
    } catch {
      setTimeout(() => this.#tiles.delete(key), RETRY_MS);
      return;
    }
    const [col, row] = name.split("-").map(Number);
    const angle = level.size * RADIANS;
    const { radius, segments } = level;
    tile.mesh = new Mesh(new SphereGeometry(radius, segments, segments, col * angle, angle, row * angle, angle), material);
    this.#view.globe.add(tile.mesh);
  }

  /** @param {string} key @param {Mesh} mesh */
  #dropTile(key, mesh) {
    const material = /** @type {import("three").ShaderMaterial} */ (mesh.material);
    this.#view.globe.remove(mesh);
    mesh.geometry.dispose();
    material.uniforms.picture.value.dispose();
    material.dispose();
    this.#tiles.delete(key);
  }

  /** Lists of towns around the centre; files we do not have yet are requested. @param {number} reach degrees */
  #townsNearby(reach) {
    const { centre, lat } = this.#view;
    const index = this.#index?.towns ?? {};
    const sideways = reach / Math.max(0.2, Math.cos(lat * RADIANS));
    const found = [];
    const firstRow = Math.max(0, Math.floor((90 - lat - reach) / TOWN_SQUARE));
    const lastRow = Math.min(180 / TOWN_SQUARE - 1, Math.floor((90 - lat + reach) / TOWN_SQUARE));
    for (let row = firstRow; row <= lastRow; row++) {
      const firstCol = Math.floor((centre + 180 - sideways) / TOWN_SQUARE);
      const lastCol = Math.floor((centre + 180 + sideways) / TOWN_SQUARE);
      for (let col = firstCol; col <= lastCol; col++) {
        const square = `${((col % 24) + 24) % 24}-${row}`;
        const file = index[square];
        const towns = this.#towns.get(square);
        if (towns) found.push(towns);
        else if (file) {
          this.#request(`towns/${file}`, async () => {
            for (const [name, list] of Object.entries(await loadJson(`towns/${file}.json`))) this.#towns.set(name, list);
          });
        }
      }
    }
    return found;
  }

  /** Pick names from the most to the least important, skipping any that would touch another. @param {number} bottom */
  #chooseLabels(bottom) {
    const { zoom, centre, lat, width } = this.#view;
    const reach = this.#view.reach - 2;
    const limit = mostNames(zoom);
    /** @type {Label[]} */
    const labels = [];
    /** @type {{x: number, y: number, width: number}[]} */
    const taken = [];

    const add = (/** @type {Town} */ [text, lon100, lat100], /** @type {boolean} */ small) => {
      const [lon, townLat] = [lon100 / 100, lat100 / 100];
      if (Math.abs(townLat - lat) > reach || angleBetween(centre, lat, lon, townLat) > reach) return;
      const at = toXYZ(lon, townLat, 1.001);
      const spot = this.#view.project(...at);
      if (!spot) return;
      const [x, y] = spot;
      const wide = text.length * (small ? 6.6 : 7.4) + 16;
      const underHeader = y < 152 && x < 330;
      const underButtons = y < 256 && x + wide > width - 66;
      if (x < 4 || x + wide > width || y < 70 || y > bottom || underHeader || underButtons) return;
      const gap = small ? 18 : 20;
      if (taken.some((b) => x < b.x + b.width && x + wide > b.x && Math.abs(y - b.y) < gap)) return;
      taken.push({ x, y, width: wide });
      labels.push({ text, small, at });
    };

    for (const city of this.#basemap?.cities ?? []) {
      if (city[3] > leastRank(zoom) || labels.length >= limit) break;
      add(city, false);
    }
    if (zoom > 5) {
      // Every list is sorted by size, so always taking the largest first element visits all towns in order.
      const lists = this.#townsNearby(this.#view.reach).map((towns) => ({ towns, next: 0 }));
      while (labels.length < limit) {
        let best = null;
        for (const list of lists) {
          const people = list.towns[list.next]?.[3];
          if (people !== undefined && (!best || people > best.towns[best.next][3])) best = list;
        }
        if (!best || best.towns[best.next][3] < smallestTown(zoom)) break;
        add(best.towns[best.next++], true);
      }
    }
    return labels;
  }

  /** Draw the chosen names at their current position. Called every frame. */
  draw() {
    if (!this.#labels.length && this.#blank) return;
    this.#blank = !this.#labels.length;
    const { width, height, pixelRatio } = this.#view;
    const pen = this.#pen;
    const [w, h] = [Math.round(width * pixelRatio), Math.round(height * pixelRatio)];
    if (this.#canvas.width !== w || this.#canvas.height !== h) Object.assign(this.#canvas, { width: w, height: h });
    pen.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = 4;
    pen.strokeStyle = "#070b18";
    for (const { text, small, at } of this.#labels) {
      const spot = this.#view.project(...at);
      if (!spot) continue;
      const [x, y] = spot;
      pen.font = `${small ? "400 12.5px" : "500 14px"} ${FONT}`;
      pen.fillStyle = small ? "#b4c1e6" : "#dfe8ff";
      pen.beginPath();
      pen.arc(x, y, small ? 1.6 : 2.2, 0, 2 * Math.PI);
      pen.fill();
      pen.strokeText(text, x + 7, y);
      pen.fillText(text, x + 7, y);
    }
  }
}
