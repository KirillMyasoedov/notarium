import { uid, type Shape, type Point } from "./blocks";
import { paintedShapeBounds } from "./drawingGeometry";
import { eraseStroke } from "./eraseStroke";

// One gesture produces a single undoable snapshot. Keep masks in local coordinates.
export class EraserGesture {
  private points: Point[] = [];
  private originals = new Map<string, Shape>();
  constructor(
    public shapes: Shape[],
    private readonly size: number,
  ) {}
  advance(next: Point) {
    const previous = this.points.at(-1);
    if (previous && previous.x === next.x && previous.y === next.y)
      return false;
    const last = previous ?? next;
    this.points.push(next);
    let changed = false;
    const result = this.shapes.flatMap((shape): Shape[] => {
      if (shape.kind === "pen") {
        const fragments = eraseStroke(
          shape.points,
          last,
          next,
          (this.size + shape.width) / 2,
        );
        if (fragments[0] === shape.points) return [shape];
        changed = true;
        return fragments.map((points, i) => ({
          ...shape,
          id: i ? uid() : shape.id,
          points,
        }));
      }
      if (!this.originals.has(shape.id)) {
        const bounds = paintedShapeBounds(shape);
        const radius = this.size / 2;
        if (
          Math.max(last.x, next.x) < bounds.x - radius ||
          Math.min(last.x, next.x) > bounds.x + bounds.width + radius ||
          Math.max(last.y, next.y) < bounds.y - radius ||
          Math.min(last.y, next.y) > bounds.y + bounds.height + radius
        )
          return [shape];
        this.originals.set(shape.id, shape);
      }
      changed = true;
      const original = this.originals.get(shape.id)!;
      const origin = original.points[0];
      const points = this.points.map((p) => ({
        x: p.x - origin.x,
        y: p.y - origin.y,
      }));
      return [
        {
          ...original,
          erasures: [...(original.erasures ?? []), { size: this.size, points }],
        },
      ];
    });
    if (changed) this.shapes = result;
    return changed;
  }
}
