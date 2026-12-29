import { useDrawingActivity } from "../hooks/useDrawingActivity";

import { useState, useRef } from "react";
import { defaultCanvasBounds, type Shape, type Block } from "../core/blocks";
import { drawingEdges } from "../core/frameGesture";

import { useDrawingCamera } from "../hooks/useDrawingCamera";
import { useDrawingGestures } from "../hooks/useDrawingGestures";
import DrawingActions from "./DrawingActions";
import DrawingToolbar, { focusControl } from "./DrawingToolbar";
import DrawingSurface from "./DrawingSurface";
export default function DrawingBlock({
  block,
  onChange,
  onCaptionChange,
}: {
  onCaptionChange: (caption: string) => void;
  block: Extract<Block, { type: "drawing" }>;
  onChange: (b: Block) => void;
}) {
  const [editingCaption, setEditingCaption] = useState(false);
  const [textDraft, setTextDraft] = useState<Shape | null>(null);

  const drawing = useRef<HTMLDivElement>(null);
  const canvasBounds = block.canvasBounds ?? defaultCanvasBounds;
  const offset = block.drawingOffset ?? { x: 0, y: 0 };
  const view = useDrawingCamera(canvasBounds, block.shapes);
  const gestures = useDrawingGestures(
    block,
    onChange,
    drawing,
    view,
    textDraft,
    setTextDraft,
  );
  const {
    deleteSelection,
    canDelete,
    finishSelection,
    cancelGesture,
    toolbar,
  } = gestures;
  const activity = useDrawingActivity(drawing, () => {
    cancelGesture();
    finishSelection();
    view.setEraserPosition(null);
  });
  const editCaption = () => {
    finishSelection();
    setEditingCaption(true);
  };
  return (
    <div
      className="drawing-block"
      style={{
        width: `${(canvasBounds.width / defaultCanvasBounds.width) * 100}%`,
        marginLeft: `${(canvasBounds.x / defaultCanvasBounds.width) * 100}%`,
        marginTop: `${(canvasBounds.y / defaultCanvasBounds.width) * 100}%`,
        translate:
          offset.x || offset.y
            ? `${(offset.x / defaultCanvasBounds.width) * 100}cqw ${(offset.y / defaultCanvasBounds.width) * 100}cqw`
            : undefined,
      }}
      ref={drawing}
      tabIndex={0}
      {...activity}
      onKeyDown={(event) => {
        if (
          event.key === "Delete" &&
          !textDraft &&
          !event.ctrlKey &&
          !event.altKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !(
            event.target instanceof Element &&
            event.target.closest("input, select, textarea")
          )
        ) {
          event.preventDefault();
          event.stopPropagation();
          deleteSelection();
          return;
        }
        if (
          event.key !== "Escape" &&
          !(
            textDraft &&
            event.key === "Enter" &&
            (event.ctrlKey || event.metaKey)
          )
        )
          return;
        if (!textDraft && !gestures.hasSelection()) return;
        event.preventDefault();
        event.stopPropagation();
        cancelGesture();
        finishSelection();
        drawing.current?.focus({ preventScroll: true });
      }}
    >
      <div className="drawing-header">
        <div
          className="block-caption drawing-caption"
          onMouseDown={focusControl}
        >
          <span>РИСУНОК</span>
          <DrawingActions
            svg={view.svg}
            shapes={block.shapes}
            {...{ canvasBounds, canDelete, deleteSelection }}
          />
        </div>
        <DrawingToolbar {...toolbar} />
      </div>
      <div className="drawing-frame">
        <DrawingSurface
          {...{ view, canvasBounds, textDraft, setTextDraft }}
          events={gestures.surfaceEvents}
          tool={toolbar.tool}
          eraserSize={toolbar.eraserSize}
        />
        {drawingEdges.map((edge) => (
          <div
            key={edge}
            aria-hidden="true"
            className="drawing-resize-edge"
            data-drawing-edge={edge}
          />
        ))}
      </div>
      {editingCaption || !block.caption ? (
        <input
          autoFocus={editingCaption}
          onFocus={editCaption}
          className="drawing-title"
          aria-label="Название рисунка"
          placeholder="Добавить название"
          value={block.caption ?? ""}
          onChange={(event) => onCaptionChange(event.currentTarget.value)}
          onBlur={(event) => {
            const value = event.currentTarget.value;
            if (value !== value.trim()) onCaptionChange(value.trim());
            setEditingCaption(false);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" || event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              drawing.current?.focus({ preventScroll: true });
            }
          }}
        />
      ) : (
        <button
          className="drawing-title"
          title="Изменить название рисунка"
          onClick={() => setEditingCaption(true)}
        >
          {block.caption}
        </button>
      )}
    </div>
  );
}
