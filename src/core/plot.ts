import { all, create, type EvalFunction } from "mathjs";
const math = create(all, { number: "number" });
// Only arithmetic, x, constants and an explicit set of pure functions are accepted.
const names = new Set([
  "x",
  "pi",
  "e",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sqrt",
  "abs",
  "exp",
  "log",
  "log10",
  "floor",
  "ceil",
  "round",
  "sinh",
  "cosh",
]);
export function compileFunction(source: string): EvalFunction {
  if (source.length > 500) throw new Error("Слишком длинное выражение");
  const ast = math.parse(source);
  let count = 0;
  ast.traverse((node) => {
    if (++count > 200) throw new Error("Слишком сложное выражение");
    if (
      ![
        "OperatorNode",
        "ConstantNode",
        "SymbolNode",
        "FunctionNode",
        "ParenthesisNode",
      ].includes(node.type)
    )
      throw new Error("Используйте арифметическое выражение от x");
    if (
      node.type === "SymbolNode" &&
      !names.has((node as unknown as { name: string }).name)
    )
      throw new Error("Неизвестная переменная или функция");
  });
  return ast.compile();
}
export function sampleFunction(
  source: string,
  min: number,
  max: number,
): { paths: string[]; error?: string } {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max)
    return { paths: [], error: "Начало диапазона должно быть меньше конца" };
  try {
    const f = compileFunction(source);
    const paths: string[] = [];
    let path = "";
    let lastY: number | undefined;
    for (let i = 0; i <= 600; i++) {
      const x = min + ((max - min) * i) / 600;
      const value = f.evaluate({ x });
      const y = typeof value === "number" ? value : NaN;
      const py = 140 - y * 46;
      if (
        !Number.isFinite(y) ||
        py < -600 ||
        py > 900 ||
        (lastY !== undefined && Math.abs(py - lastY) > 220)
      ) {
        if (path) paths.push(path);
        path = "";
        lastY = undefined;
        continue;
      }
      path += `${path ? "L" : "M"}${(45 + (i / 600) * 630).toFixed(2)},${py.toFixed(2)} `;
      lastY = py;
    }
    if (path) paths.push(path);
    return { paths };
  } catch (e) {
    return {
      paths: [],
      error: e instanceof Error ? e.message : "Ошибка выражения",
    };
  }
}
