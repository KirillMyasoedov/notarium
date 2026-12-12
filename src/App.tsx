import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Search,
  Plus,
  FileText,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  MoreHorizontal,
  Download,
  Upload,
  Check,
  Maximize2,
  Link2,
  Keyboard,
  FolderOpen,
  FolderPlus,
  Move,
  MapPin,
  Undo2,
  Redo2,
  ArrowLeft,
} from "lucide-react";
import {
  documentText,
  emptyWorkspace,
  newNote,
  uid,
  validateWorkspace,
  treeNodes,
  moveNode,
  removeNode,
  descendants,
  uniqueTitle,
  type Workspace,
  type Note,
} from "./core/model";
import {
  loadAppState,
  persistWorkspace,
  openProject,
  createProject,
  moveProject,
  revealProject,
  exportWorkspace,
  openWorkspaceFile,
  savePreferences,
} from "./core/storage";
import {
  normalizePreferences,
  clampZoom,
  keyChord,
  actionLabels,
  defaultShortcuts,
  type Preferences,
  type Action,
} from "./core/preferences";
import ScaledDocument from "./components/ScaledDocument";
import DocumentEditor, { type EditorHandle } from "./components/DocumentEditor";
import ProjectTree from "./components/ProjectTree";

type Dialog =
  | { kind: "createProject" }
  | { kind: "rename" | "move" | "delete"; id: string }
  | { kind: "commands" | "link" }
  | null;
export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace()),
    [path, setPath] = useState<string | null>(null),
    [loaded, setLoaded] = useState(false),
    [preferences, setPreferences] = useState<Preferences>(
      normalizePreferences(null),
    ),
    [status, setStatus] = useState(""),
    [toolbarTarget, setToolbarTarget] = useState<HTMLDivElement | null>(null),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState(""),
    [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(""),
    [sidebar, setSidebar] = useState(true),
    [focus, setFocus] = useState(false),
    [projectMenu, setProjectMenu] = useState(false),
    [documentMenu, setDocumentMenu] = useState(false),
    [settings, setSettings] = useState(false),
    [capture, setCapture] = useState<Action | null>(null),
    [dialog, setDialog] = useState<Dialog>(null),
    [field, setField] = useState(""),
    [destination, setDestination] = useState(""),
    [commandQuery, setCommandQuery] = useState(""),
    [toast, setToast] = useState("");
  const [, refreshHistory] = useState(0),
    current = useRef(workspace),
    root = useRef(path),
    prefs = useRef(preferences),
    editor = useRef<EditorHandle>(null),
    search = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    main = useRef<HTMLElement>(null),
    projectMenuRef = useRef<HTMLDivElement>(null),
    history = useRef<{ past: Workspace[]; future: Workspace[]; time: number }>({
      past: [],
      future: [],
      time: 0,
    }),
    generation = useRef(0);
  const notify = (s: string) => setToast(s);
  const setSession = (w: Workspace, p: string | null) => {
    current.current = w;
    root.current = p;
    setWorkspace(w);
    setPath(p);
    history.current = { past: [], future: [], time: 0 };
    setError("");
    setSaveError("");
  };
  const commit = useCallback(
    (fn: (w: Workspace) => Workspace, remember = true, group = false) => {
      const old = current.current,
        next = fn(old);
      if (next === old) return;
      if (remember) {
        const now = Date.now();
        if (!group || now - history.current.time > 650)
          history.current.past.push(old);
        history.current.past = history.current.past.slice(-100);
        history.current.future = [];
        history.current.time = group ? now : 0;
        refreshHistory((t) => t + 1);
      }
      current.current = next;
      setWorkspace(next);
    },
    [],
  );
  const editNote = useCallback(
    (fn: (n: Note) => Note, group = false) =>
      commit(
        (w) => ({
          ...w,
          notes: w.notes.map((n) =>
            n.id === w.activeId
              ? { ...fn(n), updated: new Date().toISOString() }
              : n,
          ),
        }),
        true,
        group,
      ),
    [commit],
  );
  const openNote = useCallback(
    (id: string) =>
      commit(
        (w) =>
          w.notes.some((n) => n.id === id)
            ? {
                ...w,
                activeId: id,
                tabs: w.tabs.includes(id) ? w.tabs : [...w.tabs, id],
              }
            : w,
        false,
      ),
    [commit],
  );
  const addNode = useCallback(
    (kind: "note" | "folder", parentId: string | null) => {
      if (!root.current) return;
      const title = uniqueTitle(current.current, parentId);
      if (kind === "note") {
        const n = { ...newNote(parentId), title };
        commit((w) => ({
          ...w,
          notes: [...w.notes, n],
          activeId: n.id,
          tabs: [...w.tabs, n.id],
        }));
        setTimeout(() => editor.current?.focus(), 50);
      } else
        commit((w) => ({
          ...w,
          folders: [...w.folders, { id: uid(), title, parentId }],
        }));
    },
    [commit],
  );
  const saveNow = useCallback(async () => {
    if (root.current) await persistWorkspace(current.current, root.current);
  }, []);
  useEffect(() => {
    let mounted = true;
    loadAppState()
      .then((s) => {
        if (!mounted) return;
        setSession(s.workspace ?? emptyWorkspace(), s.path);
        const p = normalizePreferences(s.preferences ?? null);
        prefs.current = p;
        setPreferences(p);
        if (s.error) setError(s.error);
        setLoaded(true);
      })
      .catch((e) => {
        if (mounted) {
          setError(String(e));
          setLoaded(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!loaded || !path) return;
    const gen = ++generation.current;
    setStatus("Сохранение…");
    const t = setTimeout(() => {
      persistWorkspace(workspace, path)
        .then(() => {
          if (gen === generation.current) {
            setStatus("Сохранено");
            setSaveError("");
          }
        })
        .catch((e) => {
          if (gen === generation.current) {
            setStatus("Не сохранено");
            setSaveError(String(e));
          }
        });
    }, 200);
    return () => clearTimeout(t);
  }, [workspace, path, loaded]);
  useEffect(() => {
    prefs.current = preferences;
    if (!loaded) return;
    const t = setTimeout(() => {
      savePreferences(preferences).catch((e) => setError(String(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [preferences, loaded]);
  useEffect(() => {
    let disposed = false,
      unlisten: (() => void) | undefined;
    let closing = false;
    import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        return win.onCloseRequested(async (e) => {
          e.preventDefault();
          if (closing) return;
          closing = true;
          try {
            await saveNow();
            await savePreferences(prefs.current);
            await win.destroy();
          } catch (e) {
            closing = false;
            setError(
              "Закрытие отменено: не удалось сохранить изменения. " + String(e),
            );
          }
        });
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [saveNow]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const before = prefs.current.zoom,
        next = clampZoom(before * Math.exp(-e.deltaY * 0.0015));
      if (before === next) return;
      const sc = scroll.current,
        rect = sc?.getBoundingClientRect(),
        anchorY = rect ? e.clientY - rect.top : 0,
        top = sc?.scrollTop ?? 0;
      setPreferences((p) => ({ ...p, zoom: next }));
      requestAnimationFrame(() => {
        if (sc) sc.scrollTop = ((top + anchorY) * next) / before - anchorY;
      });
    };
    const el = main.current;
    el?.addEventListener("wheel", wheel, { passive: false });
    return () => el?.removeEventListener("wheel", wheel);
  }, [loaded, settings]);
  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (!projectMenuRef.current?.contains(e.target as Node))
        setProjectMenu(false);
    };
    window.addEventListener("pointerdown", click);
    return () => window.removeEventListener("pointerdown", click);
  }, []);
  const undo = useCallback((redo = false) => {
    const h = history.current,
      from = redo ? h.future : h.past,
      to = redo ? h.past : h.future,
      w = from.pop();
    if (w) {
      to.push(current.current);
      current.current = w;
      setWorkspace(w);
      h.time = 0;
      refreshHistory((t) => t + 1);
    }
  }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (capture) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") {
          setCapture(null);
          return;
        }
        const chord = keyChord(e);
        if (!chord || (!e.ctrlKey && !e.altKey && !e.metaKey)) return;
        const conflict = Object.entries(preferences.shortcuts).find(
          ([a, s]) => a !== capture && s === chord,
        );
        if (conflict) {
          setError(
            "Сочетание уже назначено: " + actionLabels[conflict[0] as Action],
          );
          return;
        }
        setPreferences((p) => ({
          ...p,
          shortcuts: { ...p.shortcuts, [capture]: chord },
        }));
        setCapture(null);
        return;
      }
      if (e.key === "Escape") {
        setDialog(null);
        setProjectMenu(false);
        setDocumentMenu(false);
        return;
      }
      if (settings || (dialog && dialog.kind !== "commands")) return;
      const target = e.target instanceof Element ? e.target : null;
      const key = e.key.toLowerCase();
      // On Russian layouts the physical Z/Y keys report Cyrillic letters.
      const undoKey = key === "z" || (key === "я" && e.code === "KeyZ");
      const redoKey = key === "y" || (key === "н" && e.code === "KeyY");
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        (undoKey || redoKey) &&
        !dialog &&
        !target?.closest("input, textarea, select, math-field")
      ) {
        // ProseMirror handles its own keyboard events while typing. The canvas
        // and its toolbar are outside that editable surface.
        if (
          target
            ?.closest("[contenteditable]")
            ?.getAttribute("contenteditable") === "true" &&
          (key === "z" || key === "y")
        )
          return;
        e.preventDefault();
        const redo = redoKey || e.shiftKey;
        if (target?.closest(".document, .editor-tools") && editor.current)
          redo ? editor.current.redo() : editor.current.undo();
        else undo(redo);
        return;
      }
      const chord = keyChord(e),
        action = (
          Object.entries(preferences.shortcuts) as [Action, string][]
        ).find(([, s]) => s === chord)?.[0];
      if (!action) return;
      e.preventDefault();
      switch (action) {
        case "newNote":
          addNode("note", null);
          break;
        case "commands":
          setCommandQuery("");
          setDialog((d) =>
            d?.kind === "commands" ? null : { kind: "commands" },
          );
          break;
        case "search":
          setSidebar(true);
          requestAnimationFrame(() => search.current?.focus());
          break;
        default:
          if (root.current) editor.current?.insertObject(action);
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [capture, preferences, settings, dialog, addNode, undo]);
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
  const openExisting = () =>
    void run(async () => {
      await saveNow();
      const s = await openProject();
      if (s?.workspace) setSession(s.workspace, s.path);
      setProjectMenu(false);
    });
  const createNew = () => {
    setField(path ? "Новый проект" : workspace.name || "Мои конспекты");
    setProjectMenu(false);
    setDialog({ kind: "createProject" });
  };
  const createSubmit = () =>
    void run(async () => {
      await saveNow();
      const w = path
        ? emptyWorkspace(field)
        : { ...current.current, name: field };
      const s = await createProject(field.trim(), w);
      if (s?.workspace) {
        setSession(s.workspace, s.path);
        setDialog(null);
      }
    });
  const moveRoot = () =>
    void run(async () => {
      await saveNow();
      const p = await moveProject();
      if (p) {
        root.current = p.path;
        setPath(p.path);
        notify("Проект перемещён");
        if (p.warning) setError(p.warning);
      }
      setProjectMenu(false);
    });
  const move = (id: string, parentId: string | null) => {
    try {
      commit((w) => moveNode(w, id, parentId));
    } catch (e) {
      setError(String(e));
    }
  };
  const nodeAction = (action: "rename" | "move" | "delete", id: string) => {
    const n = treeNodes(current.current).find((n) => n.id === id);
    if (!n) return;
    setField(n.title);
    setDestination(n.parentId ?? "");
    setDialog({ kind: action, id });
  };
  const renameSubmit = () => {
    if (!dialog || dialog.kind !== "rename") return;
    const id = dialog.id,
      n = treeNodes(workspace).find((n) => n.id === id)!;
    const title = field.trim();
    if (!title) {
      setError("Введите имя");
      return;
    }
    if (
      /[<>:"/\\|?*\x00-\x1f]/.test(title) ||
      title === "." ||
      title === ".." ||
      title.toLowerCase() === ".notarium"
    ) {
      setError("Имя содержит недопустимые символы");
      return;
    }
    if (
      treeNodes(workspace).some(
        (x) =>
          x.id !== id &&
          x.parentId === n.parentId &&
          x.title.toLocaleLowerCase() === title.toLocaleLowerCase(),
      )
    ) {
      setError("В этой папке уже есть объект с таким именем");
      return;
    }
    commit((w) => ({
      ...w,
      folders: w.folders.map((n) => (n.id === id ? { ...n, title } : n)),
      notes: w.notes.map((n) => (n.id === id ? { ...n, title } : n)),
    }));
    setDialog(null);
  };
  const note = workspace.notes.find((n) => n.id === workspace.activeId),
    nodes = treeNodes(workspace),
    modalNode =
      dialog && "id" in dialog
        ? nodes.find((n) => n.id === dialog.id)
        : undefined;
  const breadcrumb = (id: string | null): string => {
    const names: string[] = [];
    let n = nodes.find((n) => n.id === id);
    while (n) {
      names.unshift(n.title);
      n = nodes.find((x) => x.id === n!.parentId);
    }
    return names.join(" / ");
  };
  const backlinks = note
    ? workspace.notes.filter(
        (n) =>
          n.id !== note.id &&
          JSON.stringify(n.content).includes("notarium:" + note.id),
      )
    : [];
  if (!loaded)
    return (
      <div className="loading">
        <BookOpen size={40} />
        <p>Открываем Notarium…</p>
      </div>
    );
  if (settings)
    return (
      <div className="settings-page">
        <header>
          <button
            onClick={() => {
              setSettings(false);
              setCapture(null);
              setError("");
            }}
          >
            <ArrowLeft size={17} />К документу
          </button>
          <h1>Настройки</h1>
        </header>
        <main>
          <h2>Ввод формул</h2>
          <label className="completion-setting">
            <input
              type="checkbox"
              checked={preferences.mathCompletion}
              onChange={(e) =>
                setPreferences((p) => ({
                  ...p,
                  mathCompletion: e.target.checked,
                }))
              }
            />
            Дополнение названий в формулах
          </label>
          <p>
            Подсказка появляется полупрозрачным текстом после ввода хотя бы
            половины названия (от двух букв). Tab принимает дополнение, Escape
            скрывает его.
          </p>
          <h2>Горячие клавиши</h2>
          <p>
            Нажмите на сочетание и введите новое. Используйте Ctrl (⌘ на macOS)
            или Alt. Escape отменяет назначение.
          </p>
          {(Object.keys(actionLabels) as Action[]).map((a) => (
            <div className="shortcut-setting" key={a}>
              <span>{actionLabels[a]}</span>
              <button
                className={capture === a ? "recording" : ""}
                onClick={() => setCapture(a)}
              >
                {capture === a
                  ? "Нажмите сочетание…"
                  : preferences.shortcuts[a]}
              </button>
            </div>
          ))}
          <button
            className="secondary"
            onClick={() => {
              setPreferences((p) => ({
                ...p,
                shortcuts: { ...defaultShortcuts },
              }));
              setCapture(null);
            }}
          >
            Восстановить сочетания
          </button>
          <h2>Масштаб документа</h2>
          <label className="settings-zoom">
            <input
              type="range"
              min="25"
              max="250"
              step="1"
              aria-label="Масштаб в настройках"
              value={preferences.zoom}
              onChange={(e) =>
                setPreferences((p) => ({ ...p, zoom: +e.target.value }))
              }
            />
            {preferences.zoom}%
          </label>
          <p>Масштаб можно менять ползунком или Ctrl + колёсико мыши.</p>
          <h2>Папка проекта</h2>
          <p className="settings-project-path">
            {path ?? "Папка ещё не выбрана"}
          </p>
          {path && (
            <button
              className="secondary"
              onClick={() => void run(revealProject)}
            >
              <FolderOpen size={16} />
              Показать в файловом менеджере
            </button>
          )}
          <h2>Сохранение и перенос</h2>
          <p>
            Записи хранятся отдельными файлами .notarium.json. Структура папок
            повторяет библиотеку. Служебные данные и резервная копия находятся в
            .notarium. Чтобы перенести проект на другой компьютер, скопируйте
            всю корневую папку и откройте её в Notarium.
          </p>
          {error && <p className="error">{error}</p>}
        </main>
      </div>
    );
  return (
    <div className={"app " + (focus ? "focus-mode" : "")}>
      {sidebar && !focus && (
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
              onClick={() => setSidebar(false)}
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
              <span className="workspace-avatar">
                {workspace.name[0] ?? "N"}
              </span>
              <span>
                {workspace.name}
                <small>
                  {path ? "Локальный проект" : "Выбрать папку проекта"}
                </small>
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
                    <button onClick={() => void run(revealProject)}>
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
              workspace={workspace}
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
            <button onClick={() => setSettings(true)}>
              <Settings2 size={16} />
              Настройки
            </button>
            <div className="sidebar-version">
              NOTARIUM <span>0.2.11</span>
            </div>
          </div>
        </aside>
      )}
      <main className="main" ref={main}>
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
                const n = workspace.notes.find((n) => n.id === id);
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
                        commit((w) => {
                          const tabs = w.tabs.filter((t) => t !== id);
                          return {
                            ...w,
                            tabs,
                            activeId:
                              w.activeId === id
                                ? (tabs.at(-1) ?? "")
                                : w.activeId,
                          };
                        }, false)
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
                / {breadcrumb(note.id)}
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
                  <button
                    onClick={() =>
                      void run(async () => {
                        await exportWorkspace(current.current);
                        setDocumentMenu(false);
                      })
                    }
                  >
                    <Download size={15} />
                    Экспорт проекта в JSON
                  </button>
                  <button
                    disabled={!path}
                    onClick={() =>
                      void run(async () => {
                        const w = await openWorkspaceFile();
                        if (w) {
                          commit(() => ({ ...w, name: current.current.name }));
                          notify("Импортировано. Изменение можно отменить.");
                        }
                        setDocumentMenu(false);
                      })
                    }
                  >
                    <Upload size={15} />
                    Импорт записей из JSON
                  </button>
                  <button
                    onClick={() => {
                      setSettings(true);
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
        {path && note && (
          <div className="document-tools-host" ref={setToolbarTarget} />
        )}
        {(error || saveError) && (
          <div className="error-banner">
            <span>{error || saveError}</span>
            {saveError && (
              <button
                onClick={() =>
                  void run(async () => {
                    await saveNow();
                    setSaveError("");
                    setStatus("Сохранено");
                  })
                }
              >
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
          <div ref={scroll} className="editor-scroll">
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
                  const duplicate = nodes.some(
                    (n) =>
                      n.id !== note.id &&
                      n.parentId === note.parentId &&
                      n.title.toLowerCase() === title.toLowerCase(),
                  );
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
                <span>
                  {
                    documentText(note.content)
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean).length
                  }{" "}
                  слов
                </span>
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
              <DocumentEditor
                key={note.id}
                ref={editor}
                content={note.content}
                toolbarTarget={toolbarTarget}
                lastColor={preferences.lastTextColor}
                mathCompletion={preferences.mathCompletion}
                onColorChange={(lastTextColor) =>
                  setPreferences((p) => ({ ...p, lastTextColor }))
                }
                onChange={(content) =>
                  editNote((n) => ({ ...n, content }), true)
                }
                onLink={openNote}
              />
              <div className="backlinks">
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setDialog({ kind: "link" })}
                >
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
        <footer className="statusbar">
          <button
            className="status-path"
            title={path ?? "Папка не выбрана"}
            onClick={() => {
              if (path) void run(revealProject);
              else createNew();
            }}
          >
            <span className="status-dot" />
            {path ?? "Выбрать папку проекта"}
          </button>
          <div>
            <button
              disabled={!history.current.past.length}
              aria-label="Отменить изменение проекта"
              onClick={() => undo()}
            >
              <Undo2 size={14} />
            </button>
            <button
              disabled={!history.current.future.length}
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
      </main>
      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
        </div>
      )}
      {dialog && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDialog(null);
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
              onClick={() => setDialog(null)}
            >
              <X size={18} />
            </button>
            {dialog.kind === "createProject" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createSubmit();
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
                  setDialog(null);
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
                    {nodes
                      .filter(
                        (n) => !descendants(workspace, dialog.id).has(n.id),
                      )
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {breadcrumb(n.id)}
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
                  Будет удалён этот объект и его потомки (
                  {descendants(workspace, dialog.id).size - 1}). Действие можно
                  отменить до закрытия проекта.
                </p>
                <button
                  className="primary danger-button"
                  onClick={() => {
                    commit((w) => removeNode(w, dialog.id));
                    setDialog(null);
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
                    .filter((n) => n.id !== note?.id)
                    .map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          editor.current?.insertLink(n.id, n.title);
                          setDialog(null);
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
                    (
                      [
                        { kind: "math", label: "Вставить формулу" },
                        { kind: "drawing", label: "Вставить рисунок" },
                        { kind: "plot", label: "Вставить график" },
                      ] as const
                    )
                      .filter((n) =>
                        n.label
                          .toLowerCase()
                          .includes(commandQuery.toLowerCase()),
                      )
                      .map((n) => (
                        <button
                          key={n.kind}
                          onClick={() => {
                            editor.current?.insertObject(n.kind);
                            setDialog(null);
                          }}
                        >
                          {n.label}
                        </button>
                      ))}
                  {workspace.notes
                    .filter((n) =>
                      n.title
                        .toLowerCase()
                        .includes(commandQuery.toLowerCase()),
                    )
                    .map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          openNote(n.id);
                          setDialog(null);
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
      )}
    </div>
  );
}
