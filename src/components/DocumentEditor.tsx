import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Italic,
  Heading2,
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
  GripVertical,
  Trash2,
} from "lucide-react";
import MathBlock, { Formula } from "./MathBlock";
import DrawingBlock from "./DrawingBlock";
import PlotBlock from "./PlotBlock";
import { mathLatex, matrixLatex, matrixSize, resizeMatrix } from "../core/math";
import { newBlock, uid, type Block } from "../core/model";
function InlineFormula({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}: NodeViewProps) {
  const b = node.attrs.data as Extract<Block, { type: "math" }>;
  const [editing, setEditing] = useState(!b.source && !b.latex),
    host = useRef<HTMLSpanElement>(null);
  const finish = () => {
    setEditing(false);
    const pos = getPos();
    if (typeof pos === "number")
      editor.commands.setTextSelection(pos + node.nodeSize);
    editor.view.focus();
  };
  useEffect(() => {
    if (editing)
      requestAnimationFrame(() =>
        host.current
          ?.querySelector<HTMLInputElement>(
            'input[aria-label="Исходник формулы"]',
          )
          ?.focus(),
      );
  }, [editing]);
  const size = matrixSize(b.source),
    latex =
      b.latex ??
      (size
        ? matrixLatex(resizeMatrix(b.cells ?? [], ...size))
        : mathLatex(b.source));
  return (
    <NodeViewWrapper
      as="span"
      className="inline-object"
      contentEditable={false}
    >
      <span
        ref={host}
        onBlur={(e) => {
          if (
            !e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)
          )
            setEditing(false);
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Escape" ||
            (e.key === "Enter" &&
              (e.target as HTMLElement).getAttribute("aria-label") ===
                "Исходник формулы")
          ) {
            e.preventDefault();
            e.stopPropagation();
            finish();
          }
        }}
      >
        <button
          className="inline-formula-button"
          title="Редактировать формулу"
          onClick={() => setEditing((v) => !v)}
        >
          <Formula latex={latex || "\\square"} display={false} />
        </button>
        {editing && (
          <span className="formula-popover">
            <MathBlock
              block={b}
              onChange={(data) => updateAttributes({ data })}
            />
            <span className="object-popover-actions">
              <button onClick={finish}>Готово</button>
              <button aria-label="Удалить формулу" onClick={deleteNode}>
                <Trash2 size={13} />
              </button>
            </span>
          </span>
        )}
      </span>
    </NodeViewWrapper>
  );
}
function GraphicObject({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const b = node.attrs.data as Block;
  return (
    <NodeViewWrapper className="document-object" contentEditable={false}>
      <div className="object-handle">
        <span data-drag-handle title="Перетащить объект">
          <GripVertical size={15} />
        </span>
        <button aria-label="Удалить объект" onClick={deleteNode}>
          <Trash2 size={14} />
        </button>
      </div>
      {b.type === "drawing" ? (
        <DrawingBlock
          block={b}
          onChange={(data) => updateAttributes({ data })}
        />
      ) : b.type === "plot" ? (
        <PlotBlock block={b} onChange={(data) => updateAttributes({ data })} />
      ) : null}
    </NodeViewWrapper>
  );
}
function objectNode(kind: "math" | "drawing" | "plot") {
  const inline = kind === "math";
  return Node.create({
    name: `${kind}Object`,
    group: inline ? "inline" : "block",
    inline,
    atom: true,
    draggable: !inline,
    addAttributes() {
      return { data: { default: null } };
    },
    parseHTML() {
      return [
        {
          tag: `${inline ? "span" : "div"}[data-notarium-${kind}]`,
          getAttrs: (el) => ({
            data: JSON.parse(
              (el as HTMLElement).getAttribute(`data-notarium-${kind}`)!,
            ),
          }),
        },
        ...(inline
          ? [
              {
                tag: "span[data-math]",
                getAttrs: (el: HTMLElement) => ({
                  data: {
                    id: uid(),
                    type: "math",
                    source: el.getAttribute("data-math") ?? "",
                  },
                }),
              },
            ]
          : []),
      ];
    },
    renderHTML({ HTMLAttributes }) {
      return [
        inline ? "span" : "div",
        mergeAttributes({
          [`data-notarium-${kind}`]: JSON.stringify(HTMLAttributes.data),
        }),
      ];
    },
    addNodeView() {
      return ReactNodeViewRenderer(inline ? InlineFormula : GraphicObject);
    },
  });
}
export type EditorHandle = {
  insertObject: (kind: "math" | "drawing" | "plot") => void;
  insertLink: (id: string, title: string) => void;
  undo: () => void;
  redo: () => void;
  focus: () => void;
};
const DocumentEditor = forwardRef<
  EditorHandle,
  {
    content: JSONContent | string;
    onChange: (content: JSONContent) => void;
    onLink: (id: string) => void;
  }
>(({ content, onChange, onLink }, ref) => {
  const imageInput = useRef<HTMLInputElement>(null),
    callbacks = useRef({ onChange, onLink });
  callbacks.current = { onChange, onLink };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, protocols: ["notarium"] },
      }),
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({ allowBase64: true }),
      objectNode("math"),
      objectNode("drawing"),
      objectNode("plot"),
    ],
    content,
    editorProps: {
      attributes: {
        class: "prose continuous-editor",
        "aria-label": "Текст конспекта",
      },
      handleClick: (_v, _p, e) => {
        const a = (e.target as HTMLElement).closest("a");
        if (a?.getAttribute("href")?.startsWith("notarium:")) {
          e.preventDefault();
          callbacks.current.onLink(a.getAttribute("href")!.slice(9));
          return true;
        }
        return false;
      },
    },
    onCreate: ({ editor }) => {
      if (typeof content === "string")
        callbacks.current.onChange(editor.getJSON());
    },
    onUpdate: ({ editor }) => callbacks.current.onChange(editor.getJSON()),
  });
  const state = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            heading: editor.isActive("heading"),
          }
        : null,
  });
  useEffect(() => {
    if (
      editor &&
      JSON.stringify(editor.getJSON()) !== JSON.stringify(content) &&
      typeof content !== "string"
    )
      editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);
  const insertObject = (kind: "math" | "drawing" | "plot") => {
    if (!editor) return;
    const data = newBlock(kind);
    if (kind === "math") {
      editor
        .chain()
        .focus()
        .insertContent([
          { type: "mathObject", attrs: { data } },
          { type: "text", text: " " },
        ])
        .run();
      return;
    }
    const { selection } = editor.state;
    const pos = selection.$from.parent.isTextblock
      ? selection.$from.after(selection.$from.depth)
      : selection.to;
    editor
      .chain()
      .focus()
      .insertContentAt(
        pos,
        [{ type: `${kind}Object`, attrs: { data } }, { type: "paragraph" }],
        { updateSelection: true },
      )
      .run();
  };
  useImperativeHandle(ref, () => ({
    insertObject,
    insertLink: (id, title) =>
      editor
        ?.chain()
        .focus()
        .insertContent({
          type: "text",
          text: title,
          marks: [{ type: "link", attrs: { href: "notarium:" + id } }],
        })
        .run(),
    undo: () => {
      editor?.chain().focus().undo().run();
    },
    redo: () => {
      editor?.chain().focus().redo().run();
    },
    focus: () => {
      editor?.commands.focus();
    },
  }));
  if (!editor) return null;
  const tools = [
    {
      Icon: Bold,
      title: "Жирный",
      action: () => editor.chain().focus().toggleBold().run(),
      active: state?.bold,
    },
    {
      Icon: Italic,
      title: "Курсив",
      action: () => editor.chain().focus().toggleItalic().run(),
      active: state?.italic,
    },
    {
      Icon: Heading2,
      title: "Заголовок",
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: state?.heading,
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
    {
      Icon: ImagePlus,
      title: "Изображение",
      action: () => imageInput.current?.click(),
    },
  ];
  return (
    <div className="document-editor">
      <div className="editor-tools" aria-label="Инструменты документа">
        {tools.map(({ Icon, title, action, active }) => (
          <button
            key={title}
            aria-label={title}
            title={title}
            className={active ? "active" : ""}
            onMouseDown={(e) => e.preventDefault()}
            onClick={action}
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
            onClick={() => insertObject(kind)}
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
      <input
        hidden
        type="file"
        ref={imageInput}
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > 4 * 1024 * 1024) {
            alert("Изображение должно быть меньше 4 МБ");
            return;
          }
          const r = new FileReader();
          r.onload = () =>
            editor
              .chain()
              .focus()
              .setImage({ src: String(r.result), alt: f.name })
              .run();
          r.readAsDataURL(f);
        }}
      />
      <EditorContent editor={editor} />
    </div>
  );
});
export default DocumentEditor;
