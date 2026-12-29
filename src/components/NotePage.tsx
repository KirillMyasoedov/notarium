import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import type { ProjectIndex } from "../core/projectTree";
import { useMemo } from "react";
import { FileText, Link2 } from "lucide-react";
import {
  documentText,
  titleTaken,
  uniqueTitle,
  type Note,
} from "../core/model";
import { linksTo } from "../core/documentLinks";
import { EditorErrorContext } from "./EditorFeedback";
import ScaledDocument from "./ScaledDocument";
import DocumentEditor, { type EditorHandle } from "./DocumentEditor";

export default function NotePage({
  workspace,
  note,
  tree,
  scroll,
  editor,
  setError,
  openNote,
  editNote,
  publishView,
  current,
  preferences,
  setPreferences,
  toolbarTarget,
  onLink,
}: {
  workspace: Session["workspace"];
  note: Note;
  tree: ProjectIndex;
  scroll: React.Ref<HTMLDivElement>;
  editor: React.Ref<EditorHandle>;
  setError: (s: string) => void;
  openNote: Session["openNote"];
  editNote: Session["editNote"];
  publishView: Session["publishView"];
  current: Session["current"];
  preferences: Session["preferences"];
  setPreferences: Session["setPreferences"];
  toolbarTarget: HTMLDivElement | null;
  onLink: () => void;
}) {
  const backlinks = useMemo(
    () =>
      note
        ? workspace.notes.filter(
            (n) => n.id !== note.id && linksTo(n.content, note.id),
          )
        : [],
    [workspace.notes, note?.id],
  );
  const words = useMemo(
    () =>
      note
        ? documentText(note.content).trim().split(/\s+/).filter(Boolean).length
        : 0,
    [note?.content],
  );
  return (
    <div ref={scroll} className="editor-scroll" onBlur={publishView}>
      <ScaledDocument scale={preferences.zoom / 100}>
        <div className="note-eyebrow">
          <span className="document-symbol">
            <FileText size={22} />
          </span>
        </div>
        <input
          className="note-title"
          aria-label="Название документа"
          placeholder="Без названия"
          value={note.title}
          onChange={(e) => {
            const title = e.target.value;
            const duplicate =
              title.trim() && titleTaken(tree, note.id, note.parentId, title);
            if (!duplicate) editNote((n) => ({ ...n, title }), true);
          }}
          onBlur={() => {
            if (!note.title.trim())
              editNote((n) => ({
                ...n,
                title: uniqueTitle(
                  {
                    ...workspace,
                    notes: workspace.notes.filter((x) => x.id !== n.id),
                  },
                  n.parentId,
                ),
              }));
          }}
        />
        <div className="note-meta">
          <span>
            {new Date(note.updated).toLocaleDateString("ru-RU", {
              day: "numeric",
              month: "long",
            })}
          </span>
          <i />
          <span>{words} слов</span>
          <input
            aria-label="Теги через запятую"
            placeholder="+ теги"
            key={note.id}
            defaultValue={note.tags.join(", ")}
            onBlur={(e) =>
              editNote((n) => ({
                ...n,
                tags: e.target.value
                  .split(",")
                  .map((s) => s.trim().replace(/^#/, ""))
                  .filter(Boolean),
              }))
            }
          />
        </div>
        <EditorErrorContext.Provider value={setError}>
          <DocumentEditor
            key={note.id}
            ref={editor}
            content={note.content}
            isCurrentContent={() => {
              const latest = current.current;
              return (
                latest.activeId === note.id &&
                latest.notes.find((n) => n.id === note.id)?.content ===
                  note.content
              );
            }}
            toolbarTarget={toolbarTarget}
            lastColor={preferences.lastTextColor}
            mathCompletion={preferences.mathCompletion}
            onColorChange={(lastTextColor) =>
              setPreferences((p) => ({ ...p, lastTextColor }))
            }
            onChange={(content) =>
              editNote((n) => ({ ...n, content }), true, true)
            }
            onLink={openNote}
          />
        </EditorErrorContext.Provider>
        <div className="backlinks">
          <button onMouseDown={(e) => e.preventDefault()} onClick={onLink}>
            <Link2 size={14} />
            Связать с записью
          </button>
          {backlinks.length > 0 && (
            <div>
              Обратные ссылки:{" "}
              {backlinks.map((n) => (
                <button key={n.id} onClick={() => openNote(n.id)}>
                  {n.title}
                </button>
              ))}
            </div>
          )}
        </div>
      </ScaledDocument>
    </div>
  );
}
