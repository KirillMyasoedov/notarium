export type Point = { x: number; y: number };
export type Shape = {
  id: string;
  kind: "pen" | "rect" | "ellipse" | "line" | "arrow" | "text";
  points: Point[];
  color: string;
  width: number;
  text?: string;
  fontSize?: number;
  erasures?: {
    size: number;
    points: Point[];
    transform?: [number, number, number, number, number, number];
  }[];
};
export type DrawingTool = Shape["kind"] | "cursor" | "select" | "eraser";
export type CanvasBounds = Point & { width: number; height: number };
export const defaultCanvasBounds: CanvasBounds = {
  x: 0,
  y: 0,
  width: 720,
  height: 300,
};
export const canvasBoundsLimits = {
  width: { min: 160, max: 2160 },
  height: { min: 100, max: 1800 },
};
export type Block = { id: string } & (
  | { type: "text"; html: string }
  | { type: "math"; source: string; latex?: string; cells?: string[][] }
  | {
      type: "drawing";
      shapes: Shape[];
      caption?: string;
      canvasBounds?: CanvasBounds;
      drawingOffset?: Point;
      drawingAnchorY?: number;
    }
  | { type: "plot"; expression: string; min: number; max: number }
);
export const uid = () => crypto.randomUUID();
export function newBlock(type: Block["type"]): Block {
  const id = uid();
  switch (type) {
    case "text":
      return { id, type, html: "<p></p>" };
    case "math":
      return { id, type, source: "" };
    case "drawing":
      return { id, type, shapes: [] };
    case "plot":
      return { id, type, expression: "sin(x)", min: -6.28, max: 6.28 };
  }
}
export function blockText(b: Block): string {
  return b.type === "text"
    ? b.html.replace(/<[^>]*>/g, " ")
    : b.type === "math"
      ? b.source + " " + (b.latex ?? "")
      : b.type === "plot"
        ? b.expression
        : [...b.shapes.map((s) => s.text), b.caption].filter(Boolean).join(" ");
}
export function validateObject(value: unknown): Block {
  const b = value as Block;
  if (!b || typeof b.id !== "string") throw new Error("Повреждён блок");
  if (b.type === "text" && typeof b.html === "string") return b;
  if (
    b.type === "math" &&
    typeof b.source === "string" &&
    (b.latex === undefined || typeof b.latex === "string") &&
    (b.cells === undefined ||
      (Array.isArray(b.cells) &&
        b.cells.every(
          (r) => Array.isArray(r) && r.every((c) => typeof c === "string"),
        )))
  )
    return b;
  if (
    b.type === "plot" &&
    typeof b.expression === "string" &&
    Number.isFinite(b.min) &&
    Number.isFinite(b.max) &&
    b.min < b.max
  )
    return b;
  if (
    b.type === "drawing" &&
    (b.caption === undefined || typeof b.caption === "string") &&
    (b.drawingAnchorY === undefined || Number.isFinite(b.drawingAnchorY)) &&
    (b.drawingOffset === undefined || validPoint(b.drawingOffset)) &&
    (b.canvasBounds === undefined || validBounds(b.canvasBounds)) &&
    Array.isArray(b.shapes) &&
    b.shapes.every(validShape)
  )
    return b;
  throw new Error("Неподдерживаемое содержимое блока");
}

function validPoint(p: Point) {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
}
function validPoints(points: Point[]) {
  return Array.isArray(points) && points.length > 0 && points.every(validPoint);
}
function validBounds(bounds: CanvasBounds) {
  const { width, height } = canvasBoundsLimits;
  return (
    validPoint(bounds) &&
    bounds.x >= 0 &&
    bounds.y >= 0 &&
    Number.isFinite(bounds.width) &&
    bounds.width >= width.min &&
    bounds.x + bounds.width <= width.max &&
    Number.isFinite(bounds.height) &&
    bounds.height >= height.min &&
    bounds.y + bounds.height <= height.max
  );
}
function validErasure(cut: NonNullable<Shape["erasures"]>[number]) {
  return (
    !!cut &&
    Number.isFinite(cut.size) &&
    cut.size > 0 &&
    validPoints(cut.points) &&
    (cut.transform === undefined ||
      (Array.isArray(cut.transform) &&
        cut.transform.length === 6 &&
        cut.transform.every(Number.isFinite)))
  );
}
function validShape(s: Shape) {
  return (
    !!s &&
    typeof s.id === "string" &&
    ["pen", "rect", "ellipse", "line", "arrow", "text"].includes(s.kind) &&
    typeof s.color === "string" &&
    Number.isFinite(s.width) &&
    validPoints(s.points) &&
    (s.text === undefined || typeof s.text === "string") &&
    (s.erasures === undefined ||
      (Array.isArray(s.erasures) && s.erasures.every(validErasure)))
  );
}
