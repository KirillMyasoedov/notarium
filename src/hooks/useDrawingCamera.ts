import { listenForZoom } from "./zoomWheel";
import { clamp } from "../core/drawingGeometry";
import { useEffect, useRef, useState, useLayoutEffect } from "react";
import type { CanvasBounds, Point, Shape } from "../core/blocks";
import { CanvasTransform, DrawingView } from "../core/canvasTransform";
const origin = { x: 0, y: 0 };

export function useDrawingCamera(
  frame: CanvasBounds,
  shapes: readonly Shape[],
) {
  const [openingView] = useState(() => new DrawingView(frame, shapes));
  const canvasBounds = openingView.bounds(frame);
  const [canvasZoom, setCanvasZoom] = useState<number | null>(null);
  const panEnabled = canvasZoom !== null && canvasZoom > 100;
  const surface = useRef<HTMLDivElement>(null);
  const scrollSurface = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const zoomValue = useRef(100);
  const zoomAnchor = useRef<{ pointer: Point; point: Point } | null>(null);
  const pan = useRef(origin);
  const [camera, setCamera] = useState<{
    bounds: CanvasBounds;
    width: number;
    height: number;
  } | null>(null);
  const [eraserPosition, setEraserPosition] = useState<Point | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const point = (e: { clientX: number; clientY: number }): Point | null => {
    const canvas = svg.current;
    const bounds = viewport.current?.getBoundingClientRect();
    if (!canvas || !bounds) return null;
    // WebKit's legacy SVG geometry APIs omit ancestor CSS zoom. Measure an
    // HTML viewport instead, in the same viewport pixels as pointer events.
    return new CanvasTransform(canvas.viewBox.baseVal, bounds).point(e);
  };
  useEffect(() => {
    const element = surface.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      const scroller = scrollSurface.current;
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? element.clientHeight
            : 1;
      if (!event.ctrlKey) {
        if (scroller && zoomValue.current > 100) {
          const { scrollLeft, scrollTop } = scroller;
          scroller.scrollBy(event.deltaX * unit, event.deltaY * unit);
          if (
            scrollLeft !== scroller.scrollLeft ||
            scrollTop !== scroller.scrollTop
          ) {
            event.preventDefault();
            event.stopPropagation();
          }
        }
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const next = clamp(
        zoomValue.current * Math.exp(-event.deltaY * unit * 0.0015),
        openingView.minZoom,
        openingView.maxZoom,
      );
      const anchor = point(event);
      if (!anchor || next === zoomValue.current) return;
      zoomAnchor.current = {
        pointer: { x: event.clientX, y: event.clientY },
        point: anchor,
      };
      zoomValue.current = next;
      setCanvasZoom(next);
      setEraserPosition(null);
    };
    return listenForZoom(element, wheel, panEnabled);
  }, [openingView, panEnabled]);

  useLayoutEffect(() => {
    const scroller = scrollSurface.current;
    if (!scroller || canvasZoom === null) return;
    const updateCamera = () => {
      const width = scroller.clientWidth;
      const height = scroller.clientHeight;
      if (!width || !height) return;
      const units = (width * canvasZoom) / (100 * canvasBounds.width);
      const anchor = zoomAnchor.current;
      if (anchor) {
        zoomAnchor.current = null;
        const rect = scroller.getBoundingClientRect();
        const scale = rect.width / scroller.offsetWidth;
        const left =
          (anchor.point.x - canvasBounds.x) * units -
          (anchor.pointer.x - rect.left) / scale;
        const top =
          (anchor.point.y - canvasBounds.y) * units -
          (anchor.pointer.y - rect.top) / scale;
        scroller.scrollLeft = left;
        scroller.scrollTop = top;
        pan.current = {
          x: scroller.scrollLeft - left,
          y: scroller.scrollTop - top,
        };
      }
      setCamera({
        width,
        height,
        bounds: {
          x: canvasBounds.x + (scroller.scrollLeft - pan.current.x) / units,
          y: canvasBounds.y + (scroller.scrollTop - pan.current.y) / units,
          width: width / units,
          height: height / units,
        },
      });
    };
    updateCamera();
    const observer = new ResizeObserver(updateCamera);
    observer.observe(scroller);
    scroller.addEventListener("scroll", updateCamera);
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", updateCamera);
    };
  }, [
    canvasZoom,
    canvasBounds.x,
    canvasBounds.y,
    canvasBounds.width,
    canvasBounds.height,
  ]);

  const viewBounds = camera?.bounds ?? canvasBounds;

  return {
    canvasZoom,
    surface,
    scrollSurface,
    viewport,
    camera,
    viewBounds,
    svg,
    point,
    eraserPosition,
    setEraserPosition,
  };
}
