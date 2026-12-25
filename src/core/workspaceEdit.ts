import { newNote, uid, uniqueTitle, type Workspace } from "./model";

// A change starts from the latest session snapshot, including queued edits.
export class WorkspaceEdit {
  constructor(private readonly workspace: Workspace) {}
  open(id: string): Workspace {
    const w = this.workspace;
    if (!w.notes.some((note) => note.id === id)) return w;
    if (w.activeId === id && w.tabs.includes(id)) return w;
    return {
      ...w,
      activeId: id,
      tabs: w.tabs.includes(id) ? w.tabs : [...w.tabs, id],
    };
  }
  close(id: string): Workspace {
    const w = this.workspace;
    const tabs = w.tabs.filter((tab) => tab !== id);
    return {
      ...w,
      tabs,
      activeId: w.activeId === id ? (tabs.at(-1) ?? "") : w.activeId,
    };
  }
  add(kind: "folder" | "note", parentId: string | null): Workspace {
    const w = this.workspace;
    const title = uniqueTitle(w, parentId);
    if (kind === "folder")
      return { ...w, folders: [...w.folders, { id: uid(), title, parentId }] };
    const note = { ...newNote(parentId), title };
    return new WorkspaceEdit({ ...w, notes: [...w.notes, note] }).open(note.id);
  }
}
