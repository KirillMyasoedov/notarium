import { openWorkspaceFile } from "./core/storage";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Search,
  Plus,
  Folder,
  ChevronDown,
  ChevronRight,
  FileText,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  MoreHorizontal,
  ArrowUp,
  ArrowDown,
  Trash2,
  Type,
  Sigma,
  Pencil,
  ChartSpline,
  Undo2,
  Redo2,
  Download,
  Upload,
  Check,
  Command,
  Maximize2,
  Link2,
  Keyboard,
  CircleHelp,
  FolderPlus,
  Copy,
} from "lucide-react";
import {
  blockText,
  newBlock,
  newNote,
  uid,
  validateWorkspace,
  type Block,
  type Note,
  type Workspace,
} from "./core/model";
import {
  exportWorkspace,
  loadWorkspace,
  persistWorkspace,
} from "./core/storage";
import TextBlock from "./components/TextBlock";
import MathBlock from "./components/MathBlock";
import DrawingBlock from "./components/DrawingBlock";
import PlotBlock from "./components/PlotBlock";

type Dialog = "commands" | "help" | "settings" | "link" | null;
const blockTypes = [
  {
    type: "text",
    Icon: Type,
    label: "Текст",
    key: "1",
    description: "Мысли, списки и определения",
  },
  {
    type: "math",
    Icon: Sigma,
    label: "Формула",
    key: "2",
    description: "Естественный математический ввод",
  },
  {
    type: "drawing",
    Icon: Pencil,
    label: "Рисунок",
    key: "3",
    description: "Схемы, фигуры и наброски",
  },
  {
    type: "plot",
    Icon: ChartSpline,
    label: "График",
    key: "4",
    description: "Функции в системе координат",
  },
] as const;
export default function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null),
    [fatal, setFatal] = useState(""),
    [status, setStatus] = useState("Загрузка…"),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [sidebar, setSidebar] = useState(true),
    [collapsed, setCollapsed] = useState<string[]>([]),
    [dialog, setDialog] = useState<Dialog>(null),
    [menu, setMenu] = useState(false),
    [focus, setFocus] = useState(false),
    [zoom, setZoom] = useState(100),
    [commandQuery, setCommandQuery] = useState(""),
    [toast, setToast] = useState("");
  const [historyTick, setHistoryTick] = useState(0);
  const current = useRef<Workspace | null>(null),
    history = useRef<{ past: Workspace[]; future: Workspace[]; time: number }>({
      past: [],
      future: [],
      time: 0,
    }),
    search = useRef<HTMLInputElement>(null),
    saveGeneration = useRef(0);
  const notify = useCallback((text: string) => {
    setToast(text);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    let mounted = true;
    loadWorkspace()
      .then((w) => {
        if (mounted) {
          current.current = w;
          setWorkspace(w);
        }
      })
      .catch((e) => {
        if (mounted) setFatal(String(e));
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    if (!workspace) return;
    const generation = ++saveGeneration.current;
    setStatus("Сохранение…");
    persistWorkspace(workspace)
      .then(() => {
        if (generation === saveGeneration.current) {
          setStatus("Все изменения сохранены");
          setError("");
        }
      })
      .catch((e) => {
        setStatus("Не сохранено");
        setError("Ошибка сохранения: " + String(e));
      });
  }, [workspace]);
  const commit = useCallback(
    (fn: (w: Workspace) => Workspace, remember = true, group = false) => {
      const old = current.current;
      if (!old) return;
      const next = fn(old);
      if (next === old) return;
      if (remember) {
        const now = Date.now();
        if (!group || now - history.current.time > 650)
          history.current.past.push(old);
        history.current.past = history.current.past.slice(-100);
        history.current.future = [];
        history.current.time = group ? now : 0;
        setHistoryTick((t) => t + 1);
      }
      current.current = next;
      setWorkspace(next);
    },
    [],
  );
  const undo = useCallback((redo = false) => {
    const h = history.current;
    const from = redo ? h.future : h.past,
      to = redo ? h.past : h.future;
    const w = from.pop();
    if (w && current.current) {
      to.push(current.current);
      current.current = w;
      setWorkspace(w);
      h.time = 0;
      setHistoryTick((t) => t + 1);
    }
  }, []);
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
  const addNote = useCallback(() => {
    const n = newNote();
    commit((w) => ({
      ...w,
      notes: [...w.notes, n],
      activeId: n.id,
      tabs: [...w.tabs, n.id],
    }));
    setTimeout(() => {
      const title = document.querySelector<HTMLInputElement>(".note-title");
      title?.focus();
      title?.select();
    }, 50);
  }, [commit]);
  const addBlock = useCallback(
    (type: Block["type"], after?: string) => {
      const b = newBlock(type);
      editNote((n) => {
        const blocks = [...n.blocks];
        const i = after
          ? blocks.findIndex((x) => x.id === after) + 1
          : blocks.length;
        blocks.splice(i, 0, b);
        return { ...n, blocks };
      });
      setDialog(null);
      setTimeout(() => {
        document
          .getElementById("block-" + b.id)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
    },
    [editNote],
  );
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandQuery("");
        setDialog((d) => (d === "commands" ? null : "commands"));
      }
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        addNote();
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        notify("Автосохранение включено");
      }
      if (e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSidebar(true);
        search.current?.focus();
      }
      if (e.altKey && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        addBlock(blockTypes[+e.key - 1].type);
      }
      const target = e.target as HTMLElement;
      const typing =
        target.isContentEditable ||
        ["INPUT", "TEXTAREA", "MATH-FIELD"].includes(target.tagName);
      if (e.key.toLowerCase() === "z" && (!typing || e.altKey)) {
        e.preventDefault();
        undo(e.shiftKey);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [addNote, addBlock, undo, notify]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDialog(null);
        setMenu(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  void historyTick;
  if (fatal)
    return (
      <div className="loading">
        <BookOpen size={40} />
        <h1>Не удалось открыть записи</h1>
        <p>{fatal}</p>
        <p>
          Файлы не изменены. Восстановите резервную копию перед повторным
          запуском.
        </p>
      </div>
    );
  if (!workspace)
    return (
      <div className="loading">
        <BookOpen size={40} />
        <p>Открываем Notarium…</p>
      </div>
    );
  const note = workspace.notes.find((n) => n.id === workspace.activeId);
  const filtered = workspace.notes.filter((n) =>
    (
      n.title +
      " " +
      n.tags.map((t) => "#" + t).join(" ") +
      " " +
      n.blocks.map(blockText).join(" ")
    )
      .toLocaleLowerCase()
      .includes(query.toLocaleLowerCase()),
  );
  const folders = [
    ...new Set([...workspace.folders, ...workspace.notes.map((n) => n.folder)]),
  ];
  const count =
    note?.blocks
      .filter((b) => b.type === "text")
      .map(blockText)
      .join(" ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length ?? 0;
  const backlinks = note
    ? workspace.notes.filter(
        (n) =>
          n.id !== note.id &&
          n.blocks.some(
            (b) => b.type === "text" && b.html.includes("notarium:" + note.id),
          ),
      )
    : [];
  const updateBlock = (b: Block) =>
    editNote(
      (n) => ({ ...n, blocks: n.blocks.map((x) => (x.id === b.id ? b : x)) }),
      true,
    );
  const closeTab = (id: string) =>
    commit((w) => {
      const tabs = w.tabs.filter((t) => t !== id);
      return {
        ...w,
        tabs,
        activeId:
          w.activeId === id ? (tabs[tabs.length - 1] ?? "") : w.activeId,
      };
    }, false);
  const moveBlock = (id: string, delta: number) =>
    editNote((n) => {
      const blocks = [...n.blocks],
        i = blocks.findIndex((b) => b.id === id);
      if (i + delta < 0 || i + delta >= blocks.length) return n;
      [blocks[i], blocks[i + delta]] = [blocks[i + delta], blocks[i]];
      return { ...n, blocks };
    });
  const safeExport = () =>
    exportWorkspace(workspace).catch((e) => setError(String(e)));
  const openWorkspace = async () => {
    try {
      const w = await openWorkspaceFile();
      if (w) {
        commit(() => w);
        notify(
          "Рабочее пространство открыто. Предыдущее доступно через отмену.",
        );
      }
    } catch (e) {
      setError("Не удалось импортировать: " + String(e));
    }
  };
  const deleteNote = () => {
    if (!note || !confirm(`Удалить «${note.title}»? Действие можно отменить.`))
      return;
    commit((w) => {
      const notes = w.notes.filter((n) => n.id !== note.id),
        tabs = w.tabs.filter((id) => id !== note.id);
      return { ...w, notes, tabs, activeId: tabs[0] ?? "" };
    });
    setMenu(false);
  };
  return (
    <div className={"app " + (focus ? "focus-mode" : "")}>
      {sidebar && !focus && (
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <BookOpen size={22} strokeWidth={1.8} />
            </div>
            <span>
              notarium<span className="brand-dot">.</span>
            </span>
            <button
              className="icon-button collapse-button"
              title="Скрыть панель"
              onClick={() => setSidebar(false)}
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
          <button
            className="workspace-switch"
            onClick={() => setDialog("settings")}
          >
            <span className="workspace-avatar">{workspace.name[0] ?? "N"}</span>
            <span>
              {workspace.name}
              <small>Локальное пространство</small>
            </span>
            <ChevronDown size={14} />
          </button>
          <div className="search-box">
            <Search size={16} />
            <input
              ref={search}
              aria-label="Поиск по документам"
              placeholder="Найти в записях…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <kbd>⌕</kbd>
          </div>
          <button className="new-note" onClick={addNote}>
            <Plus size={17} />
            Новая запись<kbd>Ctrl N</kbd>
          </button>
          <div className="sidebar-heading">
            <span>{query ? "РЕЗУЛЬТАТЫ ПОИСКА" : "БИБЛИОТЕКА"}</span>
            <button
              title="Создать папку"
              onClick={() => {
                const name = prompt("Название папки");
                if (name?.trim())
                  commit((w) => ({
                    ...w,
                    folders: [...new Set([...w.folders, name.trim()])],
                  }));
              }}
            >
              <FolderPlus size={15} />
            </button>
          </div>
          <nav className="note-tree">
            {folders.map((folder) => {
              const notes = filtered.filter((n) => n.folder === folder);
              if (query && !notes.length) return null;
              return (
                <div key={folder} className="folder-group">
                  {folder && (
                    <button
                      className="folder-row"
                      onClick={() =>
                        setCollapsed((a) =>
                          a.includes(folder)
                            ? a.filter((x) => x !== folder)
                            : [...a, folder],
                        )
                      }
                    >
                      {collapsed.includes(folder) ? (
                        <ChevronRight size={13} />
                      ) : (
                        <ChevronDown size={13} />
                      )}
                      <Folder size={16} />
                      <span>{folder}</span>
                      <small>{notes.length}</small>
                    </button>
                  )}
                  {(!collapsed.includes(folder) || query) &&
                    notes.map((n) => (
                      <button
                        key={n.id}
                        className={
                          "note-row " + (note?.id === n.id ? "selected" : "")
                        }
                        onClick={() => openNote(n.id)}
                      >
                        <FileText size={15} />
                        <span>{n.title || "Без названия"}</span>
                        {note?.id === n.id && <i />}
                      </button>
                    ))}
                </div>
              );
            })}
            {!filtered.length && (
              <p className="empty-search">Ничего не найдено</p>
            )}
          </nav>
          <div className="sidebar-bottom">
            <div className="local-badge">
              <span />
              Ваши записи — на вашем устройстве
            </div>
            <button onClick={() => setDialog("help")}>
              <CircleHelp size={16} />
              Краткое руководство
              <Keyboard size={14} />
            </button>
            <button onClick={() => setDialog("settings")}>
              <Settings2 size={16} />
              Настройки пространства
            </button>
            <div className="sidebar-version">
              NOTARIUM <span>0.1 · первая версия</span>
            </div>
          </div>
        </aside>
      )}
      <main className="main">
        <header className="topbar">
          {(!sidebar || focus) && (
            <button
              className="icon-button"
              title="Показать панель"
              onClick={() => {
                setSidebar(true);
                setFocus(false);
              }}
            >
              <PanelLeftOpen size={18} />
            </button>
          )}
          <div className="tabs">
            {workspace.tabs.map((id) => {
              const n = workspace.notes.find((n) => n.id === id);
              if (!n) return null;
              return (
                <div
                  key={id}
                  className={"tab " + (id === note?.id ? "active" : "")}
                >
                  <button onClick={() => openNote(id)}>
                    <FileText size={14} />
                    <span>{n.title || "Без названия"}</span>
                  </button>
                  <button title="Закрыть вкладку" onClick={() => closeTab(id)}>
                    <X size={12} />
                  </button>
                </div>
              );
            })}
            <button className="tab-plus" title="Новая запись" onClick={addNote}>
              <Plus size={17} />
            </button>
          </div>
          <button
            className="command-trigger"
            title="Палитра команд · Ctrl+K"
            onClick={() => {
              setCommandQuery("");
              setDialog("commands");
            }}
          >
            <Command size={15} />
            <kbd>Ctrl K</kbd>
          </button>
        </header>
        <div className="document-toolbar">
          <div className="breadcrumb">
            <BookOpen size={14} />
            <span>{workspace.name}</span>
            {note && (
              <>
                <ChevronRight size={12} />
                {note.folder && (
                  <>
                    <span>{note.folder}</span>
                    <ChevronRight size={12} />
                  </>
                )}
                <span className="breadcrumb-current">
                  {note.title || "Без названия"}
                </span>
              </>
            )}
          </div>
          <div className="document-actions">
            <span className="saved">
              <Check size={13} />
              {status}
            </span>
            <button
              title="Режим фокуса"
              className="icon-button"
              onClick={() => setFocus(!focus)}
            >
              <Maximize2 size={16} />
            </button>
            <div className="menu-wrapper">
              <button
                title="Действия с документом"
                className="icon-button"
                onClick={() => setMenu(!menu)}
              >
                <MoreHorizontal size={20} />
              </button>
              {menu && (
                <div className="dropdown">
                  <button
                    onClick={() => {
                      window.print();
                      setMenu(false);
                    }}
                  >
                    <Download size={15} />
                    Печать / PDF
                  </button>
                  <button
                    onClick={() => {
                      void safeExport();
                      setMenu(false);
                    }}
                  >
                    <Download size={15} />
                    Экспорт пространства
                  </button>
                  <button
                    onClick={() => {
                      void openWorkspace();
                      setMenu(false);
                    }}
                  >
                    <Upload size={15} />
                    Открыть файл пространства
                  </button>
                  {note && (
                    <>
                      <button
                        onClick={() => {
                          const n = {
                            ...structuredClone(note),
                            id: uid(),
                            title: note.title + " — копия",
                          };
                          commit((w) => ({
                            ...w,
                            notes: [...w.notes, n],
                            tabs: [...w.tabs, n.id],
                            activeId: n.id,
                          }));
                          setMenu(false);
                        }}
                      >
                        <Copy size={15} />
                        Копировать документ
                      </button>
                      <button className="danger" onClick={deleteNote}>
                        <Trash2 size={15} />
                        Удалить документ
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {error && (
          <div className="error-banner">
            {error}
            <button onClick={() => setError("")}>
              <X size={14} />
            </button>
          </div>
        )}
        {note ? (
          <>
            <div className="editor-scroll">
              <article
                className="document"
                style={{ width: 780, zoom: zoom / 100 }}
              >
                <div className="note-eyebrow">
                  <span className="document-symbol">
                    <FileText size={22} />
                  </span>
                  <span>ЛЕКЦИОННАЯ ТЕТРАДЬ</span>
                </div>
                <input
                  className="note-title"
                  aria-label="Название документа"
                  value={note.title}
                  placeholder="Без названия"
                  onChange={(e) =>
                    editNote((n) => ({ ...n, title: e.target.value }), true)
                  }
                />
                <div className="note-meta">
                  <span>
                    {new Date(note.updated).toLocaleDateString("ru-RU", {
                      day: "numeric",
                      month: "long",
                    })}
                  </span>
                  <i />
                  <span>{count} слов</span>
                  <i />
                  <input
                    aria-label="Теги через запятую"
                    placeholder="+ теги"
                    value={note.tags.join(", ")}
                    onChange={(e) =>
                      editNote(
                        (n) => ({
                          ...n,
                          tags: e.target.value
                            .split(",")
                            .map((s) => s.trim().replace(/^#/, "")),
                        }),
                        true,
                      )
                    }
                  />
                  <select
                    aria-label="Папка документа"
                    value={note.folder}
                    onChange={(e) =>
                      editNote((n) => ({ ...n, folder: e.target.value }))
                    }
                  >
                    <option value="">Без папки</option>
                    {folders.filter(Boolean).map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div className="blocks">
                  {note.blocks.map((block, i) => (
                    <section
                      className="content-block"
                      id={"block-" + block.id}
                      key={block.id}
                    >
                      <div className="block-controls">
                        <button
                          title="Вставить блок ниже"
                          onClick={() => {
                            document
                              .getElementById("insert-" + block.id)
                              ?.classList.toggle("open");
                          }}
                        >
                          <Plus size={14} />
                        </button>
                        <button
                          title="Переместить выше"
                          disabled={i === 0}
                          onClick={() => moveBlock(block.id, -1)}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          title="Переместить ниже"
                          disabled={i === note.blocks.length - 1}
                          onClick={() => moveBlock(block.id, 1)}
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          title="Удалить блок"
                          onClick={() =>
                            editNote((n) => ({
                              ...n,
                              blocks: n.blocks.filter((b) => b.id !== block.id),
                            }))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {block.type === "text" ? (
                        <TextBlock
                          html={block.html}
                          onChange={(html) => updateBlock({ ...block, html })}
                          onLink={openNote}
                        />
                      ) : block.type === "math" ? (
                        <MathBlock block={block} onChange={updateBlock} />
                      ) : block.type === "drawing" ? (
                        <DrawingBlock block={block} onChange={updateBlock} />
                      ) : (
                        <PlotBlock block={block} onChange={updateBlock} />
                      )}
                      <div className="insert-between" id={"insert-" + block.id}>
                        {blockTypes.map(({ type, label, Icon }) => (
                          <button
                            key={type}
                            onClick={() => addBlock(type, block.id)}
                          >
                            <Icon size={14} />
                            {label}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
                <div className="add-block-panel">
                  <span>Продолжить конспект</span>
                  <div>
                    {blockTypes.map(({ type, label, Icon, key }) => (
                      <button
                        key={type}
                        onClick={() => addBlock(type)}
                        title={`Ctrl+Alt+${key}`}
                      >
                        <Icon size={17} />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="backlinks">
                  <button onClick={() => setDialog("link")}>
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
              </article>
              <div className="page-bottom">Место для следующей мысли.</div>
            </div>
            <footer className="statusbar">
              <span>
                <span className="status-dot" />
                Локальное пространство
              </span>
              <div>
                <button
                  disabled={!history.current.past.length}
                  title="Отменить изменение документа · Ctrl+Alt+Z"
                  onClick={() => undo()}
                >
                  <Undo2 size={14} />
                </button>
                <button
                  disabled={!history.current.future.length}
                  title="Повторить изменение документа"
                  onClick={() => undo(true)}
                >
                  <Redo2 size={14} />
                </button>
                <span>{note.blocks.length} блоков</span>
                <button
                  onClick={() =>
                    setZoom((z) => (z === 100 ? 85 : z === 85 ? 115 : 100))
                  }
                >
                  {zoom}%
                </button>
                <button onClick={() => setDialog("help")}>
                  <Keyboard size={14} />
                </button>
              </div>
            </footer>
          </>
        ) : (
          <div className="empty-workspace">
            <BookOpen size={48} />
            <h1>Место для ваших мыслей</h1>
            <p>Откройте запись слева или создайте новую.</p>
            <button className="primary" onClick={addNote}>
              <Plus size={17} />
              Создать запись
            </button>
          </div>
        )}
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
              "modal " + (dialog === "commands" ? "command-modal" : "")
            }
            role="dialog"
            aria-modal="true"
            aria-label={
              dialog === "commands" ? "Палитра команд" : "Настройки и помощь"
            }
          >
            <button
              className="modal-close icon-button"
              title="Закрыть"
              onClick={() => setDialog(null)}
            >
              <X size={18} />
            </button>
            {dialog === "commands" ? (
              <>
                <div className="command-input">
                  <Search size={20} />
                  <input
                    autoFocus
                    placeholder="Команда или название записи…"
                    value={commandQuery}
                    onChange={(e) => setCommandQuery(e.target.value)}
                  />
                  <kbd>Esc</kbd>
                </div>
                <div className="command-list">
                  <span className="small-label">ДОБАВИТЬ В ДОКУМЕНТ</span>
                  {note &&
                    blockTypes
                      .filter((x) =>
                        (x.label + " " + x.description)
                          .toLowerCase()
                          .includes(commandQuery.toLowerCase()),
                      )
                      .map(({ type, label, description, Icon, key }) => (
                        <button key={type} onClick={() => addBlock(type)}>
                          <span className="command-icon">
                            <Icon size={20} />
                          </span>
                          <span>
                            {label}
                            <small>{description}</small>
                          </span>
                          <kbd>Ctrl Alt {key}</kbd>
                        </button>
                      ))}
                  <button
                    onClick={() => {
                      addNote();
                      setDialog(null);
                    }}
                  >
                    <span className="command-icon">
                      <Plus size={20} />
                    </span>
                    <span>Новая запись</span>
                    <kbd>Ctrl N</kbd>
                  </button>
                  <span className="small-label">ЗАПИСИ</span>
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
                        <FileText size={18} />
                        <span>{n.title}</span>
                        <small>{n.folder}</small>
                      </button>
                    ))}
                </div>
              </>
            ) : dialog === "help" ? (
              <>
                <span className="modal-emoji">✦</span>
                <h2>Записывайте в своём ритме</h2>
                <p>
                  Текст, математика и рисунки живут в одном конспекте.
                  Добавляйте блоки снизу или через палитру команд.
                </p>
                <div className="shortcut-list">
                  {[
                    ["Ctrl K", "Команды и переход к записи"],
                    ["Ctrl N", "Новая запись"],
                    ["Ctrl Alt 1…4", "Текст / формула / рисунок / график"],
                    ["Ctrl Shift F", "Поиск во всех записях"],
                    ["Ctrl B / I", "Жирный / курсив"],
                    ["Ctrl Z", "Отменить ввод в тексте"],
                    ["Ctrl Alt Z", "Отменить изменение документа"],
                    ["Ctrl Alt Shift Z", "Повторить изменение документа"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <span>{label}</span>
                      <kbd>{key}</kbd>
                    </div>
                  ))}
                </div>
                <h3>Математика без лишних команд</h3>
                <p className="syntax-examples">
                  a/b · x_i^2 · sqrt(x) · alpha · int_0^t(f(x) dx) · matrix_3,4
                </p>
                <p>
                  Двойной клик по формуле открывает визуальный редактор. Для
                  графиков разделяйте функции точкой с запятой.
                </p>
                <p className="hint">
                  На macOS вместо Ctrl используйте ⌘. Экспорт PDF доступен через
                  меню документа и системную печать.
                </p>
              </>
            ) : dialog === "settings" ? (
              <>
                <h2>Ваше пространство</h2>
                <p>
                  Записи сохраняются автоматически на этом устройстве.
                  Переносите их открытым JSON-файлом.
                </p>
                <label className="field-label">
                  Название
                  <input
                    value={workspace.name}
                    onChange={(e) =>
                      commit(
                        (w) => ({ ...w, name: e.target.value }),
                        true,
                        true,
                      )
                    }
                  />
                </label>
                <div className="settings-actions">
                  <button onClick={() => void safeExport()}>
                    <Download size={17} />
                    Экспортировать все записи
                  </button>
                  <button
                    onClick={() => {
                      void openWorkspace();
                      setDialog(null);
                    }}
                  >
                    <Upload size={17} />
                    Открыть пространство из JSON
                  </button>
                </div>
                <p className="hint">
                  Импорт заменяет открытое пространство; действие можно
                  отменить. Для надёжного переноса используйте экспорт.
                </p>
                <div className="about">
                  Notarium 0.1 <span>Сделано для мыслей, которые не ждут.</span>
                </div>
              </>
            ) : (
              <>
                <h2>Ссылка на запись</h2>
                <p>
                  Выберите документ. Ссылка продолжит работать после
                  переименования.
                </p>
                <div className="link-list">
                  {workspace.notes
                    .filter((n) => n.id !== note?.id)
                    .map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          const link = document.createElement("a");
                          link.href = "notarium:" + n.id;
                          link.textContent = n.title;
                          editNote((doc) => ({
                            ...doc,
                            blocks: [
                              ...doc.blocks,
                              {
                                id: uid(),
                                type: "text",
                                html: `<p>${link.outerHTML}</p>`,
                              },
                            ],
                          }));
                          setDialog(null);
                        }}
                      >
                        <FileText size={17} />
                        {n.title}
                      </button>
                    ))}
                  {workspace.notes.length < 2 && (
                    <p className="hint">
                      Создайте ещё одну запись, чтобы связать документы.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
