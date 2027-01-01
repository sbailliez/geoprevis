import { exportConflict } from "./exportShot.ts";
import { Id, type Project, type Shot } from "./model.ts";

const MAX_ID_LENGTH = 64;
const byNumber = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function indexOf(project: Project, id: string): number {
  const index = project.shots.findIndex((shot) => shot.id === id);
  if (index < 0) throw new Error(`There is no shot ${id}`);
  return index;
}

/**
 * Tells why a shot cannot have this number beside the other shots. The files of an export depend on the content of
 * the shot, so give it when it exists.
 */
export function shotIdProblem(id: string, others: Shot[], shot?: Shot): string | undefined {
  if (!Id.safeParse(id).success)
    return `For the number, use only letters, digits, _ and -. Start with a letter or a digit, and use ${MAX_ID_LENGTH} characters at most.`;
  if (others.some((other) => other.id === id)) return `Shot ${id} exists. Use a different number.`;
  const camera = { lat: 0, lon: 0, heightM: 0, heading: 0, pitch: 0, lensMm: 35 };
  const empty = { name: "", notes: "", clipSeconds: 4, cameraStart: camera, objects: [] };
  const conflict = exportConflict({ ...(shot ?? empty), id }, others);
  return conflict && `The exports of ${id} and ${conflict} use the same files. Use a different number.`;
}

/** A shot without a description has its number as its name, so the name follows the number. */
function setId(shot: Shot, id: string): void {
  if (shot.name === shot.id) shot.name = id;
  shot.id = id;
}

export function renameShot(project: Project, id: string, newId: string): void {
  const shot = project.shots[indexOf(project, id)] as Shot;
  const others = project.shots.filter((other) => other !== shot);
  const problem = shotIdProblem(newId, others, shot);
  if (problem) throw new Error(problem);
  setId(shot, newId);
}

/** The next number that no shot uses: 7D after 7C, 13 after 12. */
export function freeShotId(shots: Shot[], shot: Shot): string {
  const free = (id: string): boolean => !shotIdProblem(id, shots, shot);
  const letter = /\d([A-Ya-y])$/.exec(shot.id)?.[1];
  if (letter) {
    const last = letter < "a" ? "Z" : "z";
    for (let code = letter.charCodeAt(0) + 1; code <= last.charCodeAt(0); code++) {
      const id = shot.id.slice(0, -1) + String.fromCharCode(code);
      if (free(id)) return id;
    }
  }
  const digits = /\d{1,9}$/.exec(shot.id)?.[0];
  const base = digits ? shot.id.slice(0, -digits.length) : shot.id;
  for (let number = Number(digits ?? 1) + 1; ; number++) {
    const end = digits ? `${number}`.padStart(digits.length, "0") : `-${number}`;
    const id = base.slice(0, MAX_ID_LENGTH - end.length) + end;
    if (free(id)) return id;
  }
}

/** Puts a complete copy directly after the original. The id of an object is unique in its shot, so it stays. */
export function copyShot(project: Project, id: string, newId?: string): Shot {
  const index = indexOf(project, id);
  const copy = structuredClone(project.shots[index] as Shot);
  const copyId = newId ?? freeShotId(project.shots, copy);
  const problem = shotIdProblem(copyId, project.shots, copy);
  if (problem) throw new Error(problem);
  setId(copy, copyId);
  project.shots.splice(index + 1, 0, copy);
  return copy;
}

/** Moves a shot to a position in the list. The first position is 0. */
export function moveShot(project: Project, id: string, position: number): void {
  const [shot] = project.shots.splice(indexOf(project, id), 1);
  if (shot) project.shots.splice(Math.max(0, position), 0, shot);
}

/** Puts the shots in the order of their numbers, with 2 before 10. */
export function sortShots(project: Project): void {
  project.shots.sort((a, b) => byNumber.compare(a.id, b.id));
}

export const isSorted = ({ shots }: Project): boolean =>
  shots.every((shot, i) => byNumber.compare(shots[i - 1]?.id ?? shot.id, shot.id) <= 0);

/** Removes a shot. It returns the shot that takes its place, or the one before it at the end of the list. */
export function removeShot(project: Project, id: string): string | undefined {
  const index = indexOf(project, id);
  project.shots.splice(index, 1);
  return (project.shots[index] ?? project.shots[index - 1])?.id;
}

/** The new number of a shot in a different version of the list, or undefined if the shot is not there. */
export function renamedShot(before: Shot[], after: Shot[], id: string): string | undefined {
  const other = after[before.findIndex((shot) => shot.id === id)];
  const same = before.length === after.length && other && !after.some((shot) => shot.id === id);
  return same && !before.some((shot) => shot.id === other.id) ? other.id : undefined;
}
