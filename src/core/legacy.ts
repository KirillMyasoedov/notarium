export type Point = { x: number; y: number };
export type Shape = {
  id: string;
  kind: "pen" | "rect" | "ellipse" | "arrow" | "text";
  points: Point[];
  color: string;
  width: number;
  text?: string;
  fontSize?: number;
};
export type Block = { id: string } & (
  | { type: "text"; html: string }
  | { type: "math"; source: string; latex?: string; cells?: string[][] }
  | { type: "drawing"; shapes: Shape[] }
  | { type: "plot"; expression: string; min: number; max: number }
);
export type Note = {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  blocks: Block[];
  updated: string;
};
export type Workspace = {
  version: 1;
  name: string;
  notes: Note[];
  folders: string[];
  activeId: string;
  tabs: string[];
};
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
export function newNote(folder = ""): Note {
  return {
    id: uid(),
    title: "Без названия",
    folder,
    tags: [],
    blocks: [newBlock("text")],
    updated: new Date().toISOString(),
  };
}
export function seedWorkspace(): Workspace {
  const id = uid();
  return {
    version: 1,
    name: "Мои конспекты",
    folders: ["Лекции", "Идеи"],
    activeId: id,
    tabs: [id],
    notes: [
      {
        id,
        title: "Гармонические колебания",
        folder: "Лекции",
        tags: ["физика", "лекция"],
        updated: new Date().toISOString(),
        blocks: [
          {
            id: uid(),
            type: "text",
            html: "<h2>Когда движение повторяется</h2><p>Колебания — движения, которые повторяются во времени. Начнём с самого простого случая: пружинного маятника.</p><blockquote><p>Возвращающая сила пропорциональна смещению и направлена к положению равновесия.</p></blockquote><h3>Закон Гука</h3><p>Пусть <strong>k</strong> — жёсткость пружины, а <strong>x</strong> — смещение тела. Тогда:</p>",
          },
          { id: uid(), type: "math", source: "F = -k x" },
          {
            id: uid(),
            type: "drawing",
            shapes: [
              {
                id: uid(),
                kind: "rect",
                points: [
                  { x: 100, y: 80 },
                  { x: 120, y: 220 },
                ],
                color: "#667085",
                width: 3,
              },
              {
                id: uid(),
                kind: "pen",
                points: [
                  { x: 120, y: 150 },
                  { x: 150, y: 150 },
                  { x: 160, y: 130 },
                  { x: 180, y: 170 },
                  { x: 200, y: 130 },
                  { x: 220, y: 170 },
                  { x: 240, y: 130 },
                  { x: 260, y: 170 },
                  { x: 280, y: 130 },
                  { x: 300, y: 150 },
                  { x: 330, y: 150 },
                ],
                color: "#667085",
                width: 2.5,
              },
              {
                id: uid(),
                kind: "rect",
                points: [
                  { x: 330, y: 110 },
                  { x: 420, y: 190 },
                ],
                color: "#5c63df",
                width: 2.5,
              },
              {
                id: uid(),
                kind: "arrow",
                points: [
                  { x: 450, y: 150 },
                  { x: 550, y: 150 },
                ],
                color: "#5c63df",
                width: 2.5,
              },
              {
                id: uid(),
                kind: "text",
                points: [{ x: 367, y: 155 }],
                text: "m",
                color: "#5c63df",
                width: 2,
              },
              {
                id: uid(),
                kind: "text",
                points: [{ x: 485, y: 125 }],
                text: "x",
                color: "#5c63df",
                width: 2,
              },
            ],
          },
          {
            id: uid(),
            type: "text",
            html: "<h3>Как меняется координата</h3><p>Решение уравнения движения — синусоидальная функция. Попробуйте изменить выражение под графиком.</p>",
          },
          { id: uid(), type: "math", source: "x(t) = A cos(omega t + phi)" },
          {
            id: uid(),
            type: "plot",
            expression: "cos(x); sin(x)",
            min: -6.28,
            max: 6.28,
          },
        ],
      },
    ],
  };
}
export function blockText(b: Block): string {
  return b.type === "text"
    ? b.html.replace(/<[^>]*>/g, " ")
    : b.type === "math"
      ? b.source + " " + (b.latex ?? "")
      : b.type === "plot"
        ? b.expression
        : b.shapes.map((s) => s.text ?? "").join(" ");
}
export function validateWorkspace(value: unknown): Workspace {
  const w = value as Workspace;
  if (
    !w ||
    w.version !== 1 ||
    typeof w.name !== "string" ||
    !Array.isArray(w.notes) ||
    !Array.isArray(w.folders) ||
    !w.folders.every((x) => typeof x === "string") ||
    !Array.isArray(w.tabs)
  )
    throw new Error("Неподдерживаемый формат рабочего пространства");
  const ids = new Set<string>();
  for (const n of w.notes) {
    if (
      !n ||
      typeof n.id !== "string" ||
      ids.has(n.id) ||
      typeof n.title !== "string" ||
      typeof n.folder !== "string" ||
      typeof n.updated !== "string" ||
      !Array.isArray(n.tags) ||
      !n.tags.every((t) => typeof t === "string") ||
      !Array.isArray(n.blocks)
    )
      throw new Error("Повреждён документ");
    ids.add(n.id);
    for (const b of n.blocks) {
      if (!b || typeof b.id !== "string") throw new Error("Повреждён блок");
      if (b.type === "text" && typeof b.html === "string") continue;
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
        continue;
      if (
        b.type === "plot" &&
        typeof b.expression === "string" &&
        Number.isFinite(b.min) &&
        Number.isFinite(b.max) &&
        b.min < b.max
      )
        continue;
      if (
        b.type === "drawing" &&
        Array.isArray(b.shapes) &&
        b.shapes.every(
          (s) =>
            s &&
            typeof s.id === "string" &&
            ["pen", "rect", "ellipse", "arrow", "text"].includes(s.kind) &&
            typeof s.color === "string" &&
            Number.isFinite(s.width) &&
            Array.isArray(s.points) &&
            s.points.length > 0 &&
            s.points.every(
              (p) => Number.isFinite(p.x) && Number.isFinite(p.y),
            ) &&
            (s.text === undefined || typeof s.text === "string"),
        )
      )
        continue;
      throw new Error("Неподдерживаемое содержимое блока");
    }
  }
  return {
    ...w,
    tabs: w.tabs.filter((id) => ids.has(id)),
    activeId: ids.has(w.activeId) ? w.activeId : (w.notes[0]?.id ?? ""),
  };
}
