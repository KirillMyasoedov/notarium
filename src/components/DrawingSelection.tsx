import type { PointerEvent } from "react";
import type { Shape } from "../core/model";
import { shapeBounds } from "../core/drawingGeometry";
import type { ResizeHandle } from "../core/resizeShape";

export default function DrawingSelection({
  shapes,
  onResize,
}: {
  shapes: readonly Shape[];
  onResize: (event: PointerEvent, shape: Shape, handle: ResizeHandle) => void;
}) {
  return shapes.map((shape) => (
    <SelectionHandles
      key={shape.id}
      shape={shape}
      onResize={(event, handle) => onResize(event, shape, handle)}
    />
  ));
}

function SelectionHandles({
  shape,
  onResize,
}: {
  shape: Shape;
  onResize: (event: PointerEvent, handle: ResizeHandle) => void;
}) {
  const box = shapeBounds(shape);
  const directions = [-1, 0, 1] as const;
  const segment = shape.kind === "line" || shape.kind === "arrow";
  const handles = segment
    ? ([0, 1] as const).map((endpoint) => ({
        ...shape.points[endpoint === 0 ? 0 : shape.points.length - 1],
        handle: { endpoint },
        cursor: "crosshair",
        key: `endpoint-${endpoint}`,
      }))
    : directions.flatMap((y) =>
        directions
          .filter((x) => x || y)
          .map((x) => ({
            x: box.x + (box.width * (x + 1)) / 2,
            y: box.y + (box.height * (y + 1)) / 2,
            handle: { x, y },
            cursor:
              x && y
                ? x === y
                  ? "nwse-resize"
                  : "nesw-resize"
                : x
                  ? "ew-resize"
                  : "ns-resize",
            key: `${x},${y}`,
          })),
      );
  return (
    <g data-selection="">
      {!segment && (
        <rect
          {...box}
          fill="none"
          stroke="#111"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
      {handles.map(({ x, y, handle, cursor, key }) => (
        <rect
          key={key}
          data-resize-handle={key}
          x={x - 4}
          y={y - 4}
          width={8}
          height={8}
          fill="white"
          stroke="#111"
          vectorEffect="non-scaling-stroke"
          style={{ cursor }}
          onPointerDown={(event) => {
            event.stopPropagation();
            onResize(event, handle);
          }}
        />
      ))}
    </g>
  );
}
