import { meanSeaLevel } from "egm96-universal";
import { toDegrees, toRadians } from "./angles.ts";

export type Vec3 = readonly [x: number, y: number, z: number];

/** A point on the earth. The height is above the WGS84 ellipsoid, not above sea level. */
export interface GeoPoint {
  lat: number;
  lon: number;
  heightM: number;
}

const SEMI_MAJOR_M = 6378137;
const ECCENTRICITY_SQUARED = 6.6943799901413165e-3;

export const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

function curvatureRadius(latRad: number): number {
  return SEMI_MAJOR_M / Math.sqrt(1 - ECCENTRICITY_SQUARED * Math.sin(latRad) ** 2);
}

export function toEarthCentered(point: GeoPoint): Vec3 {
  const lat = toRadians(point.lat);
  const lon = toRadians(point.lon);
  const radius = curvatureRadius(lat);
  const horizontal = (radius + point.heightM) * Math.cos(lat);
  return [
    horizontal * Math.cos(lon),
    horizontal * Math.sin(lon),
    (radius * (1 - ECCENTRICITY_SQUARED) + point.heightM) * Math.sin(lat),
  ];
}

export interface LocalFrame {
  east: Vec3;
  north: Vec3;
  up: Vec3;
}

export function localFrame(point: Pick<GeoPoint, "lat" | "lon">): LocalFrame {
  const lat = toRadians(point.lat);
  const lon = toRadians(point.lon);
  return {
    east: [-Math.sin(lon), Math.cos(lon), 0],
    north: [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)],
    up: [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)],
  };
}

/** Moves a point along the surface and keeps its height. Correct for moves of some kilometers. */
export function moveBy<T extends GeoPoint>(point: T, northM: number, eastM: number): T {
  const lat = toRadians(point.lat);
  const radius = curvatureRadius(lat);
  const meridian = (radius * (1 - ECCENTRICITY_SQUARED)) / (1 - ECCENTRICITY_SQUARED * Math.sin(lat) ** 2);
  return {
    ...point,
    lat: point.lat + toDegrees(northM / (meridian + point.heightM)),
    lon: point.lon + toDegrees(eastM / ((radius + point.heightM) * Math.cos(lat))),
  };
}

export const distanceM = (a: GeoPoint, b: GeoPoint): number =>
  length(subtract(toEarthCentered(a), toEarthCentered(b)));

/** The height of mean sea level above the ellipsoid. It is approximately -33 m in New York. */
export const seaLevelM = (point: Pick<GeoPoint, "lat" | "lon">): number => meanSeaLevel(point.lat, point.lon);

export const aboveSeaLevelM = (point: GeoPoint): number => point.heightM - seaLevelM(point);
