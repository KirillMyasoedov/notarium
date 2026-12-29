import { ProjectIndex } from "./projectTree";
import { availableTitle, titleKey, portableTitle } from "./titles";
export { portableTitle } from "./titles";
export { validateObject } from "./blocks";
import type { JSONContent } from "@tiptap/core";
import {
  seedWorkspace as seedLegacy,
  validateWorkspace as validateLegacy,
} from "./legacy";
export { newBlock, blockText, uid } from "./blocks";
export type { Block, Shape, Point } from "./blocks";
import { uid, blockText, validateObject, type Block } from "./blocks";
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
    node.title = availableTitle(node.title, names);
    names.add(titleKey(node.title));
    used.set(node.parentId ?? "", names);
  }
  return migrated;
}
export function seedWorkspace(): Workspace {
  return migrateWorkspace(seedLegacy());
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
  const place = n.attrs?.placement;
  if (
    place != null &&
    (!Number.isFinite(place.x) ||
      !Number.isFinite(place.y) ||
      place.x < 0 ||
      place.y < 0 ||
      place.x > 1e6 ||
      place.y > 1e8 ||
      (place.width !== undefined &&
        (!Number.isFinite(place.width) ||
          place.width <= 0 ||
          place.width > 1e6)))
  )
    throw new Error("Повреждены координаты объекта");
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
export function descendants(w: Workspace, id: string) {
  return new ProjectIndex(w).subtree(id);
}
export function titleTaken(
  tree: ProjectIndex,
  id: string,
  parentId: string | null,
  title: string,
) {
  const key = titleKey(title);
  return tree
    .childrenOf(parentId)
    .some((n) => n.id !== id && titleKey(n.title) === key);
}
function updateNode(
  w: Workspace,
  id: string,
  patch: Partial<Pick<Folder, "title" | "parentId">>,
) {
  return {
    ...w,
    folders: w.folders.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    notes: w.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
  };
}
export function renameNode(w: Workspace, id: string, value: string): Workspace {
  const tree = new ProjectIndex(w);
  const node = tree.get(id);
  if (!node) throw new Error("Объект не найден");
  const title = value.trim();
  if (!title) throw new Error("Введите имя");
  if (title !== portableTitle(title))
    throw new Error("Имя содержит недопустимые символы или слишком длинное");
  if (titleTaken(tree, id, node.parentId, title))
    throw new Error("В этой папке уже есть объект с таким именем");
  return updateNode(w, id, { title });
}
export function moveNode(
  w: Workspace,
  id: string,
  parentId: string | null,
): Workspace {
  const tree = new ProjectIndex(w);
  const moving = tree.get(id);
  if (!moving) throw new Error("Объект не найден");
  if (parentId && (!tree.get(parentId) || tree.subtree(id).has(parentId)))
    throw new Error("Нельзя переместить объект в себя или своего потомка");
  if (titleTaken(tree, id, parentId, moving.title))
    throw new Error("В этой папке уже есть объект с таким именем");
  return updateNode(w, id, { parentId });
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
  const siblings = new ProjectIndex(w).childrenOf(parentId);
  return availableTitle(base, new Set(siblings.map((n) => titleKey(n.title))));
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
  const nodes = new ProjectIndex(w);
  for (const n of nodes.nodes) {
    const seen = new Set([n.id]);
    let parent = n.parentId;
    while (parent) {
      if (seen.size > 128) throw new Error("Слишком глубокое дерево проекта");
      if (!ids.has(parent) || seen.has(parent))
        throw new Error("Повреждены связи дерева проекта");
      seen.add(parent);
      parent = nodes.get(parent)!.parentId;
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
