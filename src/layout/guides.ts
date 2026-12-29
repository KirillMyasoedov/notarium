import { invoke } from "@tauri-apps/api/core";
import type { Editor } from "@tiptap/core";
import type { CanvasBounds } from "../core/blocks";
import { cell } from "./grid";
import { PageMeasure, type Item } from "./measure";

type GuideOptions = { showGrid: boolean; showObjectBounds: boolean };

// Keep the guide layer outside ProseMirror. Its elements must never become
// editable, take part in collision detection or enter the saved document.
export class PageGuides {
  private layer = document.createElement("div");
  private lines = new WeakMap<Element, HTMLElement[]>();
  private generation = 0;

  private showBounds = false;
  constructor(
    private editor: Editor,
    private refresh: () => void,
  ) {
    this.layer.className = "layout-guides";
    this.layer.setAttribute("aria-hidden", "true");
    this.layer.style.setProperty("--cell-size", cell + "px");

    window.addEventListener("focus", this.load);
    void this.load();
  }

  private load = async () => {
    const generation = ++this.generation;
    try {
      const options = await invoke<GuideOptions>("layout_guides");
      if (generation !== this.generation || this.editor.isDestroyed) return;
      this.showBounds = options.showObjectBounds;
      this.layer.classList.toggle("show-grid", options.showGrid);
      if (!this.showBounds) {
        this.lines = new WeakMap();
        this.layer.replaceChildren();
      }
      if (options.showGrid || this.showBounds) {
        this.editor.view.dom.after(this.layer);
        this.refresh();
      } else this.layer.remove();
    } catch (error) {
      // Keep the last working display when the file is temporarily incomplete.
      console.warn("Не удалось прочитать notarium-layout.json", error);
    }
  };

  private position(rect: HTMLElement, box: CanvasBounds) {
    const style = rect.style;
    if (style.left !== box.x + "px") style.left = box.x + "px";
    if (style.top !== box.y + "px") style.top = box.y + "px";
    if (style.width !== box.width + "px") style.width = box.width + "px";
    if (style.height !== box.height + "px") style.height = box.height + "px";
  }
  updateLines(item: Item) {
    if (!this.showBounds) return true;
    const lines = this.lines.get(item.element);
    if (!lines || lines.length !== item.parts.length) return false;
    lines.forEach((rect, i) => this.position(rect, item.parts[i]));
    return true;
  }
  get needsMeasure() {
    return this.showBounds;
  }
  draw(page: PageMeasure) {
    if (!this.showBounds) return;
    let next = this.layer.firstElementChild as HTMLElement | null;
    const fragment = document.createDocumentFragment();
    const outline = (box: CanvasBounds, kind: string) => {
      const rect = next ?? document.createElement("div");
      if (next) next = next.nextElementSibling as HTMLElement | null;
      else fragment.append(rect);
      const name = "layout-bound " + kind;
      if (rect.className !== name) rect.className = name;
      this.position(rect, box);
      return rect;
    };
    for (const item of page.items) {
      this.lines.set(
        item.element,
        item.parts.map((part) =>
          outline(part, item.graphic ? "graphic" : "line"),
        ),
      );
      for (const formula of item.element.querySelectorAll(".node-mathObject")) {
        outline(page.rect(formula.getBoundingClientRect()), "math");
      }
    }
    while (next) {
      const old = next;
      next = old.nextElementSibling as HTMLElement | null;
      old.remove();
    }
    if (fragment.childElementCount) this.layer.append(fragment);
  }

  destroy() {
    this.generation++;
    window.removeEventListener("focus", this.load);

    this.layer.remove();
  }
}
