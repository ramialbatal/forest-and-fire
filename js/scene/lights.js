// The lights on the globe. Both maps use the same shapes, glow, zoom and outline; only the colour rule differs.

import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Points,
  ShaderMaterial, ZeroFactor,
} from "../../vendor/three.js";
import { toXYZ } from "../model/sphere.js";

/** Values of the "flag" attribute. */
export const NORMAL = 0;
export const FREQUENT = 1; // land that burns almost every year: drawn quietly in blue
export const HIDDEN = 2; // outside the region on show

const HEIGHT = 1.0014; // just above the ground, so the globe never cuts through a light
const MAX_PIXELS = 420;

// The same numbers are used below to decide which light was tapped, so keep the two in step.
const VERTEX = (/** @type {string} */ rule) => `
  attribute vec2 look;       // two inputs for the colour rule
  attribute float hectares;
  attribute float flag;
  uniform float day, fireFactor, frequentShown, lightSize, areaSize;
  uniform int selected;
  varying vec3 vColor;
  varying float vAlpha, vHot, vClose, vEdge, vOutline, vFill;

  void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }

  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vClose = smoothstep(4.0, 8.0, 210.0 * areaSize / lightSize);   // 0 far away: soft glow. 1 close by: sharp disc
    vHot = 0.0;
    float size = 2.0 + pow(hectares, 0.42) * 0.105;
    ${rule}
    bool chosen = gl_VertexID == selected;
    if (chosen) { vColor = vec3(1.0); vAlpha = 1.0; vHot = 1.0; size = size * 1.3 + 5.0; }
    float pixels = min(max(size * lightSize, sqrt(hectares) * areaSize), ${MAX_PIXELS}.0);
    gl_PointSize = pixels;
    vEdge = 3.0 / pixels;
    vOutline = chosen ? 1.0 : 0.0;
    vFill = mix(1.0, 0.32, smoothstep(24.0, 110.0, pixels / lightSize));   // large discs are see-through
  }`;

const FRAGMENT = `
  varying vec3 vColor;
  varying float vAlpha, vHot, vClose, vEdge, vOutline, vFill;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float core = smoothstep(0.42, 0.0, r);
    float glow = pow(1.0 - r, 2.4);
    vec3 soft = mix(vColor, vec3(1.0), core * vHot * 0.75) * vAlpha * (core * 0.9 + glow * 0.75);
    float disc = (1.0 - smoothstep(1.0 - vEdge, 1.0, r)) * min(1.0, vAlpha * 0.75 + 0.12) * mix(vFill, 0.22, vOutline);
    float rim = smoothstep(1.0 - 2.0 * vEdge, 1.0 - vEdge, r) * (1.0 - smoothstep(1.0 - vEdge * 0.5, 1.0, r));
    disc = max(disc, rim * mix(min(0.9, vAlpha + 0.1), 1.0, vOutline));
    vec3 solid = mix(vColor, vec3(1.0), vHot * 0.35);
    gl_FragColor = vec4(mix(soft, solid * disc, vClose), disc * vClose);
  }`;

/** Shared by all maps, updated once per frame. */
export const uniforms = {
  day: { value: 0 },
  fireFactor: { value: 1 }, // 1.3 means 30% more fire
  frequentShown: { value: 1 },
  selected: { value: -1 },
  lightSize: { value: 1 },
  areaSize: { value: 0 }, // pixels per square root of a hectare: a circle slightly larger than the real area
};

/**
 * @typedef {object} LightData
 * @property {number} count
 * @property {Float32Array} positions x, y, z per light
 * @property {Float32Array} look two inputs for the colour rule per light
 * @property {Float32Array} hectares
 * @property {Float32Array} flags
 */

/**
 * @template T
 * @param {T[]} items
 * @param {(item: T) => {lon: number, lat: number, look: [number, number], hectares: number, flag?: number}} describe
 * @returns {LightData}
 */
export function makeLightData(items, describe) {
  const count = items.length;
  const data = {
    count,
    positions: new Float32Array(count * 3),
    look: new Float32Array(count * 2),
    hectares: new Float32Array(count),
    flags: new Float32Array(count),
  };
  items.forEach((item, i) => {
    const light = describe(item);
    data.positions.set(toXYZ(light.lon, light.lat, HEIGHT), i * 3);
    data.look.set(light.look, i * 2);
    data.hectares[i] = light.hectares;
    data.flags[i] = light.flag ?? NORMAL;
  });
  return data;
}

export class Lights {
  #flags;
  #highlight;

  /**
   * @param {import("./view.js").View} view @param {LightData} data
   * @param {string} rule GLSL that sets vColor and vAlpha, may set vHot and size, and calls hide() to leave a light out
   */
  constructor(view, data, rule) {
    this.data = data;
    const material = new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX(rule),
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    });
    this.#flags = new BufferAttribute(data.flags, 1);
    const makePoints = () => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(data.positions, 3));
      geometry.setAttribute("look", new BufferAttribute(data.look, 2));
      geometry.setAttribute("hectares", new BufferAttribute(data.hectares, 1));
      geometry.setAttribute("flag", this.#flags);
      const points = new Points(geometry, material);
      points.frustumCulled = false;
      view.globe.add(points);
      return points;
    };
    this.points = makePoints();
    // The chosen light is drawn once more, on top of its neighbours.
    this.#highlight = makePoints();
    this.#highlight.renderOrder = 9;
    this.select(-1);
  }

  /** @param {boolean} visible */
  show(visible) {
    this.points.visible = visible;
    if (!visible) this.#highlight.visible = false;
  }

  /** Draw a ring around one light, or around none with -1. @param {number} index */
  select(index) {
    uniforms.selected.value = index;
    this.#highlight.visible = index >= 0;
    this.#highlight.geometry.setDrawRange(Math.max(index, 0), 1);
  }

  /** @param {(index: number) => number} flagOf */
  setFlags(flagOf) {
    for (let i = 0; i < this.data.count; i++) this.data.flags[i] = flagOf(i);
    this.#flags.needsUpdate = true;
  }

  /**
   * The lights under a finger, best match first. Small lights win over the large ones they sit on.
   * @param {import("./view.js").View} view @param {number} x @param {number} y
   * @param {(index: number) => number} tier -1 cannot be tapped, 0 first choice, 1 only after all others
   * @returns {number[]}
   */
  under(view, x, y, tier) {
    const { count, positions, hectares } = this.data;
    const reach = view.zoom < 4 ? 24 : 14; // forgiving distance in pixels for small lights
    /** @type {[number, number][]} */
    const found = [];
    for (let i = 0; i < count; i++) {
      const rank = tier(i);
      if (rank < 0) continue;
      const at = view.project(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      if (!at) continue;
      const away = Math.hypot(at[0] - x, at[1] - y);
      const size = Math.max(
        (2 + hectares[i] ** 0.42 * 0.105) * uniforms.lightSize.value,
        Math.sqrt(hectares[i]) * uniforms.areaSize.value,
      );
      const radius = Math.min(size, MAX_PIXELS) / 2 / view.pixelRatio;
      if (away <= Math.max(radius, reach)) found.push([rank * 10_000 + Math.max(radius, 14) + away * 0.6, i]);
    }
    return found.sort((a, b) => a[0] - b[0]).slice(0, 99).map(([, i]) => i);
  }
}

const EARTH_RADIUS_KM = 6371;

/** Bring the shared values up to date before drawing. @param {import("./view.js").View} view */
export function updateLights(view) {
  uniforms.lightSize.value = view.lightSize;
  uniforms.areaSize.value = ((view.scale * 0.13) / EARTH_RADIUS_KM) * view.pixelRatio;
}
