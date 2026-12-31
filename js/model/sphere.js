// Geometry on a globe of radius 1. Angles are in degrees unless a name says otherwise.

export const RADIANS = Math.PI / 180;

/** @param {number} value @param {number} low @param {number} high */
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** A place as x, y, z, matching how three.js wraps a picture around a sphere.
 * @param {number} lon @param {number} lat @param {number} radius @returns {[number, number, number]} */
export function toXYZ(lon, lat, radius) {
  const around = (lon + 180) * RADIANS;
  const down = (90 - lat) * RADIANS;
  return [
    -radius * Math.cos(around) * Math.sin(down),
    radius * Math.cos(down),
    radius * Math.sin(around) * Math.sin(down),
  ];
}

/** The shorter way round from one longitude to another, between -180 and 180. @param {number} from @param {number} to */
export const turn = (from, to) => ((((to - from + 180) % 360) + 360) % 360) - 180;

/** Angle between two places as seen from the centre of the globe.
 * @param {number} lon1 @param {number} lat1 @param {number} lon2 @param {number} lat2 */
export function angleBetween(lon1, lat1, lon2, lat2) {
  const [a, b, c] = [lat1 * RADIANS, lat2 * RADIANS, (lon1 - lon2) * RADIANS];
  return Math.acos(clamp(Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(c), -1, 1)) / RADIANS;
}
