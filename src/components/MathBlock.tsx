import { lazy, Suspense, useState } from "react";
import katex from "katex";
import { useEditorExport } from "./EditorFeedback";
import { formulaView, matrixSize, resizeMatrix } from "../core/math";
import MathSourceInput from "./MathSourceInput";
import type { Block } from "../core/model";
const VisualFormula = lazy(() => import("./VisualFormula"));
export function Formula({
  latex,
  display = true,
}: {
  latex: string;
  display?: boolean;
}) {
  let html: string;
  try {
    html = katex.renderToString(latex || "\\phantom{x}", {
      displayMode: display,
      throwOnError: false,
      trust: false,
      strict: false,
    });
  } catch {
    html = "";
  }
  return (
    <span className="formula" dangerouslySetInnerHTML={{ __html: html }} />
  );
}
export default function MathBlock({
  block,
  onChange,
}: {
  block: Extract<Block, { type: "math" }>;
  onChange: (b: Block) => void;
}) {
  const [visual, setVisual] = useState(false);
  const exportFile = useEditorExport();
  const { size, cells, latex } = formulaView(block);
  return (
    <div className="math-block">
      <div className="block-caption">
        <span>ФОРМУЛА</span>
        <div>
          <button
            className={visual ? "active" : ""}
            onClick={() => setVisual(!visual)}
          >
            {visual ? "К исходнику" : "Визуальный ввод"}
          </button>
          <button onClick={() => void exportFile("formula.tex", latex)}>
            LaTeX ↗
          </button>
        </div>
      </div>
      {visual ? (
        <>
          <Suspense fallback={<span>Загрузка формулы…</span>}>
            <VisualFormula
              latex={latex}
              onChange={(value) => onChange({ ...block, latex: value })}
            />
          </Suspense>
          <p className="hint">
            Визуальная правка сохраняется как LaTeX. Изменение исходника заменит
            её.
          </p>
        </>
      ) : (
        <>
          {cells ? (
            <div
              className="matrix"
              style={{
                gridTemplateColumns: `repeat(${size![1]}, minmax(48px, 1fr))`,
              }}
            >
              {cells.flatMap((row, r) =>
                row.map((cell, c) => (
                  <input
                    key={`${r}-${c}`}
                    aria-label={`Ячейка ${r + 1}, ${c + 1}`}
                    value={cell}
                    onChange={(e) => {
                      const next = resizeMatrix(cells, ...size!);
                      next[r][c] = e.target.value;
                      onChange({ ...block, cells: next, latex: undefined });
                    }}
                    onKeyDown={(e) => {
                      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                        e.preventDefault();
                        const target =
                          e.currentTarget.parentElement?.children[
                            (r + (e.key === "ArrowUp" ? -1 : 1)) * size![1] + c
                          ];
                        (target as HTMLInputElement)?.focus();
                      }
                    }}
                  />
                )),
              )}
            </div>
          ) : null}
          <div className="math-preview" onDoubleClick={() => setVisual(true)}>
            <Formula latex={latex} />
          </div>
          <div className="source-line">
            <span>ƒ</span>
            <MathSourceInput
              value={block.source}
              onChange={(source) => {
                const size = matrixSize(source);
                onChange({
                  ...block,
                  source,
                  latex: undefined,
                  cells: size
                    ? resizeMatrix(block.cells ?? [], ...size)
                    : block.cells,
                });
              }}
            />
            <span className="hint">двойной клик → визуально</span>
          </div>
        </>
      )}
    </div>
  );
}
