import {
  ArcType,
  BoxGeometry,
  BoxOutlineGeometry,
  Cartesian3,
  Color,
  ColorGeometryInstanceAttribute,
  CylinderGeometry,
  CylinderOutlineGeometry,
  GeometryInstance,
  HeadingPitchRoll,
  Matrix4,
  PerInstanceColorAppearance,
  Primitive,
  type PrimitiveCollection,
  SimplePolylineGeometry,
  Transforms,
} from "cesium";
import { toRadians } from "../core/angles.ts";
import type { ObjectDefinition, Part, Placement } from "../core/model.ts";

export interface VisibleObject {
  key: string;
  definition: ObjectDefinition;
  placement: Placement;
  /** A weak copy shows the position at A or B. */
  ghost: boolean;
}

const GHOST_OPACITY = 0.3;

/** Draws the objects. It makes each shape one time, and then it changes only the position. */
export class ObjectRenderer {
  private readonly items = new Map<string, { definition: ObjectDefinition; primitives: Primitive[] }>();
  private readonly collection: PrimitiveCollection;

  constructor(collection: PrimitiveCollection) {
    this.collection = collection;
  }

  show(objects: VisibleObject[]): void {
    const keys = new Set(objects.map((o) => o.key));
    for (const key of [...this.items.keys()]) if (!keys.has(key)) this.remove(key);
    for (const object of objects) {
      let item = this.items.get(object.key);
      if (item && !sameShape(item.definition, object.definition)) {
        this.remove(object.key);
        item = undefined;
      }
      if (!item) {
        item = { definition: object.definition, primitives: makePrimitives(object) };
        for (const primitive of item.primitives) this.collection.add(primitive);
        this.items.set(object.key, item);
      }
      const matrix = placementMatrix(object.placement);
      for (const primitive of item.primitives) primitive.modelMatrix = matrix;
    }
  }

  primitives(): Primitive[] {
    return [...this.items.values()].flatMap((item) => item.primitives);
  }

  private remove(key: string): void {
    for (const primitive of this.items.get(key)?.primitives ?? []) this.collection.remove(primitive);
    this.items.delete(key);
  }
}

const sameShape = (a: ObjectDefinition, b: ObjectDefinition): boolean =>
  a === b || JSON.stringify(a.shape) === JSON.stringify(b.shape);

/** Cesium turns clockwise from east, and the front of an object is its y axis. Thus the yaw is a compass direction. */
export function placementMatrix(place: Placement): Matrix4 {
  return Transforms.headingPitchRollToFixedFrame(
    Cartesian3.fromDegrees(place.lon, place.lat, place.heightM),
    new HeadingPitchRoll(toRadians(place.yaw), 0, 0),
  );
}

function makePrimitives({ definition, ghost }: VisibleObject): Primitive[] {
  const { parts } = definition.shape;
  const solids = parts.flatMap((part) => solidInstance(part, ghost) ?? []);
  const lines = parts.flatMap((part) => lineInstance(part, ghost) ?? []);
  const primitives: Primitive[] = [];
  if (solids.length) {
    primitives.push(
      new Primitive({
        geometryInstances: solids,
        appearance: new PerInstanceColorAppearance({ translucent: true, closed: true }),
        asynchronous: false,
      }),
    );
  }
  if (lines.length) {
    primitives.push(
      new Primitive({
        geometryInstances: lines,
        appearance: new PerInstanceColorAppearance({ flat: true, translucent: true }),
        asynchronous: false,
      }),
    );
  }
  return primitives;
}

const color = (css: string, opacity: number, ghost: boolean) => ({
  color: ColorGeometryInstanceAttribute.fromColor(
    Color.fromCssColorString(css).withAlpha(opacity * (ghost ? GHOST_OPACITY : 1)),
  ),
});
const moved = (center: readonly [number, number, number]) =>
  Matrix4.fromTranslation(new Cartesian3(...center));
const boxSize = (part: Extract<Part, { kind: "box" }>) =>
  new Cartesian3(part.size.width, part.size.length, part.size.height);

function solidInstance(part: Part, ghost: boolean): GeometryInstance | null {
  const vertexFormat = PerInstanceColorAppearance.VERTEX_FORMAT;
  if (part.kind === "box") {
    return new GeometryInstance({
      geometry: BoxGeometry.fromDimensions({ dimensions: boxSize(part), vertexFormat }),
      modelMatrix: moved(part.center),
      attributes: color(part.color, part.opacity, ghost),
    });
  }
  if (part.kind === "cylinder") {
    return new GeometryInstance({
      geometry: new CylinderGeometry({
        length: part.height,
        topRadius: part.radius,
        bottomRadius: part.radius,
        vertexFormat,
      }),
      modelMatrix: moved(part.center),
      attributes: color(part.color, part.opacity, ghost),
    });
  }
  return null;
}

function lineInstance(part: Part, ghost: boolean): GeometryInstance {
  if (part.kind === "box") {
    return new GeometryInstance({
      geometry: BoxOutlineGeometry.fromDimensions({ dimensions: boxSize(part) }),
      modelMatrix: moved(part.center),
      attributes: color("#ffffff", 0.9, ghost),
    });
  }
  if (part.kind === "cylinder") {
    return new GeometryInstance({
      geometry: new CylinderOutlineGeometry({
        length: part.height,
        topRadius: part.radius,
        bottomRadius: part.radius,
        numberOfVerticalLines: 0,
      }),
      modelMatrix: moved(part.center),
      attributes: color(part.color, 0.9, ghost),
    });
  }
  return new GeometryInstance({
    geometry: new SimplePolylineGeometry({
      positions: [new Cartesian3(...part.from), new Cartesian3(...part.to)],
      arcType: ArcType.NONE,
    }),
    attributes: color(part.color, 0.9, ghost),
  });
}
