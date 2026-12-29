import type { Point, CanvasBounds as Rect } from "../core/blocks";

export type Placement = Point & { width?: number };
export const cell = 8;
export const gap = cell / 4;
const floor = (n: number) => cell * Math.floor(n / cell);
const ceil = (n: number) => cell * Math.ceil(n / cell);
export const snap = (n: number) => cell * Math.round(n / cell);
export const bottom = (r: Rect) => r.y + r.height;
export const right = (r: Rect) => r.x + r.width;
export function intersects(a: Rect, b: Rect) {
  return a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
}

// Half-open rectangles. Expanding before rounding reserves the adjacent
// cell at an exact boundary, but not when at least a quarter cell remains.
export function occupied(r: Rect, graphic: boolean): Rect {
  const pad = graphic ? gap : 0;
  const x = floor(r.x - pad),
    y = floor(r.y - pad);
  return {
    x,
    y,
    width: ceil(right(r) + pad) - x,
    height: ceil(bottom(r) + pad) - y,
  };
}

export function translated(r: Rect, delta: Point): Rect {
  return { ...r, x: r.x + delta.x, y: r.y + delta.y };
}

export class PageGrid {
  // Most edits and drag steps touch only one or two nearby rows.
  private rows = new Map<number, Rect[]>();
  private tall: Rect[] = [];
  private all: Rect[] = [];
  get taken(): readonly Rect[] {
    return this.all;
  }
  constructor(
    readonly width: number,
    initial: readonly Rect[] = [],
  ) {
    for (const rect of initial) this.add(rect);
  }
  private bands(y: number, end: number) {
    const first = Math.floor(y / (8 * cell));
    const last = Math.floor(end / (8 * cell));
    if (
      !Number.isSafeInteger(first) ||
      !Number.isSafeInteger(last) ||
      last - first > 256
    )
      return null;
    return { first, last };
  }
  private add(rect: Rect) {
    this.all.push(rect);
    const range = this.bands(rect.y, bottom(rect));
    if (!range) {
      this.tall.push(rect);
      return;
    }
    for (let i = range.first; i <= range.last; i++) {
      const row = this.rows.get(i);
      if (row) row.push(rect);
      else this.rows.set(i, [rect]);
    }
  }
  nearby(y: number, end: number): readonly Rect[] {
    const range = this.bands(y, end);
    if (!range) return this.all;
    if (range.first === range.last && !this.tall.length)
      return this.rows.get(range.first) ?? [];
    const found = new Set(this.tall);
    for (let i = range.first; i <= range.last; i++)
      for (const rect of this.rows.get(i) ?? []) found.add(rect);
    return Array.from(found);
  }
  conflicts(parts: Rect[], graphic: boolean) {
    const cells = parts.map((p) => occupied(p, graphic));
    const result: Rect[] = [];
    for (const r of this.nearby(
      Math.min(...cells.map((c) => c.y)),
      Math.max(...cells.map(bottom)),
    ))
      if (cells.some((c) => intersects(c, r))) result.push(r);
    return result;
  }
  fits(parts: Rect[], graphic: boolean) {
    return (
      parts.every(
        (part) => part.x >= 0 && part.y >= 0 && right(part) <= this.width,
      ) && !this.conflicts(parts, graphic).length
    );
  }
  reserve(parts: Rect[], graphic: boolean) {
    for (const part of parts) this.add(occupied(part, graphic));
  }
  // Largest available graphic starting here, bounded by the current page.
  space(start: Point, min: Point, preferred: Point) {
    let width = Math.min(this.width - start.x, preferred.x);
    let height = preferred.y;
    for (const r of this.taken) {
      if (right(r) <= start.x - gap || bottom(r) <= start.y - gap) continue;
      if (r.y < start.y + min.y + gap)
        width = Math.min(width, r.x - start.x - gap);
    }
    for (const r of this.taken) {
      if (
        right(r) <= start.x - gap ||
        r.x >= start.x + width + gap ||
        bottom(r) <= start.y - gap
      )
        continue;
      height = Math.min(height, r.y - start.y - gap);
    }
    return width >= min.x && height >= min.y ? { width, height } : null;
  }
}

// The pointer stays attached to the original grab point even when the
// visible object is stopped at the near side of an obstacle.
export class PageDrag {
  private delta = { x: 0, y: 0 };
  constructor(
    private grid: PageGrid,
    private parts: Rect[],
    private graphic: boolean,
    private origin: Point = parts[0],
  ) {}
  move(target: Point) {
    const destination = {
      x: this.offset("x", target.x),
      y: this.offset("y", target.y),
    };
    // Only cross an obstacle when the entire destination is available.
    // Testing one axis at a time here could strand part of a multiline item.
    if (
      this.grid.fits(
        this.parts.map((part) => translated(part, destination)),
        this.graphic,
      )
    ) {
      this.delta = destination;
      return this.delta;
    }

    // The destination is blocked. Stop at contact and allow sliding along it.
    const start = { ...this.delta };
    const count = Math.max(
      1,
      Math.ceil(
        Math.max(Math.abs(target.x - start.x), Math.abs(target.y - start.y)) /
          cell,
      ),
    );
    for (let i = 1; i <= count; i++) {
      for (const axis of ["x", "y"] as const) {
        const value = start[axis] + ((target[axis] - start[axis]) * i) / count;
        this.advance(axis, this.offset(axis, value));
      }
    }
    return this.delta;
  }
  private offset(axis: "x" | "y", value: number) {
    return this.graphic
      ? value
      : snap(this.origin[axis] + value) - this.origin[axis];
  }
  private advance(axis: "x" | "y", desired: number) {
    const from = this.delta[axis];
    if (desired === from) return;
    const cross = axis === "x" ? "y" : "x";
    const end = axis === "x" ? right : bottom;
    const far = cross === "x" ? right : bottom;
    const pad = this.graphic ? gap : 0;
    let limit = desired;
    for (const part of this.parts) {
      const current = translated(part, this.delta);
      limit = Math.max(limit, -part[axis]);
      if (axis === "x") limit = Math.min(limit, this.grid.width - right(part));
      const dy = axis === "y" ? desired - from : 0;
      for (const r of this.grid.nearby(
        current.y + Math.min(0, dy) - pad,
        bottom(current) + Math.max(0, dy) + pad,
      )) {
        if (far(current) + pad <= r[cross] || current[cross] - pad >= far(r))
          continue;
        if (end(current) + pad <= r[axis])
          limit = Math.min(limit, r[axis] - pad - end(part));
        else if (current[axis] - pad >= end(r))
          limit = Math.max(limit, end(r) + pad - part[axis]);
      }
    }
    // A clipped grid step stays on the last free cell.
    if (this.graphic || Math.abs(limit - desired) < 0.001)
      this.delta = { ...this.delta, [axis]: limit };
  }
}
