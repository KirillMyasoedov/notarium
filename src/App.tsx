import { useCallback, useMemo, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Plus,
  FileText,
  X,
  Check,
  FolderOpen,
  FolderPlus,
} from "lucide-react";
import { useProjectSession } from "./hooks/useProjectSession";
import { useWorkspaceKeys } from "./hooks/useWorkspaceKeys";
import { ProjectIndex } from "./core/projectTree";
import { ProjectCommands } from "./core/projectCommands";
import * as files from "./core/storage";
import { WorkspaceEdit } from "./core/workspaceEdit";
import { moveNode } from "./core/model";
import { useDocumentZoom } from "./hooks/useDocumentZoom";
import type { EditorHandle } from "./components/DocumentEditor";
import Sidebar from "./components/Sidebar";
import DocumentHeader from "./components/DocumentHeader";
import WorkspaceDialog, { type Dialog } from "./components/WorkspaceDialog";
import NotePage from "./components/NotePage";
import SettingsPage from "./components/SettingsPage";
import StatusBar from "./components/StatusBar";
export default function App() {
  const [error, setError] = useState("");
  const session = useProjectSession(setError);
  const commands = new ProjectCommands(session, files);
  const {
    workspace,
    path,
    loaded,
    preferences,
    setPreferences,
    status,
    saveError,
    setSaveError,
    current,
    root,
    prefs,
    canUndo,
    canRedo,
    commit,
    undo,
    editNote,
    publishView,
    openNote,
    saveNow,
  } = session;
  const [toolbarTarget, setToolbarTarget] = useState<HTMLDivElement | null>(
      null,
    ),
    [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(""),
    [sidebar, setSidebar] = useState(true),
    [focus, setFocus] = useState(false),
    [projectMenu, setProjectMenu] = useState(false),
    [documentMenu, setDocumentMenu] = useState(false),
    [settings, setSettings] = useState(false),
    [dialog, setDialog] = useState<Dialog | null>(null),
    [toast, setToast] = useState("");
  const editor = useRef<EditorHandle>(null),
    search = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    main = useRef<HTMLElement>(null);
  const notify = (s: string) => setToast(s);
  const addNode = useCallback(
    (kind: "note" | "folder", parentId: string | null) => {
      if (!root.current) return;
      commit((w) => new WorkspaceEdit(w).add(kind, parentId));
      if (kind === "note") setTimeout(() => editor.current?.focus(), 50);
    },
    [commit],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useDocumentZoom(main, scroll, prefs, setPreferences, loaded && !settings);
  useWorkspaceKeys({
    preferences,
    settings,
    dialog,
    setDialog,
    setProjectMenu,
    setDocumentMenu,
    undo,
    addNode,
    editor,
    search,
    setSidebar,
    root,
  });
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const reveal = () => void run(files.revealProject);
  const openExisting = () =>
    void run(async () => {
      await commands.open();
      setProjectMenu(false);
    });
  const createNew = () => {
    setProjectMenu(false);
    setDialog({ kind: "createProject" });
  };
  const createSubmit = (name: string) =>
    void run(async () => {
      if (await commands.create(name, path ? undefined : current.current))
        setDialog(null);
    });
  const moveRoot = () =>
    void run(async () => {
      const result = await commands.move();
      if (result) {
        notify("Проект перемещён");
        if (result.warning) setError(result.warning);
      }
      setProjectMenu(false);
    });
  const onExport = () =>
    void run(async () => {
      await commands.exportNotes(current.current);
      setDocumentMenu(false);
    });
  const onImport = () =>
    void run(async () => {
      if (await commands.importNotes())
        notify("Импортировано. Изменение можно отменить.");
      setDocumentMenu(false);
    });
  const move = (id: string, parentId: string | null) => {
    try {
      commit((w) => moveNode(w, id, parentId));
    } catch (e) {
      setError(String(e));
    }
  };
  const nodeAction = (action: "rename" | "move" | "delete", id: string) => {
    setDialog({ kind: action, id });
  };
  const tree = useMemo(
    () => new ProjectIndex(workspace),
    [workspace.notes, workspace.folders],
  );
  const active = tree.get(workspace.activeId);
  const note = active?.kind === "note" ? active : undefined;
  if (!loaded)
    return (
      <div className="loading">
        <BookOpen size={40} />
        <p>Открываем Notarium…</p>
      </div>
    );

  if (settings)
    return (
      <SettingsPage
        {...{ preferences, setPreferences, path, error, setError }}
        onClose={() => setSettings(false)}
        onReveal={reveal}
      />
    );
  return (
    <div className={"app " + (focus ? "focus-mode" : "")}>
      {sidebar && !focus && (
        <Sidebar
          {...{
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
          }}
          onReveal={reveal}
          onHide={() => setSidebar(false)}
          onSettings={() => setSettings(true)}
        />
      )}
      <main className="main" ref={main}>
        <DocumentHeader
          {...{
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
            onImport,
            onExport,
          }}
          onSettings={() => setSettings(true)}
        />
        {path && note && (
          <div className="document-tools-host" ref={setToolbarTarget} />
        )}
        {(error || saveError) && (
          <div className="error-banner">
            <span>{error || saveError}</span>
            {saveError && (
              <button onClick={() => void run(saveNow)}>
                Повторить сохранение
              </button>
            )}
            <button
              aria-label="Закрыть сообщение"
              onClick={() => {
                setError("");
                setSaveError("");
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}
        {!path ? (
          <div className="empty-workspace">
            <BookOpen size={46} />
            <h1>Ваши записи — в вашей папке</h1>
            <p>Создайте корневую папку проекта или откройте существующую.</p>
            {workspace.notes.length > 0 && (
              <p className="legacy-message">
                Найдены прежние записи: {workspace.notes.length}. При создании
                проекта они будут перенесены в выбранную папку. Исходная копия
                сохранится.
              </p>
            )}
            <div className="welcome-actions">
              <button className="primary" disabled={busy} onClick={createNew}>
                <FolderPlus size={17} />
                {workspace.notes.length
                  ? "Сохранить записи в папку"
                  : "Создать проект"}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={openExisting}
              >
                <FolderOpen size={17} />
                Открыть проект
              </button>
            </div>
          </div>
        ) : note ? (
          <NotePage
            note={note}
            {...{
              workspace,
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
            }}
            onLink={() => setDialog({ kind: "link" })}
          />
        ) : (
          <div className="empty-workspace">
            <FileText size={44} />
            <h1>Проект открыт</h1>
            <p>Откройте запись в библиотеке или добавьте новую через «+».</p>
            <button className="secondary" onClick={() => addNode("note", null)}>
              <Plus size={17} />
              Создать запись
            </button>
          </div>
        )}
        <StatusBar
          {...{ path, canUndo, canRedo, undo, preferences, setPreferences }}
          onPath={path ? reveal : createNew}
        />
      </main>
      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
      {dialog && (
        <WorkspaceDialog
          key={dialog.kind}
          dialog={dialog}
          {...{
            tree,
            workspace,
            path,
            busy,
            commit,
            move,
            editor,
            openNote,
            error,
            setError,
          }}
          onClose={() => setDialog(null)}
          onCreate={createSubmit}
        />
      )}
    </div>
  );
}
