import { Download, Trash2 } from "lucide-react";
import { drawingExportBounds } from "../core/drawingGeometry";
import type { Shape, CanvasBounds } from "../core/blocks";
import { useEditorExport } from "./EditorFeedback";

export default function DrawingActions({
  svg,
  shapes,
  canvasBounds,
  canDelete,
  deleteSelection,
}: {
  svg: React.RefObject<SVGSVGElement | null>;
  shapes: Shape[];
  canvasBounds: CanvasBounds;
  canDelete: boolean;
  deleteSelection: () => void;
}) {
  const exportFile = useEditorExport();
  return (
    <div>
      <button
        disabled={!canDelete}
        title="Удалить выделенное"
        onClick={deleteSelection}
      >
        <Trash2 size={15} />
      </button>
      <button
        onClick={() => {
          const s = svg.current!.cloneNode(true) as SVGSVGElement;
          const bounds = drawingExportBounds(canvasBounds, shapes);
          s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
          s.setAttribute(
            "viewBox",
            `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`,
          );
          s.setAttribute("width", String(bounds.width));
          s.setAttribute("height", String(bounds.height));
          const grid = s.querySelector("[data-drawing-grid]");
          for (const [attribute, value] of Object.entries(bounds)) {
            grid?.setAttribute(attribute, String(value));
          }
          s.querySelectorAll(
            "[data-selection], [data-text-draft], [data-eraser-cursor]",
          ).forEach((n) => n.remove());
          void exportFile(
            "drawing.svg",
            new XMLSerializer().serializeToString(s),
          );
        }}
        title="Экспорт SVG"
      >
        <Download size={14} /> SVG
      </button>
    </div>
  );
}
