import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { CanvasBounds as Rect, Point } from "../core/blocks";
import { right, bottom, type Placement, PageGrid } from "./grid";

export type Item = {
  node: PMNode;
  pos: number;
  element: HTMLElement;
  box: Rect;
  parts: Rect[];
  graphic: boolean;
  placement?: Placement;
};

// offsetWidth rounds fractional CSS pixels. At non-integer zoom this can
// put a full-width frame beyond the page even when its right edge is fixed.
export function documentScale(element: HTMLElement) {
  return (
    Number(
      element.closest<HTMLElement>("[data-document-scale]")?.dataset
        .documentScale,
    ) || 1
  );
}

// ProseMirror preserves node identity for unchanged paragraphs. Only cache
// plain text: embedded formulas and images can resize independently.
const measuredLines = new WeakMap<
  HTMLElement,
  { node: PMNode; box: Rect; scale: number; lines: Rect[] }
>();
export class PageMeasure {
  readonly root: HTMLElement;
  readonly origin: DOMRect;
  readonly scale: number;
  readonly width: number;
  readonly items: Item[] = [];
  constructor(
    readonly editor: Editor,
    measureLines = true,
    onlyIndex?: number,
  ) {
    this.root = editor.view.dom;
    this.origin = this.root.getBoundingClientRect();
    this.scale = documentScale(this.root);
    this.width = this.origin.width / this.scale;
    const children = this.root.children;
    editor.state.doc.forEach((node, pos, index) => {
      if (onlyIndex !== undefined && onlyIndex !== index) return;
      const element =
        children.length === editor.state.doc.childCount
          ? children[index]
          : editor.view.nodeDOM(pos);
      if (!(element instanceof HTMLElement)) return;
      const frame = element.querySelector<HTMLElement>(
        ".drawing-block,.plot-block",
      );
      const graphic = ["drawingObject", "plotObject", "image"].includes(
        node.type.name,
      );
      const box = this.rect((frame ?? element).getBoundingClientRect());
      const parts =
        measureLines && node.isTextblock && !node.type.spec.code
          ? this.textLines(node, element, box)
          : [box];
      this.items.push({
        node,
        pos,
        element,
        box,
        parts,
        graphic,
        placement: node.attrs.placement,
      });
    });
  }
  point(clientX: number, clientY: number): Point {
    return {
      x: (clientX - this.origin.left) / this.scale,
      y: (clientY - this.origin.top) / this.scale,
    };
  }
  rect(r: DOMRect): Rect {
    return {
      ...this.point(r.left, r.top),
      width: r.width / this.scale,
      height: r.height / this.scale,
    };
  }
  grid(exclude?: Item) {
    const grid = new PageGrid(this.width);
    for (const item of this.items)
      if (item !== exclude) grid.reserve(item.parts, item.graphic);
    return grid;
  }
  private textLines(node: PMNode, element: HTMLElement, box: Rect) {
    if (!node.content.size) return [];
    if (node.childCount !== 1 || !node.firstChild?.isText)
      return this.lines(element, box);
    const cached = measuredLines.get(element);
    if (
      cached &&
      cached.node === node &&
      cached.scale === this.scale &&
      cached.box.width === box.width &&
      cached.box.height === box.height
    ) {
      const dx = box.x - cached.box.x,
        dy = box.y - cached.box.y;
      return dx || dy
        ? cached.lines.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }))
        : cached.lines;
    }
    const lines = this.lines(element, box);
    measuredLines.set(element, { node, box, scale: this.scale, lines });
    return lines;
  }
  // Read actual glyph runs, including formatted spans. Formula popovers
  // are controls, not text, and must never increase the occupied area.
  lines(element: HTMLElement, box: Rect) {
    const lines: Rect[] = [];
    const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 26;
    const append = (bounds: DOMRect) => {
      if (!bounds.width || !bounds.height) return;
      const r = this.rect(bounds);
      const center = r.y + r.height / 2;
      const line = lines.at(-1);
      if (line && center >= line.y && center <= bottom(line)) {
        line.width = Math.max(right(line), right(r)) - line.x;
        const end = Math.max(bottom(line), bottom(r));
        line.y = Math.min(line.y, r.y);
        line.height = end - line.y;
      } else {
        const height = Math.max(lineHeight, r.height);
        lines.push({
          x: box.x,
          y: Math.max(box.y, center - height / 2),
          width: right(r) - box.x,
          height,
        });
      }
    };
    const range = document.createRange();
    const walk = (el: globalThis.Node) => {
      if (el.nodeType === Node.TEXT_NODE) {
        range.selectNodeContents(el);
        for (const rect of Array.from(range.getClientRects())) append(rect);
      } else if (el instanceof Element && el.matches(".node-mathObject,img")) {
        append(el.getBoundingClientRect());
      } else el.childNodes.forEach(walk);
    };
    walk(element);
    return lines;
  }
}
