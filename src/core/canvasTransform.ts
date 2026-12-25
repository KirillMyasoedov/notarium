import { drawingContentBounds } from "./drawingGeometry";
import type { CanvasBounds, Point, Shape } from "./blocks";
type Viewport = { left: number; top: number; width: number; height: number };
export class CanvasTransform {
  constructor(
    private view: CanvasBounds,
    private bounds: Viewport,
  ) {}
  point(e: { clientX: number; clientY: number }): Point | null {
    const { view, bounds } = this;
    const scale = Math.min(
      bounds.width / view.width,
      bounds.height / view.height,
    );
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const left = bounds.left + (bounds.width - view.width * scale) / 2;
    const top = bounds.top + (bounds.height - view.height * scale) / 2;
    return {
      x: view.x + (e.clientX - left) / scale,
      y: view.y + (e.clientY - top) / scale,
    };
  }
}

// Freeze the opening transform so dragging a shape or a frame edge never
// triggers a second fit. Manual zoom is relative to this initial view.
export class DrawingView {
  private readonly units: number;
  private readonly offset: Point;

  constructor(frame: CanvasBounds, shapes: readonly Shape[]) {
    const content = drawingContentBounds(shapes);
    if (!content) {
      this.units = 1;
      this.offset = { x: 0, y: 0 };
      return;
    }
    const fill = 0.9;
    this.units =
      Math.max(content.width / frame.width, content.height / frame.height) /
      fill;
    this.offset = {
      x:
        content.x +
        content.width / 2 -
        (frame.x + frame.width / 2) * this.units,
      y:
        content.y +
        content.height / 2 -
        (frame.y + frame.height / 2) * this.units,
    };
  }

  bounds(frame: CanvasBounds): CanvasBounds {
    return {
      x: this.offset.x + frame.x * this.units,
      y: this.offset.y + frame.y * this.units,
      width: frame.width * this.units,
      height: frame.height * this.units,
    };
  }

  // Keep the original editing scale accessible even for very small or distant objects.
  get minZoom() {
    return Math.min(50, 50 * this.units);
  }
  get maxZoom() {
    return Math.max(250, 250 * this.units);
  }
}
