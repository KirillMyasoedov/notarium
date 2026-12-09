import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FileText,
  Plus,
  MoreHorizontal,
  Move,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  treeNodes,
  descendants,
  documentText,
  type Workspace,
  type TreeNode,
} from "../core/model";
type Props = {
  workspace: Workspace;
  query: string;
  onOpen: (id: string) => void;
  onCreate: (kind: "note" | "folder", parentId: string | null) => void;
  onAction: (action: "rename" | "move" | "delete", id: string) => void;
  onMove: (id: string, parentId: string | null) => void;
};
export default function ProjectTree({
  workspace,
  query,
  onOpen,
  onCreate,
  onAction,
  onMove,
}: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set()),
    [menu, setMenu] = useState<{
      type: "create" | "actions";
      id: string | null;
      x: number;
      y: number;
    } | null>(null),
    [dragged, setDragged] = useState<string | null>(null),
    [over, setOver] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null),
    nodes = treeNodes(workspace);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (
        !menuRef.current?.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest("[data-tree-menu-trigger]")
      )
        setMenu(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  const showMenu = (
    e: React.MouseEvent,
    type: "create" | "actions",
    id: string | null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({
      type,
      id,
      x: Math.min(e.clientX, window.innerWidth - 205),
      y: Math.min(e.clientY, window.innerHeight - 180),
    });
  };
  const drop = (e: React.DragEvent, id: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    const source = e.dataTransfer.getData("application/x-notarium-node");
    if (source) onMove(source, id);
    setOver(null);
    setDragged(null);
    if (id)
      setCollapsed((old) => {
        const next = new Set(old);
        next.delete(id);
        return next;
      });
  };
  const dragOver = (e: React.DragEvent, id: string | null) => {
    if (!e.dataTransfer.types.includes("application/x-notarium-node")) return;
    if (dragged && id && descendants(workspace, dragged).has(id)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setOver(id ?? "root");
  };
  const hits = new Set(
    nodes
      .filter((n) =>
        (
          n.title +
          " " +
          ("content" in n
            ? documentText(n.content) + " " + n.tags.join(" ")
            : "")
        )
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase()),
      )
      .map((n) => n.id),
  );
  const visible = (id: string) =>
    !query ||
    hits.has(id) ||
    [...descendants(workspace, id)].some((c) => hits.has(c));
  const render = (parentId: string | null, depth = 0): React.ReactNode =>
    nodes
      .filter((n) => n.parentId === parentId && visible(n.id))
      .map((n) => {
        const hasChildren = nodes.some((c) => c.parentId === n.id),
          closed = collapsed.has(n.id) && !query;
        return (
          <div key={n.id} className="tree-branch">
            <div
              data-node-id={n.id}
              className={
                "tree-row " +
                (n.id === workspace.activeId ? "selected " : "") +
                (over === n.id ? "drop-target " : "") +
                (dragged === n.id ? "dragging" : "")
              }
              style={{ paddingLeft: 8 + depth * 16 }}
              draggable
              onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.setData("application/x-notarium-node", n.id);
                e.dataTransfer.effectAllowed = "move";
                setDragged(n.id);
                setMenu(null);
              }}
              onDragEnd={() => {
                setDragged(null);
                setOver(null);
              }}
              onDragOver={(e) => dragOver(e, n.id)}
              onDrop={(e) => drop(e, n.id)}
              onContextMenu={(e) => showMenu(e, "actions", n.id)}
            >
              <button
                className="tree-chevron"
                title={closed ? "Развернуть" : "Свернуть"}
                disabled={!hasChildren}
                onClick={() =>
                  setCollapsed((old) => {
                    const next = new Set(old);
                    if (next.has(n.id)) next.delete(n.id);
                    else next.add(n.id);
                    return next;
                  })
                }
              >
                {hasChildren ? (
                  closed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )
                ) : null}
              </button>
              <button
                className="tree-label"
                title={n.title}
                onClick={() => {
                  if (n.kind === "note") onOpen(n.id);
                  else
                    setCollapsed((old) => {
                      const next = new Set(old);
                      if (next.has(n.id)) next.delete(n.id);
                      else next.add(n.id);
                      return next;
                    });
                }}
              >
                {n.kind === "folder" ? (
                  <Folder size={15} />
                ) : (
                  <FileText size={14} />
                )}
                <span>{n.title || "Без названия"}</span>
              </button>
              <div className="tree-row-actions">
                <button
                  data-tree-menu-trigger
                  title={`Добавить в «${n.title}»`}
                  aria-label={`Добавить потомка ${n.title}`}
                  onClick={(e) => showMenu(e, "create", n.id)}
                >
                  <Plus size={14} />
                </button>
                <button
                  data-tree-menu-trigger
                  title={`Меню «${n.title}»`}
                  aria-label={`Меню ${n.title}`}
                  onClick={(e) => showMenu(e, "actions", n.id)}
                >
                  <MoreHorizontal size={15} />
                </button>
              </div>
            </div>
            {!closed && render(n.id, depth + 1)}
          </div>
        );
      });
  return (
    <>
      <div
        className={"sidebar-heading " + (over === "root" ? "drop-target" : "")}
        onDragOver={(e) => dragOver(e, null)}
        onDrop={(e) => drop(e, null)}
      >
        <span>БИБЛИОТЕКА</span>
        <button
          data-tree-menu-trigger
          aria-label="Добавить в библиотеку"
          title="Добавить"
          onClick={(e) => showMenu(e, "create", null)}
        >
          <Plus size={16} />
        </button>
      </div>
      <nav
        className="note-tree project-tree"
        onDragOver={(e) => {
          if (e.target === e.currentTarget) dragOver(e, null);
        }}
        onDrop={(e) => {
          if (e.target === e.currentTarget) drop(e, null);
        }}
      >
        {render(null)}
        {!nodes.length && <p className="empty-search">Пока нет записей</p>}
        {query && !nodes.some((n) => hits.has(n.id)) && (
          <p className="empty-search">Ничего не найдено</p>
        )}
        <div
          className={"tree-root-drop " + (over === "root" ? "drop-target" : "")}
          aria-label="Корень проекта"
          onDragOver={(e) => dragOver(e, null)}
          onDrop={(e) => drop(e, null)}
        >
          {dragged ? "Переместить в корень проекта" : ""}
        </div>
      </nav>
      {menu && (
        <div
          ref={menuRef}
          className="tree-context-menu"
          role="menu"
          style={{ left: menu.x, top: menu.y }}
        >
          {menu.type === "create" ? (
            <>
              <button
                role="menuitem"
                onClick={() => {
                  onCreate("note", menu.id);
                  if (menu.id)
                    setCollapsed((old) => {
                      const next = new Set(old);
                      next.delete(menu.id!);
                      return next;
                    });
                  setMenu(null);
                }}
              >
                <FileText size={15} />
                Новая запись
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  onCreate("folder", menu.id);
                  if (menu.id)
                    setCollapsed((old) => {
                      const next = new Set(old);
                      next.delete(menu.id!);
                      return next;
                    });
                  setMenu(null);
                }}
              >
                <Folder size={15} />
                Новая папка
              </button>
            </>
          ) : (
            <>
              <button
                role="menuitem"
                onClick={() => {
                  onAction("rename", menu.id!);
                  setMenu(null);
                }}
              >
                <Pencil size={14} />
                Переименовать
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  onAction("move", menu.id!);
                  setMenu(null);
                }}
              >
                <Move size={14} />
                Переместить
              </button>
              <button
                role="menuitem"
                className="danger"
                onClick={() => {
                  onAction("delete", menu.id!);
                  setMenu(null);
                }}
              >
                <Trash2 size={14} />
                Удалить
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
