import type { JSONContent } from "@tiptap/core";
import {
  seedWorkspace as seedLegacy,
  validateWorkspace as validateLegacy,
} from "./legacy";
export { newBlock, blockText, uid } from "./legacy";
export type { Block, Shape, Point } from "./legacy";
import { uid, blockText, type Block } from "./legacy";
export type Note = {
  id: string;
  title: string;
  parentId: string | null;
  tags: string[];
  content: JSONContent | string;
  updated: string;
};
export type Folder = { id: string; title: string; parentId: string | null };
export type Workspace = {
  version: 2;
  name: string;
  notes: Note[];
  folders: Folder[];
  activeId: string;
  tabs: string[];
};
export type TreeNode =
  (Note & { kind: "note" }) | (Folder & { kind: "folder" });
export const emptyContent = (): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph" }],
});
export function newNote(parentId: string | null = null): Note {
  return {
    id: uid(),
    title: "Без названия",
    parentId,
    tags: [],
    content: emptyContent(),
    updated: new Date().toISOString(),
  };
}
export function emptyWorkspace(name = "Новый проект"): Workspace {
  return { version: 2, name, notes: [], folders: [], activeId: "", tabs: [] };
}
export function portableTitle(title: string): string {
  let value = [...title]
    .slice(0, 100)
    .join("")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim()
    .replace(/\.+$/, "");
  while (new TextEncoder().encode(value).length > 200)
    value = [...value].slice(0, -1).join("");
  if (!value) value = "Без названия";
  if (
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(value) ||
    value.toLowerCase() === ".notarium"
  )
    value = "_" + value;
  return value;
}
const escapeAttribute = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
export function migrateWorkspace(value: unknown): Workspace {
  const old = validateLegacy(value);
  const folderIds = new Map(old.folders.map((name) => [name, uid()]));
  for (const n of old.notes)
    if (n.folder && !folderIds.has(n.folder)) folderIds.set(n.folder, uid());
  const migrated: Workspace = {
    version: 2,
    name: old.name,
    activeId: old.activeId,
    tabs: old.tabs,
    folders: [...folderIds].map(([title, id]) => ({
      id,
      title,
      parentId: null,
    })),
    notes: old.notes.map((n) => ({
      id: n.id,
      title: n.title,
      parentId: folderIds.get(n.folder) ?? null,
      tags: n.tags,
      updated: n.updated,
      content:
        n.blocks
          .map((b) => {
            if (b.type === "text") return b.html;
            const data = escapeAttribute(JSON.stringify(b));
            return b.type === "math"
              ? `<p><span data-notarium-math="${data}"></span></p>`
              : `<div data-notarium-${b.type}="${data}"></div>`;
          })
          .join("") || "<p></p>",
    })),
  };
  const used = new Map<string, Set<string>>();
  for (const node of [...migrated.folders, ...migrated.notes]) {
    const names = used.get(node.parentId ?? "") ?? new Set<string>();
    const base = portableTitle(node.title);
    let name = base,
      i = 2;
    while (names.has(name.toLocaleLowerCase()))
      name = portableTitle(base.slice(0, 70)) + ` (${i++})`;
    node.title = name;
    names.add(name.toLocaleLowerCase());
    used.set(node.parentId ?? "", names);
  }
  return migrated;
}
export function seedWorkspace(): Workspace {
  return migrateWorkspace(seedLegacy());
}
export function validateObject(block: unknown): Block {
  const result = validateLegacy({
    version: 1,
    name: "validation",
    folders: [],
    tabs: [],
    activeId: "n",
    notes: [
      {
        id: "n",
        title: "",
        folder: "",
        tags: [],
        updated: "",
        blocks: [block],
      },
    ],
  });
  return result.notes[0].blocks[0];
}
const nodeTypes = new Set([
  "doc",
  "paragraph",
  "text",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "codeBlock",
  "horizontalRule",
  "hardBreak",
  "image",
  "table",
  "tableRow",
  "tableHeader",
  "tableCell",
  "mathObject",
  "drawingObject",
  "plotObject",
  "inlineMath",
]);
function validateContent(
  value: unknown,
  depth = 0,
  counter = { value: 0 },
): void {
  if (depth > 100 || ++counter.value > 100000)
    throw new Error("Слишком сложный документ");
  const n = value as JSONContent;
  if (!n || typeof n.type !== "string" || !nodeTypes.has(n.type))
    throw new Error("Неизвестный элемент документа");
  if (n.text !== undefined && typeof n.text !== "string")
    throw new Error("Повреждён текст");
  if (["mathObject", "drawingObject", "plotObject"].includes(n.type)) {
    const b = validateObject(n.attrs?.data);
    if (n.type !== `${b.type}Object`) throw new Error("Неверный тип объекта");
  }
  if (n.content !== undefined) {
    if (!Array.isArray(n.content)) throw new Error("Повреждён документ");
    n.content.forEach((c) => validateContent(c, depth + 1, counter));
  }
}
export function treeNodes(w: Workspace): TreeNode[] {
  return [
    ...w.folders.map((f) => ({ ...f, kind: "folder" as const })),
    ...w.notes.map((n) => ({ ...n, kind: "note" as const })),
  ];
}
export function descendants(w: Workspace, id: string): Set<string> {
  const ids = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of treeNodes(w))
      if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
        ids.add(n.id);
        changed = true;
      }
  }
  return ids;
}
export function moveNode(
  w: Workspace,
  id: string,
  parentId: string | null,
): Workspace {
  if (!treeNodes(w).some((n) => n.id === id))
    throw new Error("Объект не найден");
  if (
    parentId &&
    (!treeNodes(w).some((n) => n.id === parentId) ||
      descendants(w, id).has(parentId))
  )
    throw new Error("Нельзя переместить объект в себя или своего потомка");
  const moving = treeNodes(w).find((n) => n.id === id)!;
  if (
    treeNodes(w).some(
      (n) =>
        n.id !== id &&
        n.parentId === parentId &&
        portableTitle(n.title).toLocaleLowerCase() ===
          portableTitle(moving.title).toLocaleLowerCase(),
    )
  )
    throw new Error("В этой папке уже есть объект с таким именем");
  return {
    ...w,
    folders: w.folders.map((n) => (n.id === id ? { ...n, parentId } : n)),
    notes: w.notes.map((n) => (n.id === id ? { ...n, parentId } : n)),
  };
}
export function removeNode(w: Workspace, id: string): Workspace {
  const ids = descendants(w, id),
    notes = w.notes.filter((n) => !ids.has(n.id)),
    tabs = w.tabs.filter((n) => !ids.has(n));
  return {
    ...w,
    notes,
    folders: w.folders.filter((n) => !ids.has(n.id)),
    tabs,
    activeId: ids.has(w.activeId) ? (tabs.at(-1) ?? "") : w.activeId,
  };
}
export function uniqueTitle(
  w: Workspace,
  parentId: string | null,
  base = "Без названия",
): string {
  const titles = new Set(
    treeNodes(w)
      .filter((n) => n.parentId === parentId)
      .map((n) => portableTitle(n.title).toLocaleLowerCase()),
  );
  let title = base,
    i = 2;
  while (titles.has(portableTitle(title).toLocaleLowerCase()))
    title = `${base} (${i++})`;
  return title;
}
export function documentText(content: JSONContent | string): string {
  if (typeof content === "string") return content.replace(/<[^>]*>/g, " ");
  return [
    content.text ?? "",
    content.attrs?.data ? blockText(content.attrs.data as Block) : "",
    ...(content.content ?? []).map(documentText),
  ].join(" ");
}
export function validateWorkspace(value: unknown): Workspace {
  if ((value as { version?: number })?.version === 1)
    return migrateWorkspace(value);
  const w = value as Workspace;
  if (
    !w ||
    w.version !== 2 ||
    typeof w.name !== "string" ||
    !Array.isArray(w.notes) ||
    !Array.isArray(w.folders) ||
    !Array.isArray(w.tabs)
  )
    throw new Error("Неподдерживаемый формат проекта");
  const ids = new Set<string>();
  for (const n of [...w.folders, ...w.notes]) {
    if (
      !n ||
      typeof n.id !== "string" ||
      !n.id ||
      ids.has(n.id) ||
      typeof n.title !== "string" ||
      !(
        n.parentId === null ||
        (typeof n.parentId === "string" && n.parentId.length > 0)
      )
    )
      throw new Error("Повреждено дерево проекта");
    ids.add(n.id);
  }
  const nodes = treeNodes(w);
  for (const n of nodes) {
    const seen = new Set([n.id]);
    let parent = n.parentId;
    while (parent) {
      if (seen.size > 128) throw new Error("Слишком глубокое дерево проекта");
      if (!ids.has(parent) || seen.has(parent))
        throw new Error("Повреждены связи дерева проекта");
      seen.add(parent);
      parent = nodes.find((x) => x.id === parent)!.parentId;
    }
  }
  for (const n of w.notes) {
    if (
      !Array.isArray(n.tags) ||
      !n.tags.every((t) => typeof t === "string") ||
      typeof n.updated !== "string"
    )
      throw new Error("Повреждён документ");
    if (typeof n.content !== "string") validateContent(n.content);
  }
  const noteIds = new Set(w.notes.map((n) => n.id));
  return {
    ...w,
    tabs: w.tabs.filter((id) => noteIds.has(id)),
    activeId: noteIds.has(w.activeId) ? w.activeId : (w.notes[0]?.id ?? ""),
  };
}
