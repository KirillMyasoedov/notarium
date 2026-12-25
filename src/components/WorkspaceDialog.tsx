import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import type { EditorHandle } from "./DocumentEditor";
import type { ProjectIndex } from "../core/projectTree";
import { useState, useMemo } from "react";
import { Search, X, FileText } from "lucide-react";
import { renameNode, removeNode } from "../core/model";
import { actionLabels } from "../core/preferences";
export type Dialog =
  | { kind: "createProject" }
  | { kind: "rename" | "move" | "delete"; id: string }
  | { kind: "commands" | "link" };

export default function WorkspaceDialog({
  dialog,
  tree,
  workspace,
  path,
  busy,
  onClose,
  onCreate,
  commit,
  move,
  editor,
  openNote,
  error,
  setError,
}: {
  dialog: Dialog;
  tree: ProjectIndex;
  workspace: Session["workspace"];
  path: string | null;
  busy: boolean;
  onClose: () => void;
  onCreate: (name: string) => void;
  commit: Session["commit"];
  move: (id: string, parent: string | null) => void;
  editor: React.RefObject<EditorHandle | null>;
  openNote: Session["openNote"];
  error: string;
  setError: (s: string) => void;
}) {
  const modalNode = dialog && "id" in dialog ? tree.get(dialog.id) : undefined;
  const subtree = useMemo(
    () => (modalNode ? tree.subtree(modalNode.id) : new Set<string>()),
    [tree, modalNode],
  );
  const [field, setField] = useState(
    modalNode?.title ??
      (path ? "Новый проект" : workspace.name || "Мои конспекты"),
  );
  const [destination, setDestination] = useState(modalNode?.parentId ?? "");
  const [commandQuery, setCommandQuery] = useState("");
  const renameSubmit = () => {
    if (!dialog || dialog.kind !== "rename") return;
    try {
      commit((w) => renameNode(w, dialog.id, field));
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={
          "modal " + (dialog.kind === "commands" ? "command-modal" : "")
        }
        role="dialog"
        aria-modal="true"
        aria-label={
          dialog.kind === "createProject"
            ? "Создать проект"
            : dialog.kind === "commands"
              ? "Команды"
              : "Действия с объектом"
        }
      >
        <button
          className="modal-close icon-button"
          aria-label="Закрыть диалог"
          onClick={() => onClose()}
        >
          <X size={18} />
        </button>
        {dialog.kind === "createProject" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreate(field);
            }}
          >
            <h2>Создать проект</h2>
            <p>
              Выберите имя, затем расположение. Notarium создаст там новую
              корневую папку.
            </p>
            <label className="field-label">
              Имя проекта
              <input
                autoFocus
                aria-label="Имя проекта"
                value={field}
                onChange={(e) => setField(e.target.value)}
              />
            </label>
            {!path && workspace.notes.length > 0 && (
              <p>Прежние записи будут перенесены в новый проект.</p>
            )}
            <button
              className="primary"
              disabled={busy || !field.trim()}
              type="submit"
            >
              Выбрать расположение…
            </button>
          </form>
        ) : dialog.kind === "rename" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              renameSubmit();
            }}
          >
            <h2>Переименовать</h2>
            <label className="field-label">
              Название
              <input
                aria-label="Новое название"
                autoFocus
                value={field}
                onChange={(e) => setField(e.target.value)}
              />
            </label>
            <button className="primary" type="submit">
              Сохранить
            </button>
          </form>
        ) : dialog.kind === "move" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              move(dialog.id, destination || null);
              onClose();
            }}
          >
            <h2>Переместить «{modalNode?.title}»</h2>
            <label className="field-label">
              Родитель
              <select
                aria-label="Родитель объекта"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              >
                <option value="">Корень проекта</option>
                {tree.nodes
                  .filter((n) => !subtree.has(n.id))
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {tree.breadcrumb(n.id)}
                    </option>
                  ))}
              </select>
            </label>
            <button className="primary" type="submit">
              Переместить
            </button>
          </form>
        ) : dialog.kind === "delete" ? (
          <>
            <h2>Удалить «{modalNode?.title}»?</h2>
            <p>
              Будет удалён этот объект и его потомки ({subtree.size - 1}).
              Действие можно отменить до закрытия проекта.
            </p>
            <button
              className="primary danger-button"
              onClick={() => {
                commit((w) => removeNode(w, dialog.id));
                onClose();
              }}
            >
              Удалить
            </button>
          </>
        ) : dialog.kind === "link" ? (
          <>
            <h2>Ссылка на запись</h2>
            <div className="link-list">
              {workspace.notes
                .filter((n) => n.id !== workspace.activeId)
                .map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      editor.current?.insertLink(n.id, n.title);
                      onClose();
                    }}
                  >
                    <FileText size={16} />
                    {n.title}
                  </button>
                ))}
              {workspace.notes.length < 2 && (
                <p>Создайте ещё одну запись, чтобы связать документы.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="command-input">
              <Search size={19} />
              <input
                autoFocus
                aria-label="Найти команду или запись"
                placeholder="Команда или запись…"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
              />
            </div>
            <div className="command-list">
              {path &&
                (["math", "drawing", "plot"] as const)
                  .map((kind) => ({ kind, label: actionLabels[kind] }))
                  .filter((n) =>
                    n.label.toLowerCase().includes(commandQuery.toLowerCase()),
                  )
                  .map((n) => (
                    <button
                      key={n.kind}
                      onClick={() => {
                        editor.current?.insertObject(n.kind);
                        onClose();
                      }}
                    >
                      {n.label}
                    </button>
                  ))}
              {workspace.notes
                .filter((n) =>
                  n.title.toLowerCase().includes(commandQuery.toLowerCase()),
                )
                .map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      openNote(n.id);
                      onClose();
                    }}
                  >
                    <FileText size={16} />
                    {n.title}
                  </button>
                ))}
            </div>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
