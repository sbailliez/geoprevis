declare module "earcut" {
  export default function earcut(points: number[], holes?: number[], dimensions?: number): number[];
  export function deviation(
    points: number[],
    holes: number[] | undefined,
    dimensions: number,
    triangles: number[],
  ): number;
}
