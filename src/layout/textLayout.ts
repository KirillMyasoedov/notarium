import type { Editor } from "@tiptap/core";
import { PageMeasure, type Item } from "./measure";
import type { PageGrid } from "./grid";
import type { PageGuides } from "./guides";

// The full layout owns wrapping and collisions. A change to one paragraph
// needs only its own measurement while its line count and available space hold.
export class TextLayout {
  private obstacles?: { index: number; grid: PageGrid };
  private last?: Item;

  constructor(
    private page: PageMeasure,
    private spatial: boolean,
  ) {}

  measuredResize(entry: ResizeObserverEntry) {
    if (entry.target !== this.last?.element) return false;
    const rect = entry.target.getBoundingClientRect();
    return (
      rect.width / this.page.scale === this.last.box.width &&
      rect.height / this.page.scale === this.last.box.height
    );
  }

  update(editor: Editor, guides: PageGuides) {
    const { doc, selection } = editor.state;
    const index = selection.$from.index(0);
    const { items } = this.page;
    const previous = items[index];
    if (!previous || doc.childCount !== items.length) return false;
    const node = doc.child(index);
    if (
      !node.isTextblock ||
      node.type.spec.code ||
      !node.sameMarkup(previous.node) ||
      node.content.content.some((child) => !child.isText) ||
      previous.node.content.content.some((child) => !child.isText) ||
      items.some((item, i) => i !== index && item.node !== doc.child(i))
    )
      return false;

    const single = new PageMeasure(editor, true, index);
    const item = single.items[0];
    if (
      !item ||
      item.element !== previous.element ||
      single.scale !== this.page.scale ||
      single.width !== this.page.width ||
      item.box.height !== previous.box.height ||
      item.box.x !== previous.box.x ||
      item.box.y !== previous.box.y ||
      item.parts.length !== previous.parts.length
    )
      return false;
    if (this.spatial) {
      if (this.obstacles?.index !== index)
        this.obstacles = { index, grid: this.page.grid(previous) };
      if (!this.obstacles.grid.fits(item.parts, false)) return false;
    }
    if (!guides.updateLines(item)) return false;
    items[index] = item;
    this.last = item;
    return true;
  }
}
