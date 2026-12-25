import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import { Undo2, Redo2 } from "lucide-react";
import { clampZoom } from "../core/preferences";

export default function StatusBar({
  path,
  canUndo,
  canRedo,
  undo,
  preferences,
  setPreferences,
  onPath,
}: {
  path: string | null;
  canUndo: boolean;
  canRedo: boolean;
  undo: Session["undo"];
  preferences: Session["preferences"];
  setPreferences: Session["setPreferences"];
  onPath: () => void;
}) {
  return (
    <footer className="statusbar">
      <button
        className="status-path"
        title={path ?? "Папка не выбрана"}
        onClick={onPath}
      >
        <span className="status-dot" />
        {path ?? "Выбрать папку проекта"}
      </button>
      <div>
        <button
          disabled={!canUndo}
          aria-label="Отменить изменение проекта"
          onClick={() => undo()}
        >
          <Undo2 size={14} />
        </button>
        <button
          disabled={!canRedo}
          aria-label="Повторить изменение проекта"
          onClick={() => undo(true)}
        >
          <Redo2 size={14} />
        </button>
        <label className="zoom-control">
          <input
            aria-label="Масштаб документа"
            type="range"
            min="25"
            max="250"
            step="1"
            value={preferences.zoom}
            onChange={(e) =>
              setPreferences((p) => ({ ...p, zoom: +e.target.value }))
            }
          />
          <input
            aria-label="Процент масштаба"
            type="number"
            min="25"
            max="250"
            value={preferences.zoom}
            onChange={(e) => {
              if (e.target.value)
                setPreferences((p) => ({
                  ...p,
                  zoom: clampZoom(+e.target.value),
                }));
            }}
          />
          <span>%</span>
        </label>
      </div>
    </footer>
  );
}
