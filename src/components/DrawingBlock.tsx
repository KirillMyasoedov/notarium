import { cloneElement, useId, useRef, useState } from "react";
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
import { eraseStroke } from "../core/eraseStroke";
import { exportTextFile } from "../core/storage";
type Tool = Shape["kind"] | "select" | "eraser";
const textBox = (shape: Shape) => {
  const [a, b = a] = shape.points;
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
};

export function ShapeView({
  shape: s,
  marker,
  selected = false,
  eraserSize = 0,
  onPointerDown,
}: {
  shape: Shape;
  marker: string;
  selected?: boolean;
  eraserSize?: number;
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
  const geometry =
    s.kind === "pen" ? (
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
    ) : s.points.length > 1 ? (
      <foreignObject {...textBox(s)}>
        <div
          style={{
            color: s.color,
            font: `${s.fontSize ?? 20}px/1.25 sans-serif`,
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            margin: 0,
          }}
        >
          {s.text}
        </div>
      </foreignObject>
    ) : (
      <text
        x={a.x}
        y={a.y}
        fill={s.color}
        fontSize={s.fontSize ?? 20}
        fontFamily="inherit"
      >
        {s.text}
      </text>
    );
  return (
    <g
      data-drawing-shape={s.id}
      onPointerDown={onPointerDown}
      className={selected ? "selected-shape" : ""}
    >
      {geometry}
      {eraserSize > 0 && (s.kind === "rect" || s.kind === "ellipse") && (
        <g data-eraser-hit="">
          {cloneElement(geometry, {
            stroke: "transparent",
            strokeWidth: s.width + eraserSize,
            fill: "none",
            pointerEvents: "stroke",
          })}
        </g>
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
  const [fontSize, setFontSize] = useState(20);
  const [eraserSize, setEraserSize] = useState(14);
  const [eraserPosition, setEraserPosition] = useState<Point | null>(null);
  const [textDraft, setTextDraft] = useState<Shape | null>(null);
  const drawing = useRef<HTMLDivElement>(null);
  const selectedText = block.shapes.find(
    (s) => s.id === selected && s.kind === "text",
  );
  const saveText = () => {
    if (!textDraft) return;
    setTextDraft(null);
    if (!textDraft.text?.trim()) return;
    onChange({ ...block, shapes: [...block.shapes, textDraft] });
    setSelected(textDraft.id);
  };
  const viewport = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null),
    gesture = useRef<{
      start: Point;
      shape: Shape;
      moving: boolean;
      current: Shape;
    } | null>(null);
  const [erasedPreview, setErasedPreview] = useState<Shape[] | null>(null);
  const eraseGesture = useRef<{
    pointerId: number;
    last: Point;
    lastClient: Point;
    shapes: Shape[];
  } | null>(null);
  const eraseAt = (event: React.PointerEvent) => {
    const active = eraseGesture.current;
    const canvas = svg.current;
    if (!active || active.pointerId !== event.pointerId || !canvas) return;
    const next = point(event);
    if (!next) return;
    const { x, y } = active.lastClient;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    const removed = new Set<string>();
    // Keep click/drag removal for complete objects such as text and figures.
    if (active.shapes.some((s) => s.kind !== "pen" && s.kind !== "arrow")) {
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
      for (let step = 1; step <= steps; step++) {
        const hit = document
          .elementFromPoint(x + (dx * step) / steps, y + (dy * step) / steps)
          ?.closest("[data-drawing-shape]");
        const id = hit?.getAttribute("data-drawing-shape");
        if (id && hit && canvas.contains(hit)) removed.add(id);
      }
    }
    let changed = false;
    const shapes = active.shapes.flatMap((shape): Shape[] => {
      if (shape.kind !== "pen" && shape.kind !== "arrow") {
        if (!removed.has(shape.id)) return [shape];
        changed = true;
        return [];
      }
      const fragments = eraseStroke(
        shape.points,
        active.last,
        next,
        (eraserSize + shape.width) / 2,
      );
      if (fragments[0] === shape.points) return [shape];
      changed = true;
      return fragments.map((points, index) => ({
        ...shape,
        id: index === 0 ? shape.id : uid(),
        // Keep the arrowhead only on the piece that retains its original tip.
        kind:
          shape.kind === "arrow" && points.at(-1) === shape.points.at(-1)
            ? "arrow"
            : "pen",
        points,
      }));
    });
    active.last = next;
    active.lastClient = { x: event.clientX, y: event.clientY };
    if (changed) {
      active.shapes = shapes;
      setErasedPreview(shapes);
    }
  };
  const cancelGesture = () => {
    eraseGesture.current = null;
    gesture.current = null;
    setErasedPreview(null);
    setDraft(null);
  };
  const marker = "arrow" + useId().replace(/:/g, ""),
    grid = "grid" + marker;
  const point = (e: React.PointerEvent): Point | null => {
    const canvas = svg.current;
    const bounds = viewport.current?.getBoundingClientRect();
    if (!canvas || !bounds) return null;
    // WebKit's legacy SVG geometry APIs omit ancestor CSS zoom. Measure an
    // HTML viewport instead, in the same viewport pixels as pointer events.
    const view = canvas.viewBox.baseVal;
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
  };
  const showEraser = (event: React.PointerEvent) => {
    if (tool !== "eraser" || event.pointerType === "touch") return;
    const position = point(event);
    const view = svg.current?.viewBox.baseVal;
    setEraserPosition(
      position &&
        view &&
        position.x >= view.x &&
        position.y >= view.y &&
        position.x <= view.x + view.width &&
        position.y <= view.y + view.height
        ? position
        : null,
    );
  };
  const begin = (e: React.PointerEvent, shape?: Shape) => {
    if (e.button !== 0) return;
    if (textDraft) {
      e.preventDefault();
      saveText();
      drawing.current?.focus({ preventScroll: true });
      return;
    }
    if (tool === "eraser") {
      const start = point(e);
      if (eraseGesture.current || !start) return;
      e.preventDefault();
      e.stopPropagation();
      drawing.current?.focus({ preventScroll: true });
      svg.current!.setPointerCapture(e.pointerId);
      eraseGesture.current = {
        pointerId: e.pointerId,
        last: start,
        lastClient: { x: e.clientX, y: e.clientY },
        shapes: block.shapes,
      };
      eraseAt(e);
      return;
    }
    if (shape && tool !== "select") return;
    e.preventDefault();
    e.stopPropagation();
    const p = point(e);
    if (!p) return;
    drawing.current?.focus({ preventScroll: true });
    svg.current!.setPointerCapture(e.pointerId);
    if (tool === "select") {
      setSelected(shape?.id ?? null);
      if (shape)
        gesture.current = { start: p, shape, moving: true, current: shape };
      return;
    }
    const s: Shape = { id: uid(), kind: tool, points: [p, p], color, width };
    gesture.current = { start: p, shape: s, moving: false, current: s };
    setDraft(s);
  };
  const move = (e: React.PointerEvent) => {
    if (tool === "eraser") {
      showEraser(e);
      eraseAt(e);
      return;
    }
    const g = gesture.current;
    if (!g) return;
    const p = point(e);
    if (!p) return;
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
  const end = (event: React.PointerEvent) => {
    const active = eraseGesture.current;
    if (active) {
      if (active.pointerId !== event.pointerId) return;
      eraseAt(event);
      cancelGesture();
      if (active.shapes !== block.shapes) {
        onChange({ ...block, shapes: active.shapes });
        setSelected(null);
      }
      return;
    }
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    setDraft(null);
    if (g.shape.kind === "text" && !g.moving) {
      const box = textBox(g.current);
      if (box.width >= 12 && box.height >= 8) {
        setSelected(null);
        setTextDraft({ ...g.current, fontSize, text: "" });
      }
      return;
    }
    if (g.moving && g.current === g.shape) return;
    onChange({
      ...block,
      shapes: g.moving
        ? block.shapes.map((s) => (s.id === g.shape.id ? g.current : s))
        : [...block.shapes, g.current],
    });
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
  const focusControl = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button) return;
    event.preventDefault();
    button.focus({ preventScroll: true });
  };
  return (
    <div
      className="drawing-block"
      ref={drawing}
      tabIndex={-1}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) saveText();
      }}
    >
      <div className="block-caption" onMouseDown={focusControl}>
        <span>РИСУНОК</span>
        <button
          onClick={() => {
            const s = svg.current!.cloneNode(true) as SVGSVGElement;
            s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
            s.querySelectorAll(
              "[data-selection], [data-text-draft], [data-eraser-hit], [data-eraser-cursor]",
            ).forEach((n) => n.remove());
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
      <div className="drawing-toolbar" onMouseDown={focusControl}>
        {tools.map(([t, Icon, title]) => (
          <button
            key={t}
            title={title}
            aria-label={title}
            className={tool === t ? "active" : ""}
            onClick={() => {
              saveText();
              setTool(t);
            }}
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
            onClick={() => {
              setColor(c);
              setTextDraft((d) => d && { ...d, color: c });
            }}
          />
        ))}
        {(tool === "text" || selectedText) && (
          <label className="drawing-font-size">
            Размер текста
            <select
              aria-label="Размер текста"
              value={
                textDraft?.fontSize ??
                (selectedText ? (selectedText.fontSize ?? 20) : fontSize)
              }
              onChange={(e) => {
                const size = Number(e.target.value);
                setFontSize(size);
                if (textDraft) setTextDraft({ ...textDraft, fontSize: size });
                else if (selectedText) {
                  onChange({
                    ...block,
                    shapes: block.shapes.map((s) =>
                      s.id === selectedText.id ? { ...s, fontSize: size } : s,
                    ),
                  });
                  drawing.current?.focus({ preventScroll: true });
                }
              }}
            >
              {[10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        {textDraft && (
          <button
            className="drawing-text-done"
            onClick={() => {
              saveText();
              drawing.current?.focus({ preventScroll: true });
            }}
          >
            Готово
          </button>
        )}
        {tool !== "select" && tool !== "text" && (
          <label className="drawing-tool-size">
            {tool === "eraser" ? "Размер ластика" : "Толщина линии"}
            <input
              type="range"
              min={tool === "eraser" ? 4 : 0.5}
              max={tool === "eraser" ? 80 : 24}
              step={tool === "eraser" ? 1 : 0.5}
              aria-label={
                tool === "eraser" ? "Размер ластика" : "Толщина линии"
              }
              value={tool === "eraser" ? eraserSize : width}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (tool === "eraser") setEraserSize(value);
                else setWidth(value);
              }}
            />
            <span>{tool === "eraser" ? eraserSize : width}</span>
          </label>
        )}
        {block.shapes.some((s) => s.id === selected) && (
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
      <div className="drawing-surface">
        <div ref={viewport} className="drawing-viewport">
          <svg
            ref={svg}
            viewBox="0 0 720 300"
            preserveAspectRatio="xMidYMid meet"
            className={"drawing-canvas tool-" + tool}
            aria-label="Полотно для рисования"
            onPointerDown={(e) => begin(e)}
            onPointerMove={move}
            onPointerEnter={showEraser}
            onPointerLeave={() => setEraserPosition(null)}
            onPointerUp={end}
            onPointerCancel={cancelGesture}
            onLostPointerCapture={cancelGesture}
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
            {(erasedPreview ?? block.shapes)
              .filter((s) => s.id !== draft?.id)
              .map((s) => (
                <ShapeView
                  key={s.id}
                  shape={s}
                  marker={marker}
                  selected={s.id === selected}
                  eraserSize={tool === "eraser" ? eraserSize : 0}
                  onPointerDown={(e) => begin(e, s)}
                />
              ))}
            {draft &&
              (draft.kind === "text" && !gesture.current?.moving ? (
                <rect
                  {...textBox(draft)}
                  data-text-draft=""
                  fill="none"
                  stroke={draft.color}
                  strokeDasharray="4 3"
                  pointerEvents="none"
                />
              ) : (
                <ShapeView
                  shape={draft}
                  marker={marker}
                  selected={draft.id === selected}
                />
              ))}
            {tool === "eraser" && eraserPosition && (
              <circle
                data-eraser-cursor=""
                cx={eraserPosition.x}
                cy={eraserPosition.y}
                r={eraserSize / 2}
                fill="#4a48aa16"
                stroke="#4a48aa"
                strokeWidth={1}
                pointerEvents="none"
              />
            )}
            {textDraft && (
              <foreignObject
                {...textBox(textDraft)}
                data-text-draft=""
                onPointerDown={(e) => e.stopPropagation()}
              >
                <textarea
                  aria-label="Текст на рисунке"
                  autoFocus
                  spellCheck={false}
                  className="drawing-text-input"
                  value={textDraft.text}
                  style={{
                    color: textDraft.color,
                    fontSize: textDraft.fontSize,
                  }}
                  onChange={(e) =>
                    setTextDraft({ ...textDraft, text: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key === "Escape" ||
                      (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                    ) {
                      e.preventDefault();
                      e.stopPropagation();
                      if (e.key === "Escape") setTextDraft(null);
                      else saveText();
                      requestAnimationFrame(() =>
                        drawing.current?.focus({ preventScroll: true }),
                      );
                    }
                  }}
                />
              </foreignObject>
            )}
          </svg>
        </div>
      </div>
      <div className="drawing-footer">
        <span>Свободное полотно · 720 × 300</span>
        <span>
          {tool === "select"
            ? "Перетащите объект для перемещения"
            : tool === "text"
              ? "Проведите мышью, чтобы выделить область для текста"
              : tool === "eraser"
                ? "Проведите по линии, чтобы стереть её часть"
                : "Выберите инструмент и рисуйте"}
        </span>
      </div>
    </div>
  );
}
