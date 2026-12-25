import { useId } from "react";
import type { Shape, CanvasBounds } from "../core/blocks";
import { textBox } from "../core/drawingGeometry";
import type { useDrawingCamera } from "../hooks/useDrawingCamera";
import type { useDrawingGestures } from "../hooks/useDrawingGestures";
import DrawingShape from "./DrawingShape";
import DrawingSelection from "./DrawingSelection";

type Gestures = ReturnType<typeof useDrawingGestures>;
export default function DrawingSurface({
  view,
  events,
  canvasBounds,
  tool,
  eraserSize,
  textDraft,
  setTextDraft,
}: {
  view: ReturnType<typeof useDrawingCamera>;
  events: Gestures["surfaceEvents"];
  canvasBounds: CanvasBounds;
  tool: Gestures["toolbar"]["tool"];
  eraserSize: number;
  textDraft: Shape | null;
  setTextDraft: (s: Shape) => void;
}) {
  const {
    surface,
    canvasZoom,
    scrollSurface,
    viewport,
    camera,
    svg,
    viewBounds,
    eraserPosition,
    setEraserPosition,
  } = view;
  const {
    begin,
    move,
    end,
    showEraser,
    cancelGesture,
    visibleShapes,
    selected,
    editText,
    newShape,
    marquee,
    selectionShapes,
    beginResize,
  } = events;
  const grid = "grid" + useId().replace(/:/g, "");
  return (
    <div
      ref={surface}
      className="drawing-surface"
      data-scaled={canvasZoom !== null || undefined}
      style={
        canvasZoom !== null
          ? {
              aspectRatio: `${canvasBounds.width} / ${canvasBounds.height}`,
            }
          : undefined
      }
    >
      {canvasZoom !== null && (
        <div className="drawing-scroll" ref={scrollSurface} aria-hidden="true">
          <div
            style={{
              width: `${canvasZoom}%`,
              aspectRatio: `${canvasBounds.width} / ${canvasBounds.height}`,
            }}
          />
        </div>
      )}
      <div
        ref={viewport}
        className="drawing-viewport"
        style={
          camera ? { width: camera.width, height: camera.height } : undefined
        }
      >
        <svg
          ref={svg}
          viewBox={`${viewBounds.x} ${viewBounds.y} ${viewBounds.width} ${viewBounds.height}`}
          preserveAspectRatio="xMidYMid meet"
          className={"drawing-canvas tool-" + tool}
          aria-label="Полотно для рисования"
          onPointerDown={(e) => begin(e)}
          onPointerMove={move}
          onPointerEnter={showEraser}
          onPointerLeave={() => setEraserPosition(null)}
          onPointerUp={end}
          onPointerCancel={cancelGesture}
          onLostPointerCapture={(e) => {
            if (e.target === e.currentTarget) cancelGesture();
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
          </defs>
          <rect data-drawing-grid="" {...viewBounds} fill={`url(#${grid})`} />
          {visibleShapes.map((shape) => (
            <DrawingShape
              key={shape.id}
              shape={shape}
              selected={selected.has(shape.id)}
              onEditText={
                shape.kind === "text" &&
                (tool === "cursor" ||
                  (tool !== "select" && selected.has(shape.id)))
                  ? () => editText(shape)
                  : undefined
              }
              onPointerDown={(event) => begin(event, shape)}
            />
          ))}
          {newShape &&
            (newShape.kind === "text" ? (
              <rect
                {...textBox(newShape)}
                data-text-draft=""
                fill="none"
                stroke="#000000"
                strokeDasharray="4 3"
                pointerEvents="none"
              />
            ) : (
              <DrawingShape shape={newShape} />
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
          {marquee && (
            <rect
              {...marquee}
              data-selection=""
              data-drawing-marquee=""
              fill="#5c63df20"
              stroke="#5c63df"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {textDraft && (
            <foreignObject
              {...textBox(textDraft)}
              data-text-draft=""
              overflow="hidden"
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
              />
            </foreignObject>
          )}
          <DrawingSelection shapes={selectionShapes} onResize={beginResize} />
        </svg>
      </div>
    </div>
  );
}
