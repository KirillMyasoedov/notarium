export const defaultShortcuts = {
  newNote: "Ctrl+N",
  commands: "Ctrl+K",
  search: "Ctrl+Shift+F",
  math: "Ctrl+Alt+2",
  drawing: "Ctrl+Alt+3",
  plot: "Ctrl+Alt+4",
};
export type Action = keyof typeof defaultShortcuts;
export const actionLabels: Record<Action, string> = {
  newNote: "Новая запись",
  commands: "Команды",
  search: "Поиск",
  math: "Вставить формулу",
  drawing: "Вставить рисунок",
  plot: "Вставить график",
};
export type Preferences = {
  zoom: number;
  shortcuts: Record<Action, string>;
  lastTextColor: string;
  mathCompletion: boolean;
};
export const clampZoom = (n: number) =>
  Math.max(25, Math.min(250, Math.round(n)));
export function normalizePreferences(
  raw: Partial<Preferences> | null,
): Preferences {
  return {
    mathCompletion:
      typeof raw?.mathCompletion === "boolean" ? raw.mathCompletion : true,
    zoom: clampZoom(Number(raw?.zoom) || 100),
    shortcuts: { ...defaultShortcuts, ...raw?.shortcuts },
    lastTextColor:
      typeof raw?.lastTextColor === "string" &&
      /^#[0-9a-f]{6}$/i.test(raw.lastTextColor)
        ? raw.lastTextColor
        : "#000000",
  };
}
export function keyChord(
  e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "key">,
): string {
  if (["Control", "Meta", "Alt", "Shift"].includes(e.key)) return "";
  return [
    e.ctrlKey || e.metaKey ? "Ctrl" : "",
    e.altKey ? "Alt" : "",
    e.shiftKey ? "Shift" : "",
    e.key.length === 1 ? e.key.toUpperCase() : e.key,
  ]
    .filter(Boolean)
    .join("+");
}
