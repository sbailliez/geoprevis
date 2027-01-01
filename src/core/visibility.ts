/** The part of one object that the picture at one moment shows. */
export interface ObjectVisibility {
  id: string;
  label: string;
  /** It is null when the object is outside the frame, or too small for one pixel. */
  visiblePercent: number | null;
}

export interface MomentVisibility {
  shot: string;
  moment: string;
  objects: ObjectVisibility[];
}

export interface VisibilityReport {
  /** Empty when geoprevis did not measure. `visibilityNote` then gives the reason. */
  visibility: MomentVisibility[];
  visibilityNote?: string;
  /** One line for each object that is mostly hidden. */
  warnings: string[];
}

/**
 * Below this part, geoprevis gives a warning. An object that goes past a corner, a tree or a parked car often shows
 * only half of itself, and the picture still tells what it is. With less than a third, it usually does not.
 */
const MOSTLY_HIDDEN_PERCENT = 30;

/**
 * The reason why geoprevis must not measure, or undefined when it can. Each measurement must ask this function first.
 * Google permits its city only for a picture that a person looks at, not for a measurement or an analysis.
 */
export function notMeasured(city: { source: "google" | "local"; inImages: boolean }): string | undefined {
  const reason =
    city.source !== "local"
      ? "Google does not permit measurements in its city"
      : city.inImages
        ? undefined
        : "the city is not loaded";
  return reason && `geoprevis did not measure if the city hides an object, because ${reason}.`;
}

const nameOf = ({ id, label }: ObjectVisibility): string => (label === id ? id : `${label} (${id})`);

/** One line for each moment, or the reason why there is none. */
export const visibilityLines = ({ visibility, visibilityNote }: VisibilityReport): string[] => [
  ...(visibilityNote ? [visibilityNote] : []),
  ...visibility.map(({ shot, moment, objects }) => {
    const parts = objects.map((object) =>
      object.visiblePercent === null
        ? `${nameOf(object)} is outside the frame or too small to measure`
        : `${nameOf(object)} ${object.visiblePercent} %`,
    );
    return `${shot} at ${moment}, visible: ${parts.join(", ")}`;
  }),
];

/** The ground counts as the city, so this is also correct for an object that is partly below the surface. */
export const visibilityWarnings = (moments: MomentVisibility[]): string[] =>
  moments.flatMap(({ shot, moment, objects }) =>
    objects.flatMap((object) =>
      object.visiblePercent !== null && object.visiblePercent < MOSTLY_HIDDEN_PERCENT
        ? `${shot} at ${moment}: the city or another object hides ${100 - object.visiblePercent} % of the part of ${nameOf(object)} that is in the frame`
        : [],
    ),
  );
