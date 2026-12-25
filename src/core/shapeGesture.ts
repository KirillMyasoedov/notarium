import type { Shape, Point } from "./blocks";
import { resizeShape, type ResizeHandle } from "./resizeShape";
import { translateShape } from "./drawingGeometry";
type Mode =
  | { kind: "create"; deselecting: boolean }
  | { kind: "move"; group: ReadonlySet<string> }
  | { kind: "resize"; handle: ResizeHandle; textEditing: boolean };
export class ShapeGesture {
  current: Shape;
  constructor(
    readonly shape: Shape,
    readonly start: Point,
    readonly mode: Mode,
  ) {
    this.current = shape;
  }
  get editingText() {
    return this.mode.kind === "resize" && this.mode.textEditing;
  }
  advance(p: Point) {
    if (
      this.mode.kind !== "create" &&
      this.current === this.shape &&
      Math.hypot(p.x - this.start.x, p.y - this.start.y) < 2
    )
      return false;
    const delta = { x: p.x - this.start.x, y: p.y - this.start.y };
    const next =
      this.mode.kind === "resize"
        ? resizeShape(this.shape, this.mode.handle, delta)
        : this.mode.kind === "move"
          ? translateShape(this.shape, delta)
          : {
              ...this.shape,
              points:
                this.shape.kind === "pen"
                  ? [...this.current.points, p]
                  : [this.start, p],
            };
    this.current = next;

    return true;
  }
  apply(shape: Shape): Shape {
    if (shape.id === this.shape.id) return this.current;
    if (this.mode.kind !== "move" || !this.mode.group.has(shape.id))
      return shape;
    const from = this.shape.points[0],
      to = this.current.points[0];
    return translateShape(shape, { x: to.x - from.x, y: to.y - from.y });
  }
  get isDeselectClick() {
    return (
      this.mode.kind === "create" &&
      this.mode.deselecting &&
      !this.current.points.some(
        (p) => Math.hypot(p.x - this.start.x, p.y - this.start.y) >= 2,
      )
    );
  }
}
