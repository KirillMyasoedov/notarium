import { useEffect, useRef, useState } from "react";
import katex from "katex";
import { MathfieldElement } from "mathlive";
import {
  completions,
  mathLatex,
  matrixLatex,
  matrixSize,
  resizeMatrix,
} from "../core/math";
import type { Block } from "../core/model";
import { exportTextFile } from "../core/storage";

// Vite copies the font directory separately (see public assets in the build).
MathfieldElement.fontsDirectory = "/mathlive-fonts";
MathfieldElement.soundsDirectory = "/mathlive-sounds";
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
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef({ block, onChange });
  latest.current = { block, onChange };
  const size = matrixSize(block.source);
  const cells = size ? resizeMatrix(block.cells ?? [], ...size) : null;
  const latex =
    block.latex ?? (cells ? matrixLatex(cells) : mathLatex(block.source));
  useEffect(() => {
    if (!visual || !host.current) return;
    const mf = new MathfieldElement();
    mf.value = latex;
    mf.mathVirtualKeyboardPolicy = "manual";
    const listener = () => {
      const { block, onChange } = latest.current;
      onChange({ ...block, latex: mf.value });
    };
    mf.addEventListener("input", listener);
    host.current.replaceChildren(mf);
    mf.focus();
    return () => {
      mf.removeEventListener("input", listener);
      mf.remove();
    };
  }, [visual]);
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
          <button
            onClick={() =>
              void exportTextFile("formula.tex", latex).catch((e) =>
                alert("Ошибка экспорта: " + String(e)),
              )
            }
          >
            LaTeX ↗
          </button>
        </div>
      </div>
      {visual ? (
        <>
          <div ref={host} className="mathlive-host" />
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
            <input
              aria-label="Исходник формулы"
              placeholder="Например: y = {a+b}/x"
              value={block.source}
              list="math-completions"
              onChange={(e) => {
                const s = matrixSize(e.target.value);
                onChange({
                  ...block,
                  source: e.target.value,
                  latex: undefined,
                  cells: s
                    ? resizeMatrix(block.cells ?? [], ...s)
                    : block.cells,
                });
              }}
            />
            <span className="hint">двойной клик → визуально</span>
          </div>
          <datalist id="math-completions">
            {completions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </>
      )}
    </div>
  );
}
