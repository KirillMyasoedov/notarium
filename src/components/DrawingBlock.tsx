import { useId, useRef, useState } from "react";
import {
  MousePointer2,
  Pencil,
  Square,
  Circle,
  MoveUpRight,
  Type,
  Eraser,
  Download,
  Trash2,
} from "lucide-react";
import { uid, type Shape, type Point, type Block } from "../core/model";
import { exportTextFile } from "../core/storage";
type Tool = Shape["kind"] | "select" | "eraser";
export function ShapeView({
  shape: s,
  marker,
  selected = false,
  onPointerDown,
}: {
  shape: Shape;
  marker: string;
  selected?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
}) {
  const a = s.points[0],
    b = s.points[s.points.length - 1];
  const props = {
    stroke: s.color,
    strokeWidth: s.width,
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  return (
    <g
      onPointerDown={onPointerDown}
      className={selected ? "selected-shape" : ""}
    >
      {s.kind === "pen" ? (
        <polyline
          {...props}
          points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
        />
      ) : s.kind === "rect" ? (
        <rect
          {...props}
          x={Math.min(a.x, b.x)}
          y={Math.min(a.y, b.y)}
          width={Math.abs(b.x - a.x)}
          height={Math.abs(b.y - a.y)}
          rx="4"
          fill={`${s.color}0c`}
        />
      ) : s.kind === "ellipse" ? (
        <ellipse
          {...props}
          cx={(a.x + b.x) / 2}
          cy={(a.y + b.y) / 2}
          rx={Math.abs(b.x - a.x) / 2}
          ry={Math.abs(b.y - a.y) / 2}
        />
      ) : s.kind === "arrow" ? (
        <line
          {...props}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          markerEnd={`url(#${marker})`}
        />
      ) : (
        <text x={a.x} y={a.y} fill={s.color} fontSize="20" fontFamily="inherit">
          {s.text}
        </text>
      )}
      {selected && (
        <rect
          data-selection="true"
          x={Math.min(...s.points.map((p) => p.x)) - 8}
          y={Math.min(...s.points.map((p) => p.y)) - 18}
          width={Math.max(
            30,
            Math.max(...s.points.map((p) => p.x)) -
              Math.min(...s.points.map((p) => p.x)) +
              16,
          )}
          height={Math.max(
            35,
            Math.max(...s.points.map((p) => p.y)) -
              Math.min(...s.points.map((p) => p.y)) +
              30,
          )}
          fill="none"
          stroke="#9b9ff0"
          strokeDasharray="4 4"
          pointerEvents="none"
        />
      )}
    </g>
  );
}
export default function DrawingBlock({
  block,
  onChange,
}: {
  block: Extract<Block, { type: "drawing" }>;
  onChange: (b: Block) => void;
}) {
  const [tool, setTool] = useState<Tool>("pen"),
    [color, setColor] = useState("#5c63df"),
    [width, setWidth] = useState(2.5),
    [selected, setSelected] = useState<string | null>(null),
    [draft, setDraft] = useState<Shape | null>(null);
  const svg = useRef<SVGSVGElement>(null),
    gesture = useRef<{
      start: Point;
      shape: Shape;
      moving: boolean;
      current: Shape;
    } | null>(null);
  const marker = "arrow" + useId().replace(/:/g, ""),
    grid = "grid" + marker;
  const point = (e: React.PointerEvent): Point => {
    const box = svg.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - box.left) * 720) / box.width,
      y: ((e.clientY - box.top) * 300) / box.height,
    };
  };
  const begin = (e: React.PointerEvent, shape?: Shape) => {
    if (e.button !== 0) return;
    if (tool === "eraser") {
      if (shape)
        onChange({
          ...block,
          shapes: block.shapes.filter((s) => s.id !== shape.id),
        });
      return;
    }
    if (shape && tool !== "select") return;
    e.preventDefault();
    e.stopPropagation();
    const p = point(e);
    svg.current!.setPointerCapture(e.pointerId);
    if (tool === "select") {
      setSelected(shape?.id ?? null);
      if (shape)
        gesture.current = { start: p, shape, moving: true, current: shape };
      return;
    }
    if (tool === "text") {
      const text = prompt("Подпись на рисунке");
      if (text)
        onChange({
          ...block,
          shapes: [
            ...block.shapes,
            { id: uid(), kind: "text", points: [p], color, width, text },
          ],
        });
      return;
    }
    const s: Shape = { id: uid(), kind: tool, points: [p, p], color, width };
    gesture.current = { start: p, shape: s, moving: false, current: s };
    setDraft(s);
  };
  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = point(e);
    const next = g.moving
      ? {
          ...g.shape,
          points: g.shape.points.map((a) => ({
            x: a.x + p.x - g.start.x,
            y: a.y + p.y - g.start.y,
          })),
        }
      : {
          ...g.shape,
          points:
            g.shape.kind === "pen" ? [...g.current.points, p] : [g.start, p],
        };
    g.current = next;
    setDraft(next);
  };
  const end = () => {
    const g = gesture.current;
    if (!g) return;
    onChange({
      ...block,
      shapes: g.moving
        ? block.shapes.map((s) => (s.id === g.shape.id ? g.current : s))
        : [...block.shapes, g.current],
    });
    gesture.current = null;
    setDraft(null);
  };
  const tools: [Tool, typeof Pencil, string][] = [
    ["select", MousePointer2, "Выбрать и переместить"],
    ["pen", Pencil, "Карандаш"],
    ["rect", Square, "Прямоугольник"],
    ["ellipse", Circle, "Эллипс"],
    ["arrow", MoveUpRight, "Стрелка"],
    ["text", Type, "Подпись"],
    ["eraser", Eraser, "Ластик"],
  ];
  return (
    <div className="drawing-block">
      <div className="block-caption">
        <span>РИСУНОК</span>
        <button
          onClick={() => {
            const s = svg.current!.cloneNode(true) as SVGSVGElement;
            s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
            s.querySelectorAll("[data-selection]").forEach((n) => n.remove());
            void exportTextFile(
              "drawing.svg",
              new XMLSerializer().serializeToString(s),
            ).catch((e) => alert("Ошибка экспорта: " + String(e)));
          }}
          title="Экспорт SVG"
        >
          <Download size={14} /> SVG
        </button>
      </div>
      <div className="drawing-toolbar">
        {tools.map(([t, Icon, title]) => (
          <button
            key={t}
            title={title}
            aria-label={title}
            className={tool === t ? "active" : ""}
            onClick={() => setTool(t)}
          >
            <Icon size={16} />
          </button>
        ))}
        <i />
        {["#5c63df", "#27324b", "#e19b46", "#db6075", "#46a28b"].map((c) => (
          <button
            key={c}
            title={c}
            className={"swatch " + (color === c ? "chosen" : "")}
            style={{ background: c }}
            onClick={() => setColor(c)}
          />
        ))}
        <select
          aria-label="Толщина линии"
          value={width}
          onChange={(e) => setWidth(+e.target.value)}
        >
          <option value={1.5}>Тонко</option>
          <option value={2.5}>Обычно</option>
          <option value={5}>Толсто</option>
        </select>
        {selected && (
          <button
            title="Удалить выделенное"
            onClick={() => {
              onChange({
                ...block,
                shapes: block.shapes.filter((s) => s.id !== selected),
              });
              setSelected(null);
            }}
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
      <svg
        ref={svg}
        viewBox="0 0 720 300"
        className={"drawing-canvas tool-" + tool}
        aria-label="Полотно для рисования"
        onPointerDown={(e) => begin(e)}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={() => {
          gesture.current = null;
          setDraft(null);
        }}
      >
        <defs>
          <pattern
            id={grid}
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r=".8" fill="#d9dce6" />
          </pattern>
          <marker
            id={marker}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
          </marker>
        </defs>
        <rect width="720" height="300" fill={`url(#${grid})`} />
        {block.shapes
          .filter((s) => !draft || s.id !== draft.id)
          .map((s) => (
            <ShapeView
              key={s.id}
              shape={s}
              marker={marker}
              selected={s.id === selected}
              onPointerDown={(e) => begin(e, s)}
            />
          ))}
        {draft && (
          <ShapeView
            shape={draft}
            marker={marker}
            selected={draft.id === selected}
          />
        )}
      </svg>
      <div className="drawing-footer">
        <span>Свободное полотно · 720 × 300</span>
        <span>
          {tool === "select"
            ? "Перетащите объект для перемещения"
            : "Выберите инструмент и рисуйте"}
        </span>
      </div>
    </div>
  );
}
