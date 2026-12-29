import { documentScale } from "./measure";

// The editable paragraph's pseudo-element is only a hit area. WebKit can
// choose the insertion caret over generated content inside contenteditable.
// Use a single non-editable handle outside the document for the actual drag.
export class TextGrip {
  readonly handle = document.createElement("span");
  block: HTMLElement | null = null;
  private host: HTMLElement;

  constructor(private root: HTMLElement) {
    this.host = root.parentElement!;
    this.handle.className = "text-grip page-grip";
    this.handle.title = "Переместить текст";
    this.handle.textContent = "⠿";
    this.handle.hidden = true;
    root.after(this.handle);
    this.host.addEventListener("pointerover", this.hover);
    this.host.addEventListener("pointerleave", this.hide);
    root.addEventListener("input", this.hide);
  }

  private hover = (event: PointerEvent) => {
    if (event.target === this.handle || event.buttons) return;
    const block =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".continuous-editor > *")
        : null;
    if (
      !block ||
      block.parentElement !== this.root ||
      !block.matches("p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,.tableWrapper")
    ) {
      this.hide();
      return;
    }
    const bounds = block.getBoundingClientRect();
    const host = this.host.getBoundingClientRect();
    const scale = documentScale(this.root);
    this.block = block;
    this.handle.style.left = (bounds.left - host.left) / scale + "px";
    this.handle.style.top = (bounds.top - host.top) / scale + "px";
    this.handle.hidden = false;
  };

  hide = () => {
    this.handle.hidden = true;
    this.block = null;
  };

  destroy() {
    this.host.removeEventListener("pointerover", this.hover);
    this.host.removeEventListener("pointerleave", this.hide);
    this.root.removeEventListener("input", this.hide);
    this.handle.remove();
  }
}
