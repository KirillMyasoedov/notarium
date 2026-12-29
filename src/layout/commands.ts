import { closeHistory } from "@tiptap/pm/history";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/core";
import {
  canvasBoundsLimits,
  defaultCanvasBounds,
  type Block,
  type Point,
} from "../core/blocks";
import { PageMeasure, type Item } from "./measure";
import { placementFor } from "./pageLayout";
import { cell, snap, type Placement } from "./grid";

// Capture the flow positions in the same undo step as the first spatial edit.
export function commitLayout(
  page: PageMeasure,
  change: (tr: Transaction) => void,
) {
  const { editor } = page;
  const tr = closeHistory(editor.state.tr);
  for (const item of page.items) {
    if (item.placement || !("placement" in item.node.attrs)) continue;
    tr.setNodeAttribute(item.pos, "placement", placementFor(item));
  }
  change(tr);
  editor.view.dispatch(tr);
  editor.view.dispatch(closeHistory(editor.state.tr));
}

export function insertAtPoint(page: PageMeasure, point: Point) {
  const { editor } = page;
  const x = Math.min(page.width - cell, Math.max(0, snap(point.x)));
  const lineHeight = parseFloat(getComputedStyle(page.root).lineHeight) || 26;
  const y = Math.max(0, snap(point.y - lineHeight / 2));
  const grid = page.grid();
  if (grid.conflicts([{ x, y, width: cell, height: lineHeight }], false).length)
    return false;
  const anchor =
    page.items.find((i) => i.box.y > y)?.pos ?? editor.state.doc.content.size;
  const empty = page.items.find(
    (i) =>
      i.node.type.name === "paragraph" &&
      !i.node.content.size &&
      i.box.y <= point.y &&
      i.box.y + i.box.height >= point.y,
  );
  commitLayout(page, (tr) => {
    const pos = empty?.pos ?? anchor;
    if (empty) tr.setNodeAttribute(pos, "placement", { x, y });
    else
      tr.insert(
        pos,
        editor.schema.nodes.paragraph.create({ placement: { x, y } }),
      );
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
  });
  editor.view.focus();
  return true;
}

export function insertGraphic(editor: Editor, data: Block) {
  const { selection } = editor.state;
  if (selection.$from.depth !== 1 || !selection.$from.parent.attrs.placement)
    return false;
  const page = new PageMeasure(editor);
  const target = page.items.find((i) => i.pos === selection.$from.before());
  if (!target) return false;
  const empty = !target.node.content.size;
  const grid = page.grid();
  const scale = page.width / defaultCanvasBounds.width;
  const drawing = data.type === "drawing";
  const min = {
    x: drawing
      ? canvasBoundsLimits.width.min * scale
      : Math.min(210, page.width),
    y: drawing ? canvasBoundsLimits.height.min * scale + 30 : 240,
  };
  let x = target.box.x,
    y = target.box.y + (empty ? 0 : target.box.height + cell * 2);
  const preferred = {
    x: page.width,
    y: drawing ? defaultCanvasBounds.height * scale + 30 : 420,
  };
  let size = grid.space({ x, y }, min, preferred);
  if (!size) {
    x = 0;
    y = Math.max(y, ...grid.taken.map((r) => r.y + r.height + cell));
    size = { width: preferred.x, height: preferred.y };
  }
  if (data.type === "drawing")
    data = {
      ...data,
      canvasBounds: {
        x: 0,
        y: 0,
        width: size.width / scale,
        height: (size.height - 30) / scale,
      },
    };
  const node = editor.schema.nodes[data.type + "Object"].create({
    data,
    placement: { x, y, width: size.width },
  });
  commitLayout(page, (tr) => {
    const pos = target.pos + target.node.nodeSize;
    if (empty) tr.replaceWith(target.pos, pos, node);
    else tr.insert(pos, node);
  });
  return true;
}

export function commitMove(
  page: PageMeasure,
  item: Item,
  placement: Placement,
  data?: Block,
) {
  commitLayout(page, (tr) => {
    tr.setNodeAttribute(item.pos, "placement", placement);
    if (data) tr.setNodeAttribute(item.pos, "data", data);
  });
}
