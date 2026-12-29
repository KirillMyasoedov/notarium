import { canvasBoundsLimits, type CanvasBounds, type Point } from "./blocks";
export const drawingEdges = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
export type DrawingEdge = (typeof drawingEdges)[number];

export class FrameResize {
  constructor(
    readonly pointerId: number,
    private origin: Point,
    private size: CanvasBounds,
    private scale: number,
  ) {}
  at(edge: DrawingEdge, pointer: Point): CanvasBounds {
    const resizeAxis = (
      axis: "width" | "height",
      first: number,
      pointerDelta: number,
      from: string,
      to: string,
    ) => {
      const limits = canvasBoundsLimits[axis];
      const last = first + this.size[axis];
      const delta = Math.round(pointerDelta / this.scale);
      if (edge.includes(from)) {
        const offset = Math.max(
          0,
          last - limits.max,
          Math.min(last - limits.min, first + delta),
        );
        return { offset, size: last - offset };
      }
      const size = edge.includes(to)
        ? Math.max(limits.min, Math.min(limits.max, this.size[axis] + delta))
        : this.size[axis];
      return { offset: first, size };
    };
    const x = resizeAxis(
      "width",
      this.size.x,
      pointer.x - this.origin.x,
      "left",
      "right",
    );
    const y = resizeAxis(
      "height",
      this.size.y,
      pointer.y - this.origin.y,
      "top",
      "bottom",
    );
    return { x: x.offset, y: y.offset, width: x.size, height: y.size };
  }
}
