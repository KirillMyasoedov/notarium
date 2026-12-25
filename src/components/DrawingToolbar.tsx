import {
  MousePointer2,
  Pencil,
  Square,
  Circle,
  MoveUpRight,
  Slash,
  SquareDashed,
  Type,
  Eraser,
} from "lucide-react";
import type { DrawingTool as Tool } from "../core/blocks";
const tools: [Tool, typeof Pencil, string][] = [
  ["cursor", MousePointer2, "Курсор"],
  ["select", SquareDashed, "Выделение"],
  ["pen", Pencil, "Карандаш"],
  ["rect", Square, "Прямоугольник"],
  ["ellipse", Circle, "Эллипс"],
  ["line", Slash, "Линия"],
  ["arrow", MoveUpRight, "Стрелка"],
  ["text", Type, "Подпись"],
  ["eraser", Eraser, "Ластик"],
];
export const focusControl = (event: React.MouseEvent<HTMLDivElement>) => {
  if (event.button !== 0 || !(event.target instanceof Element)) return;
  const button = event.target.closest("button");
  if (!button) return;
  event.preventDefault();
  button.focus({ preventScroll: true });
};

export default function DrawingToolbar({
  tool,
  color,
  width,
  eraserSize,
  fontSize,
  showFont,
  onTool,
  onColor,
  onFontSize,
  onSize,
}: {
  tool: Tool;
  color: string;
  width: number;
  eraserSize: number;
  fontSize: number;
  showFont: boolean;
  onTool: (tool: Tool) => void;
  onColor: (color: string) => void;
  onFontSize: (size: number) => void;
  onSize: (size: number) => void;
}) {
  const size = tool === "eraser" ? eraserSize : width;
  const label = tool === "eraser" ? "Размер ластика" : "Толщина линии";
  return (
    <div className="drawing-toolbar" onMouseDown={focusControl}>
      {tools.map(([t, Icon, title]) => (
        <button
          key={t}
          title={title}
          aria-label={title}
          aria-pressed={tool === t}
          className={tool === t ? "active" : ""}
          onClick={() => onTool(t)}
        >
          <Icon size={16} />
        </button>
      ))}
      <i />
      {["#000000", "#5c63df", "#27324b", "#e19b46", "#db6075", "#46a28b"].map(
        (c) => (
          <button
            key={c}
            title={c}
            className={"swatch " + (color === c ? "chosen" : "")}
            style={{ background: c }}
            onClick={() => onColor(c)}
          />
        ),
      )}
      {showFont && (
        <label className="drawing-font-size">
          Размер текста
          <select
            aria-label="Размер текста"
            value={fontSize}
            onChange={(e) => onFontSize(Number(e.target.value))}
          >
            {[10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      )}
      {tool !== "cursor" && tool !== "select" && tool !== "text" && (
        <label className="drawing-tool-size">
          <span className="drawing-tool-size-label">{label}</span>
          <input
            type="range"
            min={tool === "eraser" ? 4 : 0.5}
            max={tool === "eraser" ? 80 : 24}
            step={tool === "eraser" ? 1 : 0.5}
            aria-label={label}
            value={size}
            onChange={(e) => onSize(e.currentTarget.valueAsNumber)}
          />
          <span>{size}</span>
        </label>
      )}
    </div>
  );
}
