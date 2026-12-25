// The syntax tree is independent of both KaTeX and the numeric evaluator.
export type MathNode =
  | { kind: "sequence"; items: MathNode[] }
  | { kind: "symbol"; value: string }
  | { kind: "literal"; value: string }
  | { kind: "group"; open: string; body: MathNode }
  | { kind: "fraction"; numerator: MathNode; denominator: MathNode }
  | { kind: "script"; base: MathNode; sub?: MathNode; sup?: MathNode }
  | { kind: "call"; name: string; argument: MathNode; index?: MathNode };
export const symbols: Record<string, string> = Object.fromEntries(
  "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega partial"
    .split(" ")
    .map((s) => [s, `\\${s}`]),
);
Object.assign(symbols, {
  inf: "\\infty",
  int: "\\int",
  sum: "\\sum",
  prod: "\\prod",
  lim: "\\lim",
  "->": "\\to",
  "<=": "\\le",
  ">=": "\\ge",
  "!=": "\\ne",
  "*": "\\cdot",
});
const functions = new Set([
  "sqrt",
  "vec",
  "hat",
  "dot",
  "bar",
  "sin",
  "cos",
  "tan",
  "ln",
  "log",
  "exp",
  "abs",
]);
export const completions = [
  ...Object.keys(symbols).filter((s) => /^[a-zA-Z]+$/.test(s)),
  ...functions,
  "matrix",
];
export function parseMath(source: string): MathNode {
  const tokens =
    source.match(
      /"(?:[^"\\]|\\.)*(?:"|$)|[a-zA-Z]+|\d+(?:\.\d+)?|->|<=|>=|!=|[^\s]/g,
    ) ?? [];
  let pos = 0;
  function sequence(stop = ""): MathNode {
    const items: MathNode[] = [];
    while (pos < tokens.length && (!stop || tokens[pos] !== stop)) {
      const before = pos;
      items.push(fraction());
      if (pos === before) pos++;
    }
    if (stop && tokens[pos] === stop) pos++;
    return { kind: "sequence", items };
  }
  function atom(): MathNode {
    const value = tokens[pos++] ?? "";
    if (value.startsWith('"'))
      return { kind: "literal", value: value.slice(1).replace(/"$/, "") };
    if ("({[".includes(value) && value)
      return {
        kind: "group",
        open: value,
        body: sequence(
          ({ "(": ")", "{": "}", "[": "]" } as Record<string, string>)[value],
        ),
      };
    if (functions.has(value)) {
      let index: MathNode | undefined;
      if (value === "sqrt" && tokens[pos] === "_") {
        pos++;
        index = atom();
      }
      if (tokens[pos] === "(") {
        pos++;
        return { kind: "call", name: value, argument: sequence(")"), index };
      }
    }
    return { kind: "symbol", value };
  }
  function scripted(): MathNode {
    let base = atom();
    while (tokens[pos] === "^" || tokens[pos] === "_") {
      const key = tokens[pos++] === "^" ? "sup" : "sub";
      const arg = atom();
      base =
        base.kind === "script"
          ? { ...base, [key]: arg }
          : { kind: "script", base, [key]: arg };
    }
    return base;
  }
  function fraction(): MathNode {
    let node = scripted();
    while (tokens[pos] === "/") {
      pos++;
      node = { kind: "fraction", numerator: node, denominator: scripted() };
    }
    return node;
  }
  return sequence();
}
const escapeLatex = (s: string) =>
  s.replace(
    /[\\{}%$&#_^~]/g,
    (c) =>
      ({
        "\\": "\\textbackslash{}",
        "~": "\\textasciitilde{}",
        "^": "\\textasciicircum{}",
      })[c] ?? `\\${c}`,
  );
export function toLatex(n: MathNode): string {
  switch (n.kind) {
    case "sequence":
      return n.items.map(toLatex).join(" ");
    case "symbol":
      return (
        symbols[n.value] ??
        (/^[a-zA-Z]+$/.test(n.value) && n.value.length > 1
          ? `\\mathit{${n.value}}`
          : escapeLatex(n.value))
      );
    case "literal":
      return `\\text{${escapeLatex(n.value)}}`;
    case "group":
      return n.open === "{"
        ? `{${toLatex(n.body)}}`
        : `\\left${n.open}${toLatex(n.body)}\\right${n.open === "(" ? ")" : "]"}`;
    case "fraction":
      return `\\frac{${toLatex(n.numerator)}}{${toLatex(n.denominator)}}`;
    case "script":
      return `${toLatex(n.base)}${n.sub ? `_{${toLatex(n.sub)}}` : ""}${n.sup ? `^{${toLatex(n.sup)}}` : ""}`;
    case "call": {
      const a = toLatex(n.argument);
      if (n.name === "sqrt")
        return `\\sqrt${n.index ? `[${toLatex(n.index)}]` : ""}{${a}}`;
      if (["vec", "hat", "dot", "bar"].includes(n.name))
        return `\\${n.name}{${a}}`;
      if (n.name === "abs") return `\\left|${a}\\right|`;
      return `\\${n.name}\\left(${a}\\right)`;
    }
  }
}
export function mathLatex(source: string): string {
  return toLatex(parseMath(source));
}
export function matrixSize(source: string): [number, number] | null {
  const m = source.trim().match(/^matrix_(\d+),(\d+)$/);
  return m
    ? [Math.min(12, Math.max(1, +m[1])), Math.min(12, Math.max(1, +m[2]))]
    : null;
}
export function resizeMatrix(cells: string[][], rows: number, cols: number) {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => cells[r]?.[c] ?? ""),
  );
}
export function matrixLatex(cells: string[][]) {
  return `\\begin{pmatrix}${cells.map((row) => row.map(mathLatex).join(" & ")).join(" \\\\ ")}\\end{pmatrix}`;
}

export function formulaView(block: {
  source: string;
  cells?: string[][];
  latex?: string;
}) {
  const size = matrixSize(block.source);
  const cells = size ? resizeMatrix(block.cells ?? [], ...size) : null;
  const latex =
    block.latex ?? (cells ? matrixLatex(cells) : mathLatex(block.source));
  return { size, cells, latex };
}
