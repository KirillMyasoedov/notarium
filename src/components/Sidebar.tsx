import type { ProjectIndex } from "../core/projectTree";
type SetValue<T> = React.Dispatch<React.SetStateAction<T>>;
import { useRef, useEffect } from "react";
import {
  BookOpen,
  Search,
  Settings2,
  PanelLeftClose,
  MoreHorizontal,
  FolderPlus,
  FolderOpen,
  Move,
  MapPin,
} from "lucide-react";
import { version } from "../../package.json";
import ProjectTree from "./ProjectTree";
type TreeProps = React.ComponentProps<typeof ProjectTree>;

export default function Sidebar({
  workspace,
  tree,
  path,
  busy,
  projectMenu,
  setProjectMenu,
  query,
  setQuery,
  search,
  openNote,
  addNode,
  nodeAction,
  move,
  createNew,
  openExisting,
  moveRoot,
  onReveal,
  onSettings,
  onHide,
}: {
  workspace: Pick<import("../core/model").Workspace, "name" | "activeId">;
  tree: ProjectIndex;
  path: string | null;
  busy: boolean;
  projectMenu: boolean;
  setProjectMenu: SetValue<boolean>;
  query: string;
  setQuery: (s: string) => void;
  search: React.Ref<HTMLInputElement>;
  openNote: TreeProps["onOpen"];
  addNode: TreeProps["onCreate"];
  nodeAction: TreeProps["onAction"];
  move: TreeProps["onMove"];
  createNew: () => void;
  openExisting: () => void;
  moveRoot: () => void;
  onReveal: () => void;
  onSettings: () => void;
  onHide: () => void;
}) {
  const projectMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (!projectMenuRef.current?.contains(e.target as Node))
        setProjectMenu(false);
    };
    window.addEventListener("pointerdown", click);
    return () => window.removeEventListener("pointerdown", click);
  }, []);
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <BookOpen size={22} />
        </div>
        <span>
          notarium<span className="brand-dot">.</span>
        </span>
        <button
          className="icon-button collapse-button"
          aria-label="Скрыть панель"
          onClick={onHide}
        >
          <PanelLeftClose size={16} />
        </button>
      </div>
      <div className="project-switch-container" ref={projectMenuRef}>
        <button
          className="workspace-switch"
          aria-label="Меню проекта"
          onClick={() => setProjectMenu((v) => !v)}
        >
          <span className="workspace-avatar">{workspace.name[0] ?? "N"}</span>
          <span>
            {workspace.name}
            <small>{path ? "Локальный проект" : "Выбрать папку проекта"}</small>
          </span>
          <MoreHorizontal size={16} />
        </button>
        {projectMenu && (
          <div className="project-dropdown">
            <button onClick={createNew} disabled={busy}>
              <FolderPlus size={16} />
              Создать проект…
            </button>
            <button onClick={openExisting} disabled={busy}>
              <FolderOpen size={16} />
              Открыть проект…
            </button>
            {path && (
              <>
                <button onClick={moveRoot} disabled={busy}>
                  <Move size={16} />
                  Переместить проект…
                </button>
                <button onClick={onReveal}>
                  <MapPin size={16} />
                  Показать папку проекта
                </button>
              </>
            )}
            <div className="project-location" title={path ?? ""}>
              {path ?? "Папка на диске ещё не выбрана"}
            </div>
          </div>
        )}
      </div>
      <div className="search-box">
        <Search size={16} />
        <input
          ref={search}
          aria-label="Поиск по документам"
          placeholder="Найти в записях…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {path ? (
        <ProjectTree
          tree={tree}
          activeId={workspace.activeId}
          query={query}
          onOpen={openNote}
          onCreate={addNode}
          onAction={nodeAction}
          onMove={move}
        />
      ) : (
        <p className="sidebar-project-hint">
          Откройте или создайте проект через меню выше.
        </p>
      )}
      <div className="sidebar-bottom">
        <div className="local-badge">
          <span />
          Записи хранятся на вашем устройстве
        </div>
        <button onClick={onSettings}>
          <Settings2 size={16} />
          Настройки
        </button>
        <div className="sidebar-version">
          NOTARIUM <span>{version}</span>
        </div>
      </div>
    </aside>
  );
}
