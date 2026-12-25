import { it, expect, vi } from "vitest";
import { ProjectCommands } from "../src/core/projectCommands";
import { WorkspaceEdit } from "../src/core/workspaceEdit";
import { emptyWorkspace, type Workspace } from "../src/core/model";

function fixture() {
  let workspace = emptyWorkspace("Current");
  const state = {
    saveNow: vi.fn(async () => {}),
    setSession: vi.fn(),
    relocate: vi.fn(),
    commit: (fn: (w: Workspace) => Workspace) => {
      workspace = fn(workspace);
    },
  };
  const files = {
    openProject: vi.fn(async () => null),
    createProject: vi.fn(async () => null),
    moveProject: vi.fn(async () => ({ path: "/new" })),
    openWorkspaceFile: vi.fn(async () => emptyWorkspace("Imported")),
    exportWorkspace: vi.fn(async () => {}),
  };
  return {
    state,
    files,
    commands: new ProjectCommands(state, files),
    current: () => workspace,
  };
}

it("does not switch projects when pending edits fail to save", async () => {
  const { state, files, commands } = fixture();
  state.saveNow.mockRejectedValueOnce(new Error("disk full"));
  await expect(commands.open()).rejects.toThrow("disk full");
  expect(files.openProject).not.toHaveBeenCalled();
  expect(state.setSession).not.toHaveBeenCalled();
});
it("keeps the active session on cancellation and updates its location after a move", async () => {
  const { commands, state } = fixture();
  expect(await commands.open()).toBe(false);
  expect(state.setSession).not.toHaveBeenCalled();
  await commands.move();
  expect(state.relocate).toHaveBeenCalledWith("/new");
});
it("preserves the current project name on import", async () => {
  const { commands, current } = fixture();
  await commands.importNotes();
  expect(current().name).toBe("Current");
});
it("creates and activates notes without duplicating tabs", () => {
  const first = new WorkspaceEdit(emptyWorkspace()).add("note", null);
  const second = new WorkspaceEdit(first).add("note", first.activeId);
  expect(second.notes[1].parentId).toBe(first.activeId);
  const reopened = new WorkspaceEdit(second).open(first.activeId);
  expect(reopened.tabs).toEqual(second.tabs);
  expect(new WorkspaceEdit(reopened).close(first.activeId).activeId).toBe(
    second.activeId,
  );
  expect(first.tabs).toEqual([first.activeId]);
});
