import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

// ProseMirror shares unchanged immutable nodes between revisions. Keep the
// JSON of those blocks shared too, including in the project undo history.
const blocks = new WeakMap<Node, JSONContent>();

export function documentSnapshot(doc: Node): JSONContent {
  const snapshot = doc.copy().toJSON() as JSONContent;
  if (!doc.childCount) return snapshot;
  const content: JSONContent[] = [];
  doc.forEach((node) => {
    let json = blocks.get(node);
    if (!json) {
      json = node.toJSON() as JSONContent;
      blocks.set(node, json);
    }
    content.push(json);
  });
  return { ...snapshot, content };
}
