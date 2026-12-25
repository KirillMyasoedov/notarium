import type { ProjectSessionState as Session } from "../hooks/useProjectSession";
import type { EditorHandle } from "../components/DocumentEditor";
type SetValue<T> = React.Dispatch<React.SetStateAction<T>>;
import { useEffect } from "react";
import { keyChord, type Action } from "../core/preferences";
import type { Dialog } from "../components/WorkspaceDialog";
export function useWorkspaceKeys({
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
}: {
  preferences: Session["preferences"];
  settings: boolean;
  dialog: Dialog | null;
  setDialog: SetValue<Dialog | null>;
  setProjectMenu: SetValue<boolean>;
  setDocumentMenu: SetValue<boolean>;
  undo: Session["undo"];
  addNode: (kind: "note", parent: null) => void;
  editor: React.RefObject<EditorHandle | null>;
  search: React.RefObject<HTMLInputElement | null>;
  setSidebar: SetValue<boolean>;
  root: Session["root"];
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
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
  }, [
    preferences,
    settings,
    dialog,
    addNode,
    undo,
    setDialog,
    setProjectMenu,
    setDocumentMenu,
    editor,
    search,
    setSidebar,
    root,
  ]);
}
