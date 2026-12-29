import { useId, useMemo } from "react";
import type { Block } from "../core/model";
import { sampleFunction } from "../core/plot";
export default function PlotBlock({
  block,
  onChange,
}: {
  block: Extract<Block, { type: "plot" }>;
  onChange: (b: Block) => void;
}) {
  const clip = "plot" + useId().replace(/:/g, "");
  const expressions = block.expression
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6);
  const curves = useMemo(
    () =>
      expressions.map((expr) => ({
        expr,
        ...sampleFunction(expr, block.min, block.max),
      })),
    [block.expression, block.min, block.max],
  );
  const colors = [
    "#6665df",
    "#d69b50",
    "#4da58c",
    "#df7896",
    "#5b9ecf",
    "#8e6eac",
  ];
  const zero = 45 + ((0 - block.min) / (block.max - block.min)) * 630;
  return (
    <div className="plot-block">
      <div
        className="drawing-resize-edge"
        data-drawing-edge="right"
        aria-hidden="true"
      />
      <div className="block-caption">
        <span>ГРАФИК ФУНКЦИИ</span>
        <span className="hint">y = f(x)</span>
      </div>
      <svg viewBox="0 0 720 280" aria-label="График функции">
        <defs>
          <clipPath id={clip}>
            <rect x="45" y="12" width="630" height="245" />
          </clipPath>
        </defs>
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}>
            <line
              x1={45 + i * 78.75}
              x2={45 + i * 78.75}
              y1="12"
              y2="257"
              stroke="#edf0f5"
            />
            <text
              x={45 + i * 78.75}
              y="275"
              textAnchor="middle"
              fill="#9a9fab"
              fontSize="10"
            >
              {(block.min + ((block.max - block.min) * i) / 8).toFixed(1)}
            </text>
          </g>
        ))}
        {[-2, -1, 0, 1, 2].map((n) => (
          <g key={n}>
            <line
              x1="45"
              x2="675"
              y1={140 - n * 46}
              y2={140 - n * 46}
              stroke={n === 0 ? "#b7bfcc" : "#edf0f5"}
            />
            <text
              x="33"
              y={144 - n * 46}
              textAnchor="end"
              fill="#9a9fab"
              fontSize="10"
            >
              {n}
            </text>
          </g>
        ))}
        {zero >= 45 && zero <= 675 && (
          <line x1={zero} x2={zero} y1="12" y2="257" stroke="#b7bfcc" />
        )}
        <g clipPath={`url(#${clip})`}>
          {curves.flatMap((c, i) =>
            c.paths.map((d, j) => (
              <path
                key={`${i}-${j}`}
                d={d}
                fill="none"
                stroke={colors[i]}
                strokeWidth="2.5"
              />
            )),
          )}
        </g>
      </svg>
      <div className="plot-legend">
        {curves.map((c, i) => (
          <span key={i} style={{ color: colors[i] }}>
            ● {c.expr}
          </span>
        ))}
      </div>
      <div className="source-line">
        <span>ƒ</span>
        <input
          aria-label="Функции графика"
          value={block.expression}
          onChange={(e) => onChange({ ...block, expression: e.target.value })}
        />
        <label>
          от{" "}
          <input
            className="range-input"
            aria-label="Начало диапазона"
            type="number"
            step="0.5"
            value={block.min}
            onChange={(e) => {
              const n = +e.target.value;
              if (n < block.max) onChange({ ...block, min: n });
            }}
          />
        </label>
        <label>
          до{" "}
          <input
            className="range-input"
            aria-label="Конец диапазона"
            type="number"
            step="0.5"
            value={block.max}
            onChange={(e) => {
              const n = +e.target.value;
              if (n > block.min) onChange({ ...block, max: n });
            }}
          />
        </label>
      </div>
      {curves.some((c) => c.error) && (
        <p className="error">{curves.find((c) => c.error)?.error}</p>
      )}
      <p className="hint plot-hint">
        Несколько функций: sin(x); cos(x) · вертикальная шкала: −2…2
      </p>
    </div>
  );
}
