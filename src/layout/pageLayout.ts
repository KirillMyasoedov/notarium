import { TextLayout } from "./textLayout";
import { PageGuides } from "./guides";
import { Extension, type Editor } from "@tiptap/core";
import {
  cell,
  gap,
  PageGrid,
  bottom,
  right,
  snap,
  translated,
  type Placement,
} from "./grid";
import { PageMeasure, type Item } from "./measure";
import { defaultCanvasBounds } from "../core/blocks";

export const PagePlacement = Extension.create({
  name: "pagePlacement",
  addGlobalAttributes() {
    return [
      {
        types: [
          "paragraph",
          "heading",
          "blockquote",
          "codeBlock",
          "bulletList",
          "orderedList",
          "taskList",
          "drawingObject",
          "plotObject",
          "image",
          "horizontalRule",
          "table",
        ],
        attributes: {
          placement: { default: null, rendered: false, keepOnSplit: false },
        },
      },
    ];
  },
});

export function placementFor(item: Item): Placement {
  const { x, y, width } = item.box;
  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    ...(item.graphic && width > 0 ? { width } : {}),
  };
}

// Scope generated rules to this editor. Writing style attributes on editable
// nodes directly would be interpreted as document changes by ProseMirror.
let serial = 0;
export class PageLayout {
  private style = document.createElement("style");
  private id = "notarium-page-" + ++serial;
  private observer: ResizeObserver;
  private scheduled = 0;
  private text?: TextLayout;
  private full = false;
  private settle?: ReturnType<typeof setTimeout>;
  private adjusted = false;
  private busy = false;
  private root: HTMLElement;
  private guides: PageGuides;
  constructor(private editor: Editor) {
    this.root = editor.view.dom;
    this.root.classList.add(this.id);
    document.head.append(this.style);
    this.guides = new PageGuides(editor, this.schedule);
    this.observer = new ResizeObserver((entries) => {
      if (entries.some((entry) => !this.text?.measuredResize(entry)))
        this.schedule();
    });
    this.observer.observe(this.root);
    editor.on("update", this.onEdit);
    this.refresh();
  }
  destroy() {
    this.editor.off("update", this.onEdit);
    clearTimeout(this.settle);
    cancelAnimationFrame(this.scheduled);
    this.observer.disconnect();
    this.guides.destroy();
    this.style.remove();
    this.root.classList.remove(this.id);
  }
  private schedule = () => {
    this.full = true;
    this.onEdit();
  };
  private onEdit = () => {
    if (this.scheduled || this.busy) return;
    this.scheduled = requestAnimationFrame(() => {
      this.scheduled = 0;
      if (this.busy || this.editor.isDestroyed) return;
      if (!this.full && this.text?.update(this.editor, this.guides)) {
        // A shorter paragraph may allow a previously displaced neighbour
        // to return to its saved anchor after the current burst of edits.
        if (this.adjusted) {
          clearTimeout(this.settle);
          this.settle = setTimeout(this.schedule, 140);
        }
        return;
      }
      this.refresh();
    });
  };
  private rules = new Map<number, { rule: CSSStyleRule; css: string }>();
  private heightRule?: CSSStyleRule;
  private observed = new WeakSet<Element>();
  private rule(selector: string) {
    const sheet = this.style.sheet!;
    const index = sheet.insertRule(
      `.${this.id}.continuous-editor${selector}{}`,
      sheet.cssRules.length,
    );
    return sheet.cssRules[index] as CSSStyleRule;
  }
  private clearRules() {
    if (!this.rules.size && !this.heightRule) return;
    const sheet = this.style.sheet!;
    while (sheet.cssRules.length) sheet.deleteRule(sheet.cssRules.length - 1);
    this.rules.clear();
    this.heightRule = undefined;
  }
  private render(page: PageMeasure, locations: Placement[], height?: number) {
    const indices = new Map(
      Array.from(this.root.children, (child, i) => [child, i + 1]),
    );
    if (
      this.rules.size &&
      (locations.length !== this.rules.size ||
        page.items.some((item) => !this.rules.has(indices.get(item.element)!)))
    ) {
      this.clearRules();
    }
    locations.forEach(({ x, y, width }, i) => {
      const index = indices.get(page.items[i].element)!;
      const size = width === undefined ? "fit-content" : width + "px";
      const css = `position:absolute;left:${x}px;top:${y}px;margin:0;width:${size};max-width:${Math.max(1, page.width - x)}px;min-width:1px`;
      let entry = this.rules.get(index);
      if (!entry) {
        entry = { rule: this.rule(` > :nth-child(${index})`), css: "" };
        this.rules.set(index, entry);
      }
      if (entry.css !== css) {
        entry.rule.style.cssText = css;
        entry.css = css;
      }
    });
    if (height !== undefined) {
      this.heightRule ??= this.rule("");
      const value = Math.max(440, height + 70) + "px";
      if (this.heightRule.style.minHeight !== value)
        this.heightRule.style.minHeight = value;
    }
  }
  refresh() {
    if (this.busy || this.editor.isDestroyed) return;
    clearTimeout(this.settle);
    this.full = false;
    this.adjusted = false;
    const arranged = this.arrange();
    const page =
      arranged ??
      (this.guides.needsMeasure ? new PageMeasure(this.editor) : undefined);
    this.text = page ? new TextLayout(page, !!arranged) : undefined;
    if (!page) return;
    for (const item of page.items) {
      if (!this.observed.has(item.element)) {
        this.observer.observe(item.element);
        this.observed.add(item.element);
      }
    }
    this.guides.draw(page);
  }
  private arrange() {
    let spatial = false;
    this.editor.state.doc.forEach((node) => {
      if (node.attrs.placement) spatial = true;
    });
    this.root.classList.toggle("spatial-page", spatial);
    if (!spatial) {
      this.clearRules();
      return;
    }
    const page = new PageMeasure(this.editor, false);
    const locations: Placement[] = [];
    let next = 24;
    for (const item of page.items) {
      const data = item.node.attrs.data;
      const width = item.graphic
        ? Math.min(
            page.width,
            item.placement?.width ??
              ((data?.canvasBounds?.width ?? defaultCanvasBounds.width) *
                page.width) /
                defaultCanvasBounds.width,
          )
        : undefined;
      const x = Math.min(
        Math.max(0, item.placement?.x ?? 0),
        Math.max(0, page.width - (width ?? cell)),
      );
      const y = Math.max(0, item.placement?.y ?? next);
      locations.push({ x, y, width });
      next = snap(y + item.box.height + cell);
    }
    this.render(page, locations);
    const measured = new PageMeasure(this.editor);
    const grid = new PageGrid(page.width);
    let extent = 0;
    // Fixed graphics take priority. Text wraps at their near edge, and
    // extra lines flow down only if their actual line rectangles collide.
    const order = measured.items
      .map((item, i) => ({ item, i }))
      .sort(
        (a, b) =>
          Number(!!b.item.placement) - Number(!!a.item.placement) ||
          Number(b.item.graphic) - Number(a.item.graphic) ||
          locations[a.i].y - locations[b.i].y,
      );
    for (const { item, i } of order) {
      const loc = locations[i];
      let parts = item.parts;
      if (!parts.length) parts = [{ ...item.box, width: cell }];
      let conflicts = grid.conflicts(parts, item.graphic);
      if (conflicts.length) this.adjusted = true;
      if (
        conflicts.length &&
        item.node.isTextblock &&
        !item.node.type.spec.code
      ) {
        const edge = Math.min(
          ...conflicts.filter((r) => r.x > loc.x + cell).map((r) => r.x),
        );
        if (edge < right(item.box)) {
          loc.width = edge - loc.x;
          this.render(page, locations);
          parts = measured.lines(
            item.element,
            measured.rect(item.element.getBoundingClientRect()),
          );
          conflicts = grid.conflicts(parts, false);
        }
      }
      while (conflicts.length) {
        const y = Math.max(...conflicts.map(bottom)) + (item.graphic ? gap : 0);
        const delta = { x: 0, y: Math.max(cell, y - loc.y) };
        loc.y += delta.y;
        parts = parts.map((p) => translated(p, delta));
        conflicts = grid.conflicts(parts, item.graphic);
      }
      if (item.parts.length) {
        item.parts = parts;
        grid.reserve(parts, item.graphic);
      }
      extent = Math.max(extent, ...parts.map(bottom));
    }
    this.render(page, locations, extent);
    return measured;
  }
  suspend() {
    this.busy = true;
  }
  resume() {
    this.busy = false;
    this.schedule();
  }
}
