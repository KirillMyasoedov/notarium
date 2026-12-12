import type { Point } from "./model";

type Interval = [number, number];
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const subtract = (a: Point, b: Point): Point => ({
  x: a.x - b.x,
  y: a.y - b.y,
});
const along = (a: Point, delta: Point, t: number): Point => ({
  x: a.x + delta.x * t,
  y: a.y + delta.y * t,
});

function diskInterval(
  a: Point,
  delta: Point,
  center: Point,
  radius: number,
): Interval | null {
  const offset = subtract(a, center);
  const lengthSquared = dot(delta, delta);
  const constant = dot(offset, offset) - radius * radius;
  if (!lengthSquared) return constant < 0 ? [0, 1] : null;
  const projection = dot(offset, delta);
  const discriminant = projection * projection - lengthSquared * constant;
  if (discriminant <= 0) return null;
  const root = Math.sqrt(discriminant);
  return [
    (-projection - root) / lengthSquared,
    (-projection + root) / lengthSquared,
  ];
}

function band(
  value: number,
  slope: number,
  min: number,
  max: number,
): Interval | null {
  if (!slope) return value >= min && value <= max ? [0, 1] : null;
  const a = (min - value) / slope,
    b = (max - value) / slope;
  return [Math.min(a, b), Math.max(a, b)];
}

// The swept eraser is a rectangle joined to a disk at each end. Its
// intersection with a line segment is a single interval because it is convex.
function erasedInterval(
  a: Point,
  delta: Point,
  from: Point,
  to: Point,
  radius: number,
): Interval | null {
  const intervals = [diskInterval(a, delta, from, radius)];
  const sweep = subtract(to, from);
  const length = Math.hypot(sweep.x, sweep.y);
  if (length) {
    intervals.push(diskInterval(a, delta, to, radius));
    const axis = { x: sweep.x / length, y: sweep.y / length };
    const normal = { x: -axis.y, y: axis.x };
    const offset = subtract(a, from);
    const longitudinal = band(dot(offset, axis), dot(delta, axis), 0, length);
    const lateral = band(
      dot(offset, normal),
      dot(delta, normal),
      -radius,
      radius,
    );
    if (longitudinal && lateral)
      intervals.push([
        Math.max(longitudinal[0], lateral[0]),
        Math.min(longitudinal[1], lateral[1]),
      ]);
  }
  let start = 1,
    end = 0;
  for (const interval of intervals) {
    if (!interval) continue;
    const low = Math.max(0, interval[0]),
      high = Math.min(1, interval[1]);
    if (low >= high) continue;
    start = Math.min(start, low);
    end = Math.max(end, high);
  }
  return start < end ? [start, end] : null;
}

export function eraseStroke(
  points: Point[],
  from: Point,
  to: Point,
  radius: number,
): Point[][] {
  if (!points.length) return [];
  let fragment = [points[0]];
  let changed = false;
  const remaining: Point[][] = [];
  if (points.length === 1) {
    return erasedInterval(points[0], { x: 0, y: 0 }, from, to, radius)
      ? []
      : [points];
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      delta = subtract(b, a);
    const cut = erasedInterval(a, delta, from, to, radius);
    if (!cut) {
      if (!fragment.length) fragment.push(a);
      fragment.push(b);
      continue;
    }
    changed = true;
    const [start, end] = cut;
    if (start > 0) {
      if (!fragment.length) fragment.push(a);
      fragment.push(along(a, delta, start));
    }
    if (fragment.length > 1) remaining.push(fragment);
    fragment = end < 1 ? [along(a, delta, end), b] : [];
  }
  if (!changed) return [points];
  if (fragment.length > 1) remaining.push(fragment);
  return remaining;
}
