/** Coordinates of the Kaaba in Makkah, used only for the bearing calculation. */
export const KAABA = { lat: 21.4225, lng: 39.8262 };

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;

/**
 * Great-circle initial bearing from a point to the Kaaba, in degrees clockwise
 * from true north (0..360).
 */
export function qiblaBearing(lat: number, lng: number): number {
  const phi1 = toRadians(lat);
  const phi2 = toRadians(KAABA.lat);
  const deltaLng = toRadians(KAABA.lng - lng);

  const y = Math.sin(deltaLng);
  const x =
    Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(deltaLng);

  return normalizeHeading(toDegrees(Math.atan2(y, x)));
}

/** Wraps any angle into 0..360. */
export function normalizeHeading(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Heading produced by a device orientation event. iOS reports
 * `webkitCompassHeading` directly; elsewhere alpha is counter-clockwise from
 * north, so it is inverted.
 */
export function headingFromOrientation(event: {
  webkitCompassHeading?: number;
  alpha?: number | null;
}): number | null {
  if (typeof event.webkitCompassHeading === "number") {
    return normalizeHeading(event.webkitCompassHeading);
  }
  if (typeof event.alpha === "number") {
    return normalizeHeading(360 - event.alpha);
  }
  return null;
}
