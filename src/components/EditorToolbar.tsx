import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Table,
  ImagePlus,
  Sigma,
  Pencil,
  ChartSpline,
  ChevronDown,
} from "lucide-react";
import type { SelectionBookmark } from "@tiptap/pm/state";
const colors = [
  ["Чёрный", "#000000"],
  ["Серый", "#6b7280"],
  ["Красный", "#dc2626"],
  ["Оранжевый", "#ea580c"],
  ["Жёлтый", "#ca8a04"],
  ["Зелёный", "#15803d"],
  ["Бирюзовый", "#0f766e"],
  ["Синий", "#1d4ed8"],
  ["Фиолетовый", "#7c3aed"],
  ["Белый", "#ffffff"],
] as const;
export default function EditorToolbar({
  editor,
  lastColor,
  onColorChange,
  onImage,
  onInsert,
}: {
  editor: Editor;
  lastColor: string;
  onColorChange: (color: string) => void;
  onImage: () => void;
  onInsert: (kind: "math" | "drawing" | "plot") => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      level: editor.isActive("heading")
        ? Number(editor.getAttributes("heading").level)
        : 0,
      color: editor.getAttributes("textStyle").color ?? "#000000",
    }),
  });
  const [menu, setMenu] = useState<"heading" | "color" | null>(null),
    [position, setPosition] = useState({ left: 0, top: 0 }),
    [custom, setCustom] = useState(lastColor);
  const toolbar = useRef<HTMLDivElement>(null),
    popup = useRef<HTMLDivElement>(null),
    bookmark = useRef<SelectionBookmark | null>(null),
    anchor = useRef<HTMLElement | null>(null);
  const restore = () => {
    if (bookmark.current) {
      const selection = bookmark.current.resolve(editor.state.doc);
      editor.view.dispatch(editor.state.tr.setSelection(selection));
    }
    bookmark.current = null;
  };
  const close = (focus = false) => {
    setMenu(null);
    if (focus) {
      restore();
      editor.view.focus();
    } else bookmark.current = null;
  };
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (
        !popup.current?.contains(e.target as Node) &&
        !toolbar.current?.contains(e.target as Node)
      )
        close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      } else if (
        ["ArrowDown", "ArrowUp"].includes(e.key) &&
        popup.current?.contains(document.activeElement)
      ) {
        const buttons = [
          ...popup.current.querySelectorAll<HTMLButtonElement>(
            '[role="menuitemradio"]',
          ),
        ];
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        if (buttons.length) {
          e.preventDefault();
          buttons[
            (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
              buttons.length
          ].focus();
        }
      }
    };
    const reposition = () => {
      if (!anchor.current) return;
      const rect = anchor.current.getBoundingClientRect();
      setPosition({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 275)),
        top: rect.bottom + 6,
      });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", reposition);
    };
  }, [menu, editor]);
  const open = (kind: "heading" | "color", button: HTMLElement) => {
    if (menu === kind) {
      close(true);
      return;
    }
    bookmark.current = editor.state.selection.getBookmark();
    anchor.current = button;
    const rect = button.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 275)),
      top: rect.bottom + 6,
    });
    setCustom(lastColor);
    setMenu(kind);
  };
  const applyColor = (color: string, automatic = false) => {
    restore();
    if (automatic) editor.chain().focus().unsetColor().run();
    else editor.chain().focus().setColor(color).run();
    onColorChange(color);
    setMenu(null);
  };
  const applyHeading = (level: number) => {
    restore();
    if (level === 0) editor.chain().focus().setParagraph().run();
    else
      editor
        .chain()
        .focus()
        .setHeading({ level: level as 1 | 2 | 3 | 4 | 5 | 6 })
        .run();
    setMenu(null);
  };
  const tools = [
    {
      Icon: Bold,
      title: "Жирный",
      action: () => editor.chain().focus().toggleBold().run(),
      active: state.bold,
    },
    {
      Icon: Italic,
      title: "Курсив",
      action: () => editor.chain().focus().toggleItalic().run(),
      active: state.italic,
    },
    {
      Icon: List,
      title: "Маркированный список",
      action: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      Icon: ListOrdered,
      title: "Нумерованный список",
      action: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      Icon: CheckSquare,
      title: "Список задач",
      action: () => editor.chain().focus().toggleTaskList().run(),
    },
    {
      Icon: Quote,
      title: "Цитата",
      action: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      Icon: Code,
      title: "Блок кода",
      action: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      Icon: Table,
      title: "Таблица",
      action: () =>
        editor
          .chain()
          .focus()
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run(),
    },
    { Icon: ImagePlus, title: "Изображение", action: onImage },
  ];
  return (
    <div
      ref={toolbar}
      className="editor-tools"
      role="toolbar"
      aria-label="Инструменты документа"
    >
      <button
        className="paragraph-style-trigger"
        aria-label="Стиль абзаца"
        aria-haspopup="menu"
        aria-expanded={menu === "heading"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => open("heading", e.currentTarget)}
      >
        {state.level ? `Заголовок ${state.level}` : "Обычный текст"}
        <ChevronDown size={13} />
      </button>
      <i />
      {tools.slice(0, 2).map(({ Icon, title, action, active }) => (
        <button
          key={title}
          aria-label={title}
          title={title}
          className={active ? "active" : ""}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            close();
            action();
          }}
        >
          <Icon size={16} />
        </button>
      ))}
      <span className="color-split-button">
        <button
          className="apply-text-color"
          aria-label="Применить последний цвет"
          title={`Цвет текста: ${lastColor}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            bookmark.current = null;
            applyColor(lastColor);
          }}
        >
          <span>A</span>
          <span className="last-color-bar" style={{ background: lastColor }} />
        </button>
        <button
          className="color-menu-trigger"
          aria-label="Выбрать цвет текста"
          aria-haspopup="menu"
          aria-expanded={menu === "color"}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => open("color", e.currentTarget)}
        >
          <ChevronDown size={12} />
        </button>
      </span>
      <i />
      {tools.slice(2).map(({ Icon, title, action }) => (
        <button
          key={title}
          aria-label={title}
          title={title}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            close();
            action();
          }}
        >
          <Icon size={16} />
        </button>
      ))}
      <i />
      {(
        [
          { kind: "math", Icon: Sigma, title: "Формула" },
          { kind: "drawing", Icon: Pencil, title: "Рисунок" },
          { kind: "plot", Icon: ChartSpline, title: "График" },
        ] as const
      ).map(({ kind, Icon, title }) => (
        <button
          key={kind}
          aria-label={
            kind === "math"
              ? "Вставить формулу"
              : `Вставить ${title.toLowerCase()}`
          }
          title={title}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            close();
            onInsert(kind);
          }}
        >
          <Icon size={17} />
        </button>
      ))}
      {menu &&
        createPortal(
          <div
            ref={popup}
            className={`format-menu ${menu}-format-menu`}
            role="menu"
            aria-label={menu === "heading" ? "Стили абзаца" : "Цвет текста"}
            style={{ left: position.left, top: position.top }}
          >
            {menu === "heading" ? (
              <>
                {[0, 1, 2, 3, 4, 5, 6].map((level) => (
                  <button
                    key={level}
                    role="menuitemradio"
                    aria-checked={state.level === level}
                    className={state.level === level ? "chosen-style" : ""}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyHeading(level)}
                  >
                    <span
                      style={{
                        fontSize: level
                          ? [24, 22, 20, 18, 16, 14][level - 1]
                          : 13,
                        fontWeight: level ? 600 : 400,
                      }}
                    >
                      {level ? `Заголовок ${level}` : "Обычный текст"}
                    </span>
                  </button>
                ))}
              </>
            ) : (
              <>
                <button
                  className="automatic-color"
                  role="menuitemradio"
                  aria-checked={!editor.getAttributes("textStyle").color}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyColor("#000000", true)}
                >
                  <span
                    className="palette-chip"
                    style={{ background: "#000000" }}
                  />
                  Автоматический (чёрный)
                </button>
                <div className="text-color-palette">
                  {colors.map(([name, color]) => (
                    <button
                      key={color}
                      role="menuitemradio"
                      aria-label={name}
                      title={name}
                      aria-checked={String(state.color).toLowerCase() === color}
                      style={{ background: color }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyColor(color)}
                    />
                  ))}
                </div>
                <div className="custom-text-color">
                  <label>
                    Другой цвет
                    <input
                      type="color"
                      aria-label="Другой цвет текста"
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                    />
                  </label>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyColor(custom)}
                  >
                    Применить
                  </button>
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
