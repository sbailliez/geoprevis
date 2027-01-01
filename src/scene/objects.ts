import {
  ArcType,
  BoundingSphere,
  BoxGeometry,
  BoxOutlineGeometry,
  Cartesian3,
  Color,
  ColorGeometryInstanceAttribute,
  ComponentDatatype,
  CylinderGeometry,
  CylinderOutlineGeometry,
  Geometry,
  GeometryAttribute,
  GeometryAttributes,
  GeometryInstance,
  HeadingPitchRoll,
  type Matrix4,
  PerInstanceColorAppearance,
  Primitive,
  type PrimitiveCollection,
  PrimitiveType,
  SimplePolylineGeometry,
  Transforms,
} from "cesium";
import { toRadians } from "../core/angles.ts";
import type { ObjectDefinition, Part, Placement } from "../core/model.ts";
import { faceNormal, type Solid, sharpEdges } from "../core/solids.ts";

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

  /** The key of the object that a primitive is a part of. */
  keyOf(primitive: unknown): string | undefined {
    for (const [key, item] of this.items) if (item.primitives.some((own) => own === primitive)) return key;
    return undefined;
  }

  /** Runs the work while the objects are not visible. */
  hidden<T>(work: () => T): T {
    this.collection.show = false;
    try {
      return work();
    } finally {
      this.collection.show = true;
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
  // A solid that hides what is behind it must write its depth. A transparent one must not, and it comes last.
  const isOpaque = (part: Part) => !ghost && part.kind !== "line" && part.opacity === 1;
  const make = (geometryInstances: GeometryInstance[], options: { flat?: boolean; translucent: boolean }) =>
    geometryInstances.length
      ? [
          new Primitive({
            geometryInstances,
            appearance: new PerInstanceColorAppearance({ closed: !options.flat, ...options }),
            asynchronous: false,
          }),
        ]
      : [];
  const solids = (list: Part[]) => list.flatMap((part) => solidInstance(part, ghost) ?? []);
  return [
    ...make(solids(parts.filter(isOpaque)), { translucent: false }),
    ...make(solids(parts.filter((part) => !isOpaque(part))), { translucent: true }),
    ...make(
      parts.flatMap((part) => lineInstance(part, ghost) ?? []),
      { flat: true, translucent: true },
    ),
  ];
}

/** The shape of an object in one flat color, without its edges. Each part hides what is behind it. */
export function makeMask(
  { definition, placement }: VisibleObject,
  css: string,
  withTransparentParts: boolean,
): Primitive[] {
  const { parts } = definition.shape;
  const solid = (part: Part) => part.kind !== "line" && (withTransparentParts || part.opacity === 1);
  const lines = withTransparentParts ? parts.filter((part) => part.kind === "line") : [];
  const modelMatrix = placementMatrix(placement);
  return [
    parts.filter(solid).flatMap((part) => solidInstance(part, false) ?? []),
    lines.flatMap((part) => lineInstance(part, false) ?? []),
  ]
    .filter((instances) => instances.length)
    .map((geometryInstances) => {
      for (const instance of geometryInstances) instance.attributes = color(css, 1, false);
      const appearance = new PerInstanceColorAppearance({ flat: true, translucent: false, closed: false });
      return new Primitive({ geometryInstances, appearance, modelMatrix, asynchronous: false });
    });
}

const color = (css: string, opacity: number, ghost: boolean) => ({
  color: ColorGeometryInstanceAttribute.fromColor(
    Color.fromCssColorString(css).withAlpha(opacity * (ghost ? GHOST_OPACITY : 1)),
  ),
});
/**
 * Moves the points of a shape. Do not use the modelMatrix of a GeometryInstance for this: for a shape with one part,
 * Cesium adds it to the modelMatrix of the primitive, and show() replaces that matrix.
 */
function moved(geometry: Geometry | undefined, center: readonly [number, number, number]): Geometry {
  const points = geometry?.attributes.position?.values;
  if (!geometry || !points) throw new Error("A part of the object has no volume");
  for (let i = 0; i < points.length; i++) points[i] = (points[i] ?? 0) + (center[i % 3] ?? 0);
  const sphere = geometry.boundingSphere;
  if (sphere) Cartesian3.add(sphere.center, new Cartesian3(...center), sphere.center);
  return geometry;
}
const boxSize = (part: Extract<Part, { kind: "box" }>) =>
  new Cartesian3(part.size.width, part.size.length, part.size.height);

const numbers = (componentsPerAttribute: number, values: Float64Array | Float32Array) =>
  new GeometryAttribute({
    componentDatatype: values instanceof Float64Array ? ComponentDatatype.DOUBLE : ComponentDatatype.FLOAT,
    componentsPerAttribute,
    values,
  });

/** Each face has its own points, so that its light is flat. */
function solidGeometry({ points, faces }: Solid): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const face of faces) {
    const normal = faceNormal(points, face);
    if (!Math.hypot(...normal)) continue;
    const first = positions.length / 3;
    for (const i of face) {
      positions.push(...(points[i] ?? []));
      normals.push(...normal);
    }
    for (let i = 1; i + 1 < face.length; i++) indices.push(first, first + i, first + i + 1);
  }
  const attributes = new GeometryAttributes();
  attributes.position = numbers(3, new Float64Array(positions));
  attributes.normal = numbers(3, new Float32Array(normals));
  return new Geometry({
    attributes,
    indices: new Uint16Array(indices),
    primitiveType: PrimitiveType.TRIANGLES,
    boundingSphere: BoundingSphere.fromVertices(positions),
  });
}

function edgeGeometry(part: Solid): Geometry | null {
  const indices = sharpEdges(part).flat();
  if (!indices.length) return null;
  const positions = part.points.flat();
  const attributes = new GeometryAttributes();
  attributes.position = numbers(3, new Float64Array(positions));
  return new Geometry({
    attributes,
    indices: new Uint16Array(indices),
    primitiveType: PrimitiveType.LINES,
    boundingSphere: BoundingSphere.fromVertices(positions),
  });
}

function solidInstance(part: Part, ghost: boolean): GeometryInstance | null {
  const vertexFormat = PerInstanceColorAppearance.VERTEX_FORMAT;
  if (part.kind === "solid") {
    return new GeometryInstance({
      geometry: solidGeometry(part),
      attributes: color(part.color, part.opacity, ghost),
    });
  }
  if (part.kind === "box") {
    return new GeometryInstance({
      geometry: moved(
        BoxGeometry.createGeometry(BoxGeometry.fromDimensions({ dimensions: boxSize(part), vertexFormat })),
        part.center,
      ),
      attributes: color(part.color, part.opacity, ghost),
    });
  }
  if (part.kind === "cylinder") {
    return new GeometryInstance({
      geometry: moved(
        CylinderGeometry.createGeometry(
          new CylinderGeometry({
            length: part.height,
            topRadius: part.radius,
            bottomRadius: part.radius,
            vertexFormat,
          }),
        ),
        part.center,
      ),
      attributes: color(part.color, part.opacity, ghost),
    });
  }
  return null;
}

function lineInstance(part: Part, ghost: boolean): GeometryInstance | null {
  if (part.kind === "solid") {
    const geometry = edgeGeometry(part);
    return geometry && new GeometryInstance({ geometry, attributes: color("#0f172a", 0.55, ghost) });
  }
  if (part.kind === "box") {
    return new GeometryInstance({
      geometry: moved(
        BoxOutlineGeometry.createGeometry(BoxOutlineGeometry.fromDimensions({ dimensions: boxSize(part) })),
        part.center,
      ),
      attributes: color("#ffffff", 0.9, ghost),
    });
  }
  if (part.kind === "cylinder") {
    return new GeometryInstance({
      geometry: moved(
        CylinderOutlineGeometry.createGeometry(
          new CylinderOutlineGeometry({
            length: part.height,
            topRadius: part.radius,
            bottomRadius: part.radius,
            numberOfVerticalLines: 0,
          }),
        ),
        part.center,
      ),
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
