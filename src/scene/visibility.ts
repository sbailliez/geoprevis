import { type Cesium3DTileset, type Primitive, PrimitiveCollection, type Scene } from "cesium";
import { makeMask, type VisibleObject } from "./objects.ts";

/** No light changes this color, so a pixel has exactly this value when the object is in front. */
const MARK = "#ff00ff";
const BLOCKER = "#000000";

/**
 * Counts the pixels of each object two times at the current camera: alone, and with the city and the other objects.
 * It gives the second count in percent of the first, in the order of the objects, or null for an object without a
 * pixel. A transparent part, such as a rotor, counts as a part of its own object, but it hides no other object.
 *
 * Only a local city is permitted: `notMeasured` in src/core/visibility.ts decides. The caller hides its own objects.
 */
export async function measureVisible(
  scene: Scene,
  tileset: Cesium3DTileset,
  objects: VisibleObject[],
  render: () => void,
  beforeEach: (index: number) => Promise<void>,
): Promise<(number | null)[]> {
  const { width, height } = scene.canvas;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("the browser cannot measure the objects");
  const read = (): Uint32Array => {
    context.drawImage(scene.canvas, 0, 0);
    return new Uint32Array(context.getImageData(0, 0, width, height).data.buffer);
  };
  // The bytes are red, green, blue and alpha, and the first one is the lowest.
  const mark = 0xffff00ff;
  const before = { samples: scene.msaaSamples, city: tileset.show };
  const masks = new PrimitiveCollection();
  const add = (list: Primitive[]): Primitive[] => list.map((primitive) => masks.add(primitive));
  const show = (list: Primitive[] | undefined, on: boolean): void => {
    for (const primitive of list ?? []) primitive.show = on;
  };
  try {
    scene.primitives.add(masks);
    // With more samples, the color of an edge is a mixture.
    scene.msaaSamples = 1;
    const marks = objects.map((object) => add(makeMask(object, MARK, true)));
    const blockers = objects.map((object) => add(makeMask(object, BLOCKER, false)));
    tileset.show = false;
    // This render makes the shapes. The next one can draw them.
    render();
    for (const list of [...marks, ...blockers]) show(list, false);

    const result: (number | null)[] = [];
    for (const i of objects.keys()) {
      await beforeEach(i);
      show(marks[i], true);
      tileset.show = false;
      render();
      const alone = read();
      let [all, visible] = [0, 0];
      if (alone.includes(mark)) {
        tileset.show = true;
        blockers.forEach((list, other) => {
          show(list, other !== i);
        });
        render();
        const together = read();
        for (let p = 0; p < alone.length; p++) {
          if (alone[p] !== mark) continue;
          all += 1;
          if (together[p] === mark) visible += 1;
        }
        for (const list of blockers) show(list, false);
      }
      show(marks[i], false);
      result.push(all ? Math.round((100 * visible) / all) : null);
    }
    return result;
  } finally {
    scene.primitives.remove(masks);
    scene.msaaSamples = before.samples;
    tileset.show = before.city;
  }
}
