import { completions } from "./math";

// Complete mathematical names, keeping the expression itself unchanged until Tab.
export function mathCompletion(source: string, caret: number) {
  // Never draw a suggestion over an existing tail of the expression.
  if (caret !== source.length) return null;
  const before = source.slice(0, caret);
  if (/[a-zA-Z]/.test(source[caret] ?? "")) return null;
  if ((before.match(/(?<!\\)(?:\\\\)*"/g)?.length ?? 0) % 2) return null;
  const prefix = before.match(/[a-zA-Z]+$/)?.[0];
  if (!prefix || prefix.length < 2) return null;
  const word = completions.find(
    (word) =>
      word.startsWith(prefix) &&
      prefix.length < word.length &&
      prefix.length * 2 >= word.length,
  );
  return word ? { word, suffix: word.slice(prefix.length) } : null;
}
