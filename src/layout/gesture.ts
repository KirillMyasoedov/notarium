import type { CanvasBounds as Rect, Point } from "../core/blocks";
import { PageDrag, translated, occupied, intersects } from "./grid";
import { commitLayout, commitMove } from "./commands";
import { GraphicResize } from "./resize";
import type { Item, PageMeasure } from "./measure";
import type { DrawingEdge } from "../core/frameGesture";

// Preview movement without writing styles into the editable document.
export class PageGesture {
  private preview?: HTMLElement;
  private original: HTMLElement;
  private drag: PageDrag;
  private resize?: GraphicResize;
  private box: Rect;
  private current: Rect;
  private formulaPos?: number;
  private inlineSource?: Rect;
  private animation?: Animation;
  private dragStyle?: HTMLStyleElement;
  private textStyle?: CSSStyleDeclaration;
  constructor(
    private page: PageMeasure,
    private item: Item,
    private start: Point,
    edge?: DrawingEdge,
    formula?: HTMLElement,
  ) {
    const grid = page.grid(item);
    this.original =
      formula ??
      item.element.querySelector<HTMLElement>(".drawing-block,.plot-block") ??
      item.element;
    this.box = item.box;
    let parts = item.parts;
    if (formula && item.node.childCount > 1) {
      this.box = page.rect(formula.getBoundingClientRect());
      this.formulaPos = page.editor.view.posAtDOM(
        formula.parentNode!,
        Array.prototype.indexOf.call(formula.parentNode!.childNodes, formula),
      );
      parts = [this.box];
      // The remaining text closes the inline gap when the formula leaves.
      for (const line of item.parts) {
        if (
          line.y <= this.box.y + this.box.height / 2 &&
          line.y + line.height >= this.box.y + this.box.height / 2
        ) {
          const width = Math.max(0, line.width - this.box.width);
          if (width) {
            this.inlineSource = occupied({ ...line, width }, false);
            grid.reserve([this.inlineSource], false);
          }
        } else grid.reserve([line], false);
      }
    }
    this.current = this.box;
    this.drag = new PageDrag(
      grid,
      parts.length ? parts : [this.box],
      item.graphic,
      this.box,
    );
    if (edge) this.resize = new GraphicResize(grid, item, edge);
    // A copy outside the editor would lose inherited typography, task list
    // styles and line wrapping. Translate text blocks in their own context.
    if (!item.graphic && !formula && !edge) {
      // Style only the moving block. Updating the editable node's attributes
      // would trigger ProseMirror's mutation observer on every pointer event.
      const index =
        Array.prototype.indexOf.call(page.root.children, item.element) + 1;
      this.dragStyle = document.createElement("style");
      this.dragStyle.textContent = `.continuous-editor.moving-object > :nth-child(${index}){
        opacity:.72;z-index:10;pointer-events:none;
        outline:1px dashed #888cec;will-change:transform;
      }`;
      document.head.append(this.dragStyle);
      this.textStyle = (
        this.dragStyle.sheet!.cssRules[0] as CSSStyleRule
      ).style;
      return;
    }
    this.preview = this.original.cloneNode(true) as HTMLElement;
    this.preview.setAttribute("aria-hidden", "true");
    this.preview.classList.add("page-preview");
    const parent = page.root.parentElement!;
    const rect = parent.getBoundingClientRect();
    this.preview.style.cssText =
      "position:absolute;pointer-events:none;z-index:10;margin:0;translate:none;";
    this.preview.style.left =
      (page.origin.left - rect.left) / page.scale + "px";
    this.preview.style.top = (page.origin.top - rect.top) / page.scale + "px";

    parent.append(this.preview);
    this.animation = this.original.animate([{ opacity: 0 }, { opacity: 0 }], {
      duration: 1000,
      iterations: Infinity,
    });
  }
  move(point: Point) {
    const delta = { x: point.x - this.start.x, y: point.y - this.start.y };
    if (
      this.current === this.box &&
      Math.hypot(delta.x, delta.y) < 2 &&
      (!this.preview || this.preview.style.transform)
    )
      return;
    const r = (this.current =
      !delta.x && !delta.y
        ? this.box
        : this.resize
          ? this.resize.at(delta)
          : translated(this.box, this.drag.move(delta)));
    if (!this.preview) {
      this.textStyle!.transform = `translate(${r.x - this.box.x}px, ${r.y - this.box.y}px)`;
      return;
    }
    Object.assign(this.preview.style, {
      transform: `translate(${r.x}px, ${r.y}px)`,
      width: r.width + "px",
    });
    if (this.resize) {
      const frame = this.preview.querySelector<HTMLElement>(".drawing-frame");
      const source = this.original.querySelector(".drawing-frame");
      if (frame && source) {
        frame.style.height =
          source.getBoundingClientRect().height / this.page.scale +
          r.height -
          this.box.height +
          "px";
        frame.style.overflow = "hidden";
        const svg = frame.querySelector<SVGSVGElement>("svg.drawing-canvas");
        const old =
          this.original.querySelector<SVGSVGElement>("svg.drawing-canvas");
        if (svg && old) {
          const scale = old.viewBox.baseVal.width / this.box.width;
          const v = old.viewBox.baseVal;
          svg.setAttribute(
            "viewBox",
            [
              v.x + (r.x - this.box.x) * scale,
              v.y + (r.y - this.box.y) * scale,
              v.width + (r.width - this.box.width) * scale,
              v.height + (r.height - this.box.height) * scale,
            ].join(" "),
          );
        }
      }
    }
  }
  finish(save: boolean) {
    this.preview?.remove();
    this.dragStyle?.remove();
    this.animation?.cancel();
    const { x, y, width, height } = this.current;
    if (
      !save ||
      (x === this.box.x &&
        y === this.box.y &&
        width === this.box.width &&
        height === this.box.height)
    )
      return;
    const { item, page } = this;
    const pos = this.formulaPos;
    if (pos !== undefined) {
      if (
        this.inlineSource &&
        intersects(occupied(this.current, false), this.inlineSource)
      )
        return;
      const formula = page.editor.state.doc.nodeAt(pos);
      if (formula?.type.name !== "mathObject") return;
      commitLayout(page, (tr) => {
        tr.delete(pos, pos + formula.nodeSize);
        tr.insert(
          tr.mapping.map(item.pos + item.node.nodeSize),
          page.editor.schema.nodes.paragraph.create(
            { placement: { x, y } },
            formula,
          ),
        );
      });
      return;
    }
    const block = item.node.attrs.data;
    const data =
      this.resize && block?.type === "drawing"
        ? { ...block, canvasBounds: this.resize.canvas(this.current) }
        : undefined;
    commitMove(page, item, item.graphic ? { x, y, width } : { x, y }, data);
  }
}
