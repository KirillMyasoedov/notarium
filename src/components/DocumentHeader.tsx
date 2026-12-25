import { WorkspaceEdit } from "../core/workspaceEdit";
import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import type { ProjectIndex } from "../core/projectTree";
type SetValue<T> = React.Dispatch<React.SetStateAction<T>>;
import {
  BookOpen,
  PanelLeftOpen,
  FileText,
  X,
  Check,
  Maximize2,
  MoreHorizontal,
  Download,
  Upload,
  Settings2,
} from "lucide-react";

export default function DocumentHeader({
  workspace,
  path,
  tree,
  note,
  openNote,
  commit,
  status,
  sidebar,
  focus,
  setFocus,
  setSidebar,
  documentMenu,
  setDocumentMenu,
  onSettings,
  onImport,
  onExport,
}: {
  workspace: Session["workspace"];
  path: string | null;
  tree: ProjectIndex;
  note: import("../core/model").Note | undefined;
  openNote: Session["openNote"];
  commit: Session["commit"];
  status: string;
  sidebar: boolean;
  focus: boolean;
  setFocus: SetValue<boolean>;
  setSidebar: SetValue<boolean>;
  documentMenu: boolean;
  setDocumentMenu: SetValue<boolean>;
  onSettings: () => void;
  onImport: () => void;
  onExport: () => void;
}) {
  return (
    <>
      {" "}
      <header className="topbar">
        {(!sidebar || focus) && (
          <button
            className="icon-button"
            aria-label="Показать панель"
            onClick={() => {
              setSidebar(true);
              setFocus(false);
            }}
          >
            <PanelLeftOpen size={18} />
          </button>
        )}
        <div className="tabs">
          {path &&
            workspace.tabs.map((id) => {
              const n = tree.get(id);
              return n ? (
                <div
                  key={id}
                  className={"tab " + (id === note?.id ? "active" : "")}
                >
                  <button onClick={() => openNote(id)}>
                    <FileText size={14} />
                    <span>{n.title}</span>
                  </button>
                  <button
                    aria-label={`Закрыть ${n.title}`}
                    onClick={() =>
                      commit((w) => new WorkspaceEdit(w).close(id), false)
                    }
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : null;
            })}
        </div>
      </header>
      <div className="document-toolbar">
        <div className="breadcrumb">
          <BookOpen size={14} />
          <span className="project-name">{workspace.name}</span>
          {path && note && (
            <span className="breadcrumb-current">
              / {tree.breadcrumb(note.id)}
            </span>
          )}
        </div>
        <div className="document-actions">
          {path && (
            <span className="saved">
              <Check size={13} />
              {status}
            </span>
          )}
          <button
            className="icon-button"
            aria-label="Режим фокуса"
            onClick={() => setFocus((v) => !v)}
          >
            <Maximize2 size={16} />
          </button>
          <div className="menu-wrapper">
            <button
              className="icon-button"
              aria-label="Действия с документом"
              title="Действия с документом"
              onClick={() => setDocumentMenu((v) => !v)}
            >
              <MoreHorizontal size={19} />
            </button>
            {documentMenu && (
              <div className="dropdown">
                {path && note && (
                  <button
                    onClick={() => {
                      window.print();
                      setDocumentMenu(false);
                    }}
                  >
                    <Download size={15} />
                    Печать / PDF
                  </button>
                )}
                <button onClick={onExport}>
                  <Download size={15} />
                  Экспорт проекта в JSON
                </button>
                <button disabled={!path} onClick={onImport}>
                  <Upload size={15} />
                  Импорт записей из JSON
                </button>
                <button
                  onClick={() => {
                    onSettings;
                    setDocumentMenu(false);
                  }}
                >
                  <Settings2 size={15} />
                  Настройки
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
