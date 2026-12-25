import type { CanvasBounds } from "./blocks";
import type { Point, Shape } from "./model";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
export const boxBetween = (a: Point, b: Point) => {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
};

export const textBox = (shape: Shape) =>
  boxBetween(shape.points[0], shape.points[1] ?? shape.points[0]);
export const translateShape = (shape: Shape, delta: Point): Shape => ({
  ...shape,
  points: shape.points.map((p) => ({ x: p.x + delta.x, y: p.y + delta.y })),
});

export function shapeBounds(shape: Shape) {
  const first = shape.points[0];
  let x = first.x;
  let y = first.y;
  let right = x;
  let bottom = y;
  for (const point of shape.points) {
    x = Math.min(x, point.x);
    y = Math.min(y, point.y);
    right = Math.max(right, point.x);
    bottom = Math.max(bottom, point.y);
  }
  if (shape.kind === "text" && shape.points.length === 1) {
    const size = shape.fontSize ?? 20;
    return {
      x,
      y: y - size,
      width: Math.max(size, (shape.text?.length ?? 0) * size * 0.65),
      height: size * 1.25,
    };
  }
  return {
    x,
    y,
    width: Math.max(right - x, 1),
    height: Math.max(bottom - y, 1),
  };
}

export function paintedShapeBounds(shape: Shape): CanvasBounds {
  const box = shapeBounds(shape);
  const margin = (shape.kind === "arrow" ? 6 : 1) * shape.width;
  return {
    x: box.x - margin,
    y: box.y - margin,
    width: box.width + 2 * margin,
    height: box.height + 2 * margin,
  };
}

function union(a: CanvasBounds, b: CanvasBounds): CanvasBounds {
  return boxBetween(
    { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
    {
      x: Math.max(a.x + a.width, b.x + b.width),
      y: Math.max(a.y + a.height, b.y + b.height),
    },
  );
}

export function drawingContentBounds(shapes: readonly Shape[]) {
  let area: CanvasBounds | undefined;
  for (const shape of shapes) {
    const bounds = paintedShapeBounds(shape);
    area = area ? union(area, bounds) : bounds;
  }
  return area;
}

export function drawingExportBounds(
  canvas: CanvasBounds,
  shapes: readonly Shape[],
): CanvasBounds {
  const content = drawingContentBounds(shapes);
  return content ? union(canvas, content) : canvas;
}

export function shapesInMarquee(
  shapes: readonly Shape[],
  area: CanvasBounds,
  viewport: CanvasBounds,
): Set<string> {
  const selected = new Set<string>();
  for (const shape of shapes) {
    const bounds = shapeBounds(shape);
    const left = Math.max(bounds.x, viewport.x);
    const top = Math.max(bounds.y, viewport.y);
    const right = Math.min(
      bounds.x + bounds.width,
      viewport.x + viewport.width,
    );
    const bottom = Math.min(
      bounds.y + bounds.height,
      viewport.y + viewport.height,
    );
    if (
      left < right &&
      top < bottom &&
      left >= area.x &&
      top >= area.y &&
      right <= area.x + area.width &&
      bottom <= area.y + area.height
    ) {
      selected.add(shape.id);
    }
  }
  return selected;
}
