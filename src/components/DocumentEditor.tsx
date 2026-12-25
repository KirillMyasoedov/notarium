import { noteHref, linkedId } from "../core/documentLinks";
import { createPortal } from "react-dom";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import { MathCompletionContext } from "./MathSourceInput";
import EditorToolbar from "./EditorToolbar";
import {
  forwardRef,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  EditorContent,
  useEditor,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { Node, mergeAttributes, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import { GripVertical, Trash2 } from "lucide-react";
import MathBlock, { Formula } from "./MathBlock";
import DrawingBlock from "./DrawingBlock";
import { EditorErrorContext } from "./EditorFeedback";
import { formulaView } from "../core/math";
import { newBlock, uid, type Block } from "../core/model";
const PlotBlock = lazy(() => import("./PlotBlock"));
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
  const { latex } = formulaView(b);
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
function GraphicObject({
  node,
  updateAttributes,
  deleteNode,
  editor,
  getPos,
}: NodeViewProps) {
  const drawingAction = (action: () => void) => {
    const separateHistory = () =>
      editor.commands.command(({ tr }) => {
        closeHistory(tr);
        return true;
      });
    separateHistory();
    action();
    separateHistory();
  };
  const b = node.attrs.data as Block;
  return (
    <NodeViewWrapper className="document-object" contentEditable={false}>
      <div className="object-handle">
        <span data-drag-handle title="Перетащить объект">
          <GripVertical size={15} />
        </span>
        <button
          aria-label="Удалить объект"
          onClick={() => {
            if (b.type === "drawing") drawingAction(deleteNode);
            else deleteNode();
            editor.commands.focus();
          }}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {b.type === "drawing" ? (
        <DrawingBlock
          key={b.id}
          block={b}
          onCaptionChange={(caption) =>
            updateAttributes({ data: { ...b, caption: caption || undefined } })
          }
          editor={editor}
          onInsertBefore={(anchor) => {
            const pos = getPos();
            if (typeof pos !== "number") return;
            editor.commands.command(({ tr }) => {
              const previous = tr.doc.resolve(pos).nodeBefore;
              if (b.drawingAnchorY === undefined) {
                tr.setNodeMarkup(pos, undefined, {
                  ...node.attrs,
                  data: { ...b, drawingAnchorY: anchor },
                });
              }
              if (
                previous?.type === editor.schema.nodes.paragraph &&
                previous.content.size === 0
              ) {
                tr.setSelection(TextSelection.create(tr.doc, pos - 1));
              } else {
                tr.insert(pos, editor.schema.nodes.paragraph.create());
                tr.setSelection(TextSelection.create(tr.doc, pos + 1));
              }
              return true;
            });
            editor.view.focus();
          }}
          onChange={(data) => drawingAction(() => updateAttributes({ data }))}
        />
      ) : b.type === "plot" ? (
        <Suspense
          fallback={<div className="plot-block">Загрузка графика…</div>}
        >
          <PlotBlock
            block={b}
            onChange={(data) => updateAttributes({ data })}
          />
        </Suspense>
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
    toolbarTarget: HTMLElement | null;
    lastColor: string;
    mathCompletion: boolean;
    onColorChange: (color: string) => void;
  }
>(
  (
    {
      content,
      onChange,
      onLink,
      toolbarTarget,
      lastColor,
      onColorChange,
      mathCompletion,
    },
    ref,
  ) => {
    const report = useContext(EditorErrorContext);
    const imageInput = useRef<HTMLInputElement>(null),
      callbacks = useRef({ onChange, onLink });
    callbacks.current = { onChange, onLink };
    const synced = useRef(content);
    const publish = (value: JSONContent) => {
      synced.current = value;
      callbacks.current.onChange(value);
    };
    const editor = useEditor({
      extensions: [
        StarterKit.configure({
          link: { openOnClick: false, protocols: ["notarium"] },
        }),
        TextStyle,
        Color,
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
        handleDOMEvents: {
          // A toolbar click can target an SVG path. Tiptap's node view only
          // recognises the button itself and otherwise handles it as a click
          // in the document, which may move and scroll the text selection.
          mousedown: (_view, event) =>
            event.target instanceof Element &&
            Boolean(
              event.target.closest(
                ".drawing-toolbar, .drawing-block .block-caption",
              ),
            ),
        },
        handleClick: (_v, _p, e) => {
          const a = (e.target as HTMLElement).closest("a");
          const id = linkedId(a?.getAttribute("href"));
          if (id) {
            e.preventDefault();
            callbacks.current.onLink(id);
            return true;
          }
          return false;
        },
      },
      onCreate: ({ editor }) => {
        if (typeof content === "string") publish(editor.getJSON());
      },
      onUpdate: ({ editor }) => publish(editor.getJSON()),
    });
    useEffect(() => {
      if (!editor || synced.current === content) return;
      editor.commands.setContent(content, { emitUpdate: false });
      synced.current = content;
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
            marks: [{ type: "link", attrs: { href: noteHref(id) } }],
          })
          .run(),
      undo: () => {
        editor?.commands.undo();
      },
      redo: () => {
        editor?.commands.redo();
      },
      focus: () => {
        editor?.commands.focus();
      },
    }));
    if (!editor) return null;
    return (
      <MathCompletionContext.Provider value={mathCompletion}>
        <div className="document-editor">
          {toolbarTarget &&
            createPortal(
              <EditorToolbar
                editor={editor}
                lastColor={lastColor}
                onColorChange={onColorChange}
                onImage={() => imageInput.current?.click()}
                onInsert={insertObject}
              />,
              toolbarTarget,
            )}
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
                report("Размер изображения не должен превышать 4 МБ");
                return;
              }
              const r = new FileReader();
              r.onerror = () => report("Не удалось прочитать изображение");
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
      </MathCompletionContext.Provider>
    );
  },
);
export default DocumentEditor;
