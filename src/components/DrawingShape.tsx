import { cloneElement, useId, type PointerEvent } from "react";
import type { Shape } from "../core/model";
import {
  boxBetween,
  paintedShapeBounds,
  textBox,
} from "../core/drawingGeometry";

export default function DrawingShape({
  shape: s,
  selected = false,
  onPointerDown,
  onEditText,
}: {
  shape: Shape;
  selected?: boolean;
  onPointerDown?: (e: PointerEvent) => void;
  onEditText?: () => void;
}) {
  const a = s.points[0],
    b = s.points[s.points.length - 1];
  const maskId = "eraser-mask" + useId().replace(/:/g, "");
  const marker = `${maskId}-arrow`;
  const props = {
    stroke: s.color,
    strokeWidth: s.width,
    fill: "none",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const box = boxBetween(a, b);
  const geometry =
    s.kind === "pen" ? (
      <polyline
        {...props}
        points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
      />
    ) : s.kind === "rect" ? (
      <rect {...props} {...box} rx="4" pointerEvents="all" />
    ) : s.kind === "ellipse" ? (
      <ellipse
        {...props}
        cx={box.x + box.width / 2}
        cy={box.y + box.height / 2}
        rx={box.width / 2}
        ry={box.height / 2}
        pointerEvents="all"
      />
    ) : s.kind === "line" || s.kind === "arrow" ? (
      <line
        {...props}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        markerEnd={s.kind === "arrow" ? `url(#${marker})` : undefined}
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
  const maskBounds = s.erasures?.length ? paintedShapeBounds(s) : null;
  return (
    <g
      data-drawing-shape={s.id}
      onPointerDown={onPointerDown}
      onDoubleClick={onEditText}
      className={selected ? "selected-shape" : ""}
    >
      {s.kind === "arrow" && (
        <defs>
          <marker
            id={marker}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill={s.color} />
          </marker>
        </defs>
      )}
      {maskBounds && s.erasures ? (
        <>
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse" {...maskBounds}>
              <rect {...maskBounds} fill="white" />
              <g
                transform={`translate(${a.x} ${a.y})`}
                fill="black"
                stroke="black"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {s.erasures.map(({ size, points, transform }, index) =>
                  points.length === 1 ? (
                    <circle
                      key={index}
                      transform={transform && `matrix(${transform.join(" ")})`}
                      cx={points[0].x}
                      cy={points[0].y}
                      r={size / 2}
                      stroke="none"
                    />
                  ) : (
                    <polyline
                      key={index}
                      transform={transform && `matrix(${transform.join(" ")})`}
                      points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="none"
                      strokeWidth={size}
                    />
                  ),
                )}
              </g>
            </mask>
          </defs>
          {cloneElement(geometry, { mask: `url(#${maskId})` })}
        </>
      ) : (
        geometry
      )}
    </g>
  );
}
