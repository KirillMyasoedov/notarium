import {
  canvasBoundsLimits,
  defaultCanvasBounds,
  type CanvasBounds as Rect,
  type Point,
} from "../core/blocks";
import { FrameResize, type DrawingEdge } from "../core/frameGesture";
import { PageGrid, right } from "./grid";
import type { Item } from "./measure";

export class GraphicResize {
  private size: Rect;
  private gesture: FrameResize;
  private units: number;
  private bounds: Rect;
  constructor(
    private grid: PageGrid,
    private item: Item,
    private edge: DrawingEdge,
  ) {
    this.bounds = item.node.attrs.data.canvasBounds ?? defaultCanvasBounds;
    this.units = item.box.width / this.bounds.width;
    const { x, y, width, height } = item.box;
    this.size = { x, y, width, height };
    this.gesture = new FrameResize(
      0,
      { x: 0, y: 0 },
      { ...this.bounds, x: x / this.units, y: y / this.units },
      this.units,
    );
  }
  at(delta: Point) {
    const box = this.item.box;
    if (this.item.node.type.name === "plotObject") {
      const width = Math.min(
        this.grid.width - box.x,
        Math.max(210, box.width + delta.x),
      );
      const candidate = {
        ...box,
        width,
        height: box.height + ((width - box.width) * 280) / 720,
      };
      if (!this.grid.conflicts([candidate], true).length) this.size = candidate;
      return this.size;
    }
    const candidate = this.gesture.at(this.edge, delta);
    const target = {
      x: candidate.x * this.units,
      y: candidate.y * this.units,
      width: candidate.width * this.units,
      height: box.height + (candidate.height - this.bounds.height) * this.units,
    };
    for (const axis of ["width", "height"] as const) {
      const offset = axis === "width" ? "x" : "y";
      const before = this.size;
      const change = target[axis] - before[axis];
      if (!change) continue;
      const candidateAt = (fraction: number) => ({
        ...before,
        [axis]: before[axis] + change * fraction,
        [offset]: before[offset] + (target[offset] - before[offset]) * fraction,
      });
      const fits = (rect: Rect) =>
        right(rect) <= Math.max(this.grid.width, right(box)) + 0.01 &&
        !this.grid.conflicts([rect], true).length;
      // Shrinking only releases cells, even if a legacy frame already overlaps a boundary.
      if (change < 0 || fits(candidateAt(1))) {
        this.size = candidateAt(1);
      } else {
        // While expanding, every intermediate frame encloses the previous one.
        let low = 0,
          high = 1;
        while ((high - low) * change > 0.01) {
          const mid = (low + high) / 2;
          if (fits(candidateAt(mid))) low = mid;
          else high = mid;
        }
        this.size = candidateAt(low);
      }
    }
    return this.size;
  }
  canvas(size: Rect): Rect {
    const box = this.item.box;
    return {
      x: this.bounds.x + (size.x - box.x) / this.units,
      y: this.bounds.y + (size.y - box.y) / this.units,
      width: Math.max(canvasBoundsLimits.width.min, size.width / this.units),
      height: Math.max(
        canvasBoundsLimits.height.min,
        this.bounds.height + (size.height - box.height) / this.units,
      ),
    };
  }
}
