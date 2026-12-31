// The camera and the globe it looks at: where we are, flying to a place, and turning places into screen positions.

import { Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "../../vendor/three.js";
import { RADIANS, clamp, turn } from "../model/sphere.js";

const FIELD_OF_VIEW = 35; // degrees, top to bottom
const HALF_VIEW = Math.tan((FIELD_OF_VIEW / 2) * RADIANS);
const HEADER_HEIGHT = 70; // pixels kept free above the globe
const MAX_ZOOM = 40;

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Whether the visitor asked their device for less movement. */
export const prefersCalm = () => calm.matches;

/** @typedef {{lon: number, lat: number, zoom: number}} Place */

export class View {
  lon = -59;
  lat = -13;
  zoom = 1; // 1 shows the whole globe
  width = 1;
  height = 1;
  /** Pixels per Earth radius at the point below the camera. */
  scale = 1;
  /** Base size of the lights, in device pixels. */
  lightSize = 1;

  #speed = { lon: 0, lat: 0 };
  /** @type {{from: Place, to: Place, seconds: number, done: number} | null} */
  #flight = null;
  #distance = 3.6; // from the centre of the globe, at zoom 1
  #shift = 0; // pixels the globe sits below the middle of the screen
  #globeLightSize = 1;
  #scene = new Scene();
  #camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50);
  #point = new Vector3();

  /** @param {HTMLCanvasElement} canvas Throws if the browser has no WebGL. */
  constructor(canvas) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.pixelRatio = Math.min(devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    /** Everything that turns with the Earth goes in here. */
    this.globe = new Group();
    this.#scene.add(this.globe);
  }

  /** Things that stay put while the Earth turns. @param {import("three").Object3D} object */
  addFixed(object) {
    this.#scene.add(object);
  }

  /** Fit the globe between the header and the panel below. @param {number} panelHeight pixels */
  layout(panelHeight) {
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setSize(this.width, this.height, false);
    const free = Math.max(200, this.height - panelHeight - HEADER_HEIGHT);
    const diameter = Math.min(this.width, free) * 1.02;
    this.#distance = 1 / Math.sin(Math.atan((HALF_VIEW * diameter) / this.height));
    this.#shift = HEADER_HEIGHT + free / 2 - this.height / 2;
    this.#globeLightSize = this.pixelRatio * clamp(diameter / 520, 0.8, 1.5);
    this.#camera.aspect = this.width / this.height;
    this.#place();
  }

  /** @param {Place} to @param {number} [seconds] */
  flyTo(to, seconds = 1.4) {
    this.stop();
    const from = { lon: this.lon, lat: this.lat, zoom: this.zoom };
    this.#flight = { from, to: { ...to, lon: this.lon + turn(this.lon, to.lon) }, seconds, done: 0 };
  }

  /** @param {number} factor */
  zoomBy(factor) {
    this.flyTo({ lon: this.lon, lat: this.lat, zoom: clamp(this.zoom * factor, 1, MAX_ZOOM) }, 1);
  }

  /** Zoom at once, without flying. @param {number} zoom */
  setZoom(zoom) {
    this.zoom = clamp(zoom, 1, MAX_ZOOM);
  }

  /** Turn the globe with a finger; it keeps gliding when let go. @param {number} dx pixels @param {number} dy pixels */
  drag(dx, dy) {
    const degrees = ((1 + 0.8 / this.zoom) / RADIANS / this.scale);
    this.#speed = { lon: -dx * degrees, lat: dy * degrees };
    this.lon += this.#speed.lon;
    this.lat += this.#speed.lat;
  }

  /** Stop flying and gliding. */
  stop() {
    this.#flight = null;
    this.#speed = { lon: 0, lat: 0 };
  }

  /** Move one step forward in time. @param {number} seconds since the last step @param {boolean} held a finger is down */
  update(seconds, held) {
    const flight = this.#flight;
    if (flight) {
      flight.done = prefersCalm() ? 1 : Math.min(1, flight.done + seconds / flight.seconds);
      const eased = 1 - (1 - flight.done) ** 3;
      const between = (/** @type {keyof Place} */ key) => flight.from[key] + (flight.to[key] - flight.from[key]) * eased;
      this.lon = between("lon");
      this.lat = between("lat");
      this.zoom = between("zoom");
      if (flight.done === 1) this.#flight = null;
    } else if (!held) {
      this.lon += this.#speed.lon;
      this.lat += this.#speed.lat;
      this.#speed.lon *= 0.93;
      this.#speed.lat *= 0.93;
    }
    this.#place();
  }

  render() {
    this.renderer.render(this.#scene, this.#camera);
  }

  /** Apply position and zoom to the globe and the camera. */
  #place() {
    this.lat = clamp(this.lat, -85, 85);
    this.globe.rotation.set(this.lat * RADIANS, -(this.lon + 90) * RADIANS, 0);
    this.globe.updateMatrixWorld();
    const altitude = (this.#distance - 1) / this.zoom;
    this.#camera.position.z = 1 + altitude;
    this.#camera.near = Math.max(0.005, altitude * 0.3);
    this.#camera.setViewOffset(this.width, this.height, 0, -this.#shift, this.width, this.height);
    this.#camera.updateMatrixWorld();
    this.scale = this.height / (2 * HALF_VIEW * altitude);
    this.lightSize = this.#globeLightSize * Math.sqrt(Math.min(this.zoom, 6));
  }

  /** Longitude below the camera, between -180 and 180. */
  get centre() {
    return turn(0, this.lon);
  }

  /** How far from the centre we can see, in degrees along the surface, with a small margin. */
  get reach() {
    const distance = this.#camera.position.z;
    const corner = Math.atan(HALF_VIEW * Math.hypot(1, this.width / this.height));
    const miss = distance * Math.sin(corner); // how close the line of sight passes to the centre of the Earth
    return (miss < 1 ? Math.asin(miss) - corner : Math.acos(1 / distance)) / RADIANS + 3;
  }

  /**
   * Screen position of a point on the globe, or null when it is on the far side.
   * @param {number} x @param {number} y @param {number} z @returns {[number, number] | null}
   */
  project(x, y, z) {
    const point = this.#point.set(x, y, z).applyMatrix4(this.globe.matrixWorld);
    if (point.z * this.#camera.position.z < 1) return null;
    point.project(this.#camera);
    return [((point.x + 1) / 2) * this.width, ((1 - point.y) / 2) * this.height];
  }
}
