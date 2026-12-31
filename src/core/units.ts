export const METERS_PER_FOOT = 0.3048;
export const feetToMeters = (feet: number): number => feet * METERS_PER_FOOT;
export const metersToFeet = (meters: number): number => meters / METERS_PER_FOOT;
export const metersPerSecondToMph = (speed: number): number => speed * 2.2369362920544;
