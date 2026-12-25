import { useDrawingActivity } from "../hooks/useDrawingActivity";
import type { Editor } from "@tiptap/core";
import { useState } from "react";
import { defaultCanvasBounds, type Shape, type Block } from "../core/blocks";
import { drawingEdges } from "../core/frameGesture";
import { useDrawingFrame } from "../hooks/useDrawingFrame";
import { useDrawingCamera } from "../hooks/useDrawingCamera";
import { useDrawingGestures } from "../hooks/useDrawingGestures";
import DrawingActions from "./DrawingActions";
import DrawingToolbar, { focusControl } from "./DrawingToolbar";
import DrawingSurface from "./DrawingSurface";
export default function DrawingBlock({
  block,
  onChange,
  editor,
  onCaptionChange,
  onInsertBefore,
}: {
  editor: Editor;
  onCaptionChange: (caption: string) => void;
  onInsertBefore: (anchor: number) => void;
  block: Extract<Block, { type: "drawing" }>;
  onChange: (b: Block) => void;
}) {
  const [editingCaption, setEditingCaption] = useState(false);
  const [textDraft, setTextDraft] = useState<Shape | null>(null);

  const frame = useDrawingFrame(block, editor, onChange, !!textDraft);
  const { drawing, canvasBounds, offset, verticalAnchor } = frame;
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
    frame.cancel();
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
        if (!textDraft && !gestures.hasSelection() && !frame.isActive()) return;
        event.preventDefault();
        event.stopPropagation();
        cancelGesture();
        frame.cancel();
        finishSelection();
        drawing.current?.focus({ preventScroll: true });
      }}
    >
      {offset.y > 0 && (
        <div
          className="drawing-insertion-space"
          style={{
            bottom: "100%",
            height: `${(offset.y / defaultCanvasBounds.width) * 100}cqw`,
          }}
          onMouseDown={(event) => {
            if (event.button !== 0 || !drawing.current?.parentElement) return;
            const frame = drawing.current;
            const scale =
              frame.parentElement!.getBoundingClientRect().width /
              defaultCanvasBounds.width;
            if (!scale) return;
            event.preventDefault();
            event.stopPropagation();
            onInsertBefore(
              verticalAnchor(frame.getBoundingClientRect().top, scale),
            );
          }}
        />
      )}
      <div className="drawing-header">
        <div
          className="block-caption drawing-caption"
          onMouseDown={focusControl}
          {...frame.caption}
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
            {...frame.edgeEvents(edge, () => view.setEraserPosition(null))}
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
