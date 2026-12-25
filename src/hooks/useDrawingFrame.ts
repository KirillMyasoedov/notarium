import { clamp } from "../core/drawingGeometry";
import type { Editor } from "@tiptap/core";
import { useRef, useState, useLayoutEffect } from "react";
import {
  defaultCanvasBounds,
  type CanvasBounds,
  type Point,
  type Block,
} from "../core/blocks";
import { FrameMove, FrameResize, type DrawingEdge } from "../core/frameGesture";
const origin = { x: 0, y: 0 };

const neighborBounds = (
  node: Element,
  direction: "previousElementSibling" | "nextElementSibling",
) => {
  for (let sibling = node[direction]; sibling; sibling = sibling[direction]) {
    if (
      sibling.tagName === "P" &&
      !sibling.textContent?.trim() &&
      !sibling.querySelector(":not(br)")
    )
      continue;
    const visibleBlock = sibling.querySelector(".drawing-block") ?? sibling;
    return visibleBlock.getBoundingClientRect();
  }
};

export function useDrawingFrame(
  block: Extract<Block, { type: "drawing" }>,
  editor: Editor,
  onChange: (b: Block) => void,
  textEditing: boolean,
) {
  const [movePreview, setMovePreview] = useState<Point | null>(null);
  const savedOffset = block.drawingOffset ?? origin;
  const [anchoredOffset, setAnchoredOffset] = useState<number | null>(null);
  const layoutOffset = { x: savedOffset.x, y: anchoredOffset ?? savedOffset.y };
  const offset = movePreview ?? layoutOffset;
  const drawingMove = useRef<FrameMove | null>(null);
  const moveDrawing = (event: React.PointerEvent) => {
    const drag = drawingMove.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    return drag.at({ x: event.clientX, y: event.clientY });
  };
  const cancelDrawingMove = () => {
    drawingMove.current = null;
    setMovePreview(null);
  };
  const [canvasPreview, setCanvasPreview] = useState<CanvasBounds | null>(null);
  const savedCanvasBounds = block.canvasBounds ?? defaultCanvasBounds;
  const canvasBounds = canvasPreview ?? savedCanvasBounds;
  const drawingResize = useRef<FrameResize | null>(null);
  const resizeDrawing = (edge: DrawingEdge, event: React.PointerEvent) => {
    const start = drawingResize.current;
    if (!start || start.pointerId !== event.pointerId) return;
    return start.at(edge, { x: event.clientX, y: event.clientY });
  };
  const cancelDrawingResize = () => {
    drawingResize.current = null;
    setCanvasPreview(null);
  };

  const drawing = useRef<HTMLDivElement>(null);
  const verticalAnchor = (top: number, scale: number) =>
    (top - editor.view.dom.getBoundingClientRect().top) / scale;
  useLayoutEffect(() => {
    const frame = drawing.current;
    const parent = frame?.parentElement;
    const wrapper = frame?.closest(".node-drawingObject");
    const anchor = block.drawingAnchorY;
    if (!frame || !parent || !wrapper || anchor === undefined) {
      setAnchoredOffset(null);
      return;
    }
    const measure = () => {
      const base = parent.getBoundingClientRect();
      const scale = base.width / defaultCanvasBounds.width;
      if (!scale) return;
      const top = base.top + savedCanvasBounds.y * scale;
      const documentBounds = editor.view.dom.getBoundingClientRect();
      const above = neighborBounds(wrapper, "previousElementSibling");
      const below = neighborBounds(wrapper, "nextElementSibling");
      const min = Math.min(
        0,
        ((above?.bottom ?? documentBounds.top) - top) / scale,
      );
      const max = Math.max(
        0,
        ((below?.top ?? documentBounds.bottom) -
          top -
          frame.getBoundingClientRect().height) /
          scale,
      );
      const next = clamp(anchor - (top - documentBounds.top) / scale, min, max);
      setAnchoredOffset((current) =>
        current !== null && Math.abs(current - next) < 0.02 ? current : next,
      );
    };
    let frameId = 0;
    const schedule = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(measure);
    };
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(editor.view.dom);
    observer.observe(frame);
    editor.on("update", schedule);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      editor.off("update", schedule);
    };
  }, [block.drawingAnchorY, editor, savedCanvasBounds.y]);

  const caption: React.HTMLAttributes<HTMLDivElement> = {
    onPointerDown: (event) => {
      if (
        event.button !== 0 ||
        drawingMove.current ||
        drawingResize.current ||
        (event.target instanceof Element && event.target.closest("button"))
      )
        return;
      const frame = drawing.current;
      const wrapper = frame?.closest(".node-drawingObject");
      const editor = wrapper?.parentElement;
      if (!frame || !wrapper || !editor) return;
      const bounds = frame.getBoundingClientRect();
      const lane = editor.getBoundingClientRect();
      const above = neighborBounds(wrapper, "previousElementSibling");
      const below = neighborBounds(wrapper, "nextElementSibling");
      const scale =
        wrapper.getBoundingClientRect().width / defaultCanvasBounds.width;
      if (!scale) return;
      event.preventDefault();
      event.stopPropagation();
      if (!textEditing) frame.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);

      drawingMove.current = new FrameMove(
        event.pointerId,
        { x: event.clientX, y: event.clientY },
        layoutOffset,
        scale,
        {
          x: Math.min(0, lane.left - bounds.left),
          y: Math.min(0, (above?.bottom ?? lane.top) - bounds.top),
        },
        {
          x: Math.max(0, lane.right - bounds.right),
          y: Math.max(0, (below?.top ?? lane.bottom) - bounds.bottom),
        },
      );
    },
    onPointerMove: (event) => {
      const position = moveDrawing(event);
      if (position) setMovePreview(position);
    },
    onPointerUp: (event) => {
      const position = moveDrawing(event);
      if (!position) return;
      cancelDrawingMove();
      const frame = drawing.current;
      const scale = frame?.parentElement?.getBoundingClientRect().width;
      if (
        frame &&
        scale &&
        (position.x !== layoutOffset.x || position.y !== layoutOffset.y)
      ) {
        const units = scale / defaultCanvasBounds.width;
        const top = frame.parentElement!.getBoundingClientRect().top;
        onChange({
          ...block,
          drawingOffset: position,
          drawingAnchorY:
            verticalAnchor(top, units) + savedCanvasBounds.y + position.y,
        });
      }
    },
    onLostPointerCapture: cancelDrawingMove,
  };
  const edgeEvents = (
    edge: DrawingEdge,
    hideEraser: () => void,
  ): React.HTMLAttributes<HTMLDivElement> => ({
    onPointerDown: (event) => {
      if (event.button !== 0 || drawingResize.current) return;
      const bounds = drawing.current?.getBoundingClientRect();
      if (!bounds?.width) return;
      event.preventDefault();
      event.stopPropagation();
      if (!textEditing) drawing.current?.focus({ preventScroll: true });
      hideEraser();
      event.currentTarget.setPointerCapture(event.pointerId);

      drawingResize.current = new FrameResize(
        event.pointerId,
        { x: event.clientX, y: event.clientY },
        savedCanvasBounds,
        bounds.width / savedCanvasBounds.width,
      );
    },
    onPointerMove: (event) => {
      const size = resizeDrawing(edge, event);
      if (size) setCanvasPreview(size);
    },
    onPointerUp: (event) => {
      const size = resizeDrawing(edge, event);
      if (!size) return;
      cancelDrawingResize();
      if (
        size.x !== savedCanvasBounds.x ||
        size.y !== savedCanvasBounds.y ||
        size.width !== savedCanvasBounds.width ||
        size.height !== savedCanvasBounds.height
      ) {
        onChange({
          ...block,
          canvasBounds: size,
          drawingAnchorY:
            block.drawingAnchorY === undefined
              ? undefined
              : block.drawingAnchorY + size.y - savedCanvasBounds.y,
        });
      }
    },
    onLostPointerCapture: cancelDrawingResize,
  });
  return {
    drawing,
    canvasBounds,
    offset,
    verticalAnchor,
    caption,
    edgeEvents,
    isActive: () => !!(drawingResize.current || drawingMove.current),
    cancel: () => {
      cancelDrawingMove();
      cancelDrawingResize();
    },
  };
}
