import { useEffect, useRef } from "react";
import {
  EditorContent,
  useEditor,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Code,
  Quote,
  Table,
  Sigma,
  Heading2,
  CheckSquare,
  Link,
  ImagePlus,
} from "lucide-react";
import { Formula } from "./MathBlock";
import { mathLatex } from "../core/math";
function InlineMathView({ node, updateAttributes }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="inline-math" contentEditable={false}>
      <span
        onDoubleClick={() => {
          const s = prompt("Математическое выражение", node.attrs.source);
          if (s !== null) updateAttributes({ source: s });
        }}
        title="Двойной клик для редактирования"
      >
        <Formula latex={mathLatex(node.attrs.source)} display={false} />
      </span>
    </NodeViewWrapper>
  );
}
const InlineMath = Node.create({
  name: "inlineMath",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { source: { default: "x^2" } };
  },
  parseHTML() {
    return [
      {
        tag: "span[data-math]",
        getAttrs: (el) => ({
          source: (el as HTMLElement).getAttribute("data-math"),
        }),
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "span",
      mergeAttributes({ "data-math": HTMLAttributes.source }),
      HTMLAttributes.source,
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(InlineMathView);
  },
});
export default function TextBlock({
  html,
  onChange,
  onLink,
}: {
  html: string;
  onChange: (html: string) => void;
  onLink: (id: string) => void;
}) {
  const imageInput = useRef<HTMLInputElement>(null);
  const callback = useRef(onChange);
  callback.current = onChange;
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, protocols: ["notarium"] },
      }),
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Image.configure({ allowBase64: true }),
      InlineMath,
    ],
    content: html,
    editorProps: {
      attributes: { class: "prose", "aria-label": "Текст конспекта" },
      handleClick: (_view, _pos, event) => {
        const a = (event.target as HTMLElement).closest("a");
        if (a?.getAttribute("href")?.startsWith("notarium:")) {
          event.preventDefault();
          onLink(a.getAttribute("href")!.slice(9));
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => callback.current(editor.getHTML()),
  });
  useEffect(() => {
    if (editor && editor.getHTML() !== html)
      editor.commands.setContent(html, { emitUpdate: false });
  }, [html, editor]);
  if (!editor) return null;
  const tools = [
    {
      Icon: Bold,
      title: "Жирный · Ctrl+B",
      action: () => editor.chain().focus().toggleBold().run(),
      active: editor.isActive("bold"),
    },
    {
      Icon: Italic,
      title: "Курсив · Ctrl+I",
      action: () => editor.chain().focus().toggleItalic().run(),
      active: editor.isActive("italic"),
    },
    {
      Icon: Heading2,
      title: "Заголовок",
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      active: editor.isActive("heading"),
    },
    {
      Icon: List,
      title: "Маркированный список",
      action: () => editor.chain().focus().toggleBulletList().run(),
      active: editor.isActive("bulletList"),
    },
    {
      Icon: ListOrdered,
      title: "Нумерованный список",
      action: () => editor.chain().focus().toggleOrderedList().run(),
      active: editor.isActive("orderedList"),
    },
    {
      Icon: CheckSquare,
      title: "Список задач",
      action: () => editor.chain().focus().toggleTaskList().run(),
      active: editor.isActive("taskList"),
    },
    {
      Icon: Quote,
      title: "Цитата",
      action: () => editor.chain().focus().toggleBlockquote().run(),
      active: editor.isActive("blockquote"),
    },
    {
      Icon: Code,
      title: "Блок кода",
      action: () => editor.chain().focus().toggleCodeBlock().run(),
      active: editor.isActive("codeBlock"),
    },
    {
      Icon: ImagePlus,
      title: "Вставить изображение",
      action: () => imageInput.current?.click(),
      active: false,
    },
    {
      Icon: Table,
      title: "Вставить таблицу",
      action: () =>
        editor
          .chain()
          .focus()
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run(),
      active: false,
    },
    {
      Icon: Sigma,
      title: "Формула внутри текста",
      action: () => {
        const source = prompt("Формула (например, a/b)");
        if (source)
          editor
            .chain()
            .focus()
            .insertContent({ type: "inlineMath", attrs: { source } })
            .run();
      },
      active: false,
    },
    {
      Icon: Link,
      title: "Ссылка (URL или notarium:ID документа)",
      action: () => {
        const href = prompt(
          "Адрес ссылки",
          editor.getAttributes("link").href ?? "https://",
        );
        if (href) editor.chain().focus().setLink({ href }).run();
      },
      active: editor.isActive("link"),
    },
  ];
  return (
    <div className="text-block">
      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > 4 * 1024 * 1024) {
            alert("Изображение должно быть меньше 4 МБ");
            return;
          }
          const reader = new FileReader();
          reader.onload = () =>
            editor
              .chain()
              .focus()
              .setImage({ src: String(reader.result), alt: f.name })
              .run();
          reader.readAsDataURL(f);
        }}
      />
      <div className="text-toolbar">
        {tools.map(({ Icon, title, action, active }) => (
          <button
            key={title}
            className={active ? "active" : ""}
            title={title}
            aria-label={title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={action}
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
