import { beforeEach, describe, expect, it, vi } from "vitest";
import { seedWorkspace } from "../src/core/model";
const { invoke, write, save, open, read } = vi.hoisted(() => ({
  invoke: vi.fn(),
  write: vi.fn(),
  save: vi.fn(),
  open: vi.fn(),
  read: vi.fn(),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  writeTextFile: write,
  readTextFile: read,
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open, save }));
describe("Native projects and dialogs", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const mock of [invoke, write, save, open, read]) mock.mockReset();
    invoke.mockResolvedValue(undefined);
  });
  it("loads project state and clamps persisted zoom", async () => {
    const w = seedWorkspace();
    invoke.mockResolvedValue({
      workspace: w,
      path: "/project",
      preferences: { zoom: 999 },
    });
    const { loadAppState } = await import("../src/core/storage");
    const s = await loadAppState();
    expect(s.workspace).toEqual(w);
    expect(s.preferences!.zoom).toBe(250);
  });
  it("queues writes and binds each save to its originating project path", async () => {
    const { persistWorkspace } = await import("../src/core/storage");
    const w = seedWorkspace();
    await Promise.all([
      persistWorkspace(w, "/old"),
      persistWorkspace({ ...w, name: "second" }, "/old"),
    ]);
    expect(
      invoke.mock.calls.map((c) => [
        c[0],
        c[1].expectedPath,
        c[1].workspace.name,
      ]),
    ).toEqual([
      ["save_project", "/old", w.name],
      ["save_project", "/old", "second"],
    ]);
  });
  it("can retry after a rejected write", async () => {
    invoke.mockRejectedValueOnce(new Error("disk"));
    const { persistWorkspace } = await import("../src/core/storage");
    await expect(persistWorkspace(seedWorkspace(), "/p")).rejects.toThrow();
    await expect(
      persistWorkspace(seedWorkspace(), "/p"),
    ).resolves.toBeUndefined();
  });
  it("cancelling a folder selection does not switch projects", async () => {
    open.mockResolvedValue(null);
    const { openProject, createProject, moveProject } =
      await import("../src/core/storage");
    expect(await openProject()).toBeNull();
    expect(await createProject("P", seedWorkspace())).toBeNull();
    expect(await moveProject()).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });
  it("uses the directory picker for creating a root folder", async () => {
    const w = seedWorkspace();
    open.mockResolvedValue("/documents");
    invoke.mockResolvedValue({
      workspace: { ...w, name: "P" },
      path: "/documents/P",
    });
    const { createProject } = await import("../src/core/storage");
    expect((await createProject("P", w))!.path).toBe("/documents/P");
    expect(invoke).toHaveBeenCalledWith("create_project", {
      parent: "/documents",
      name: "P",
      workspace: { ...w, name: "P" },
    });
  });
  it("rejects incompatible projects before editing", async () => {
    open.mockResolvedValue("/bad");
    invoke.mockResolvedValue({ workspace: { version: 99 }, path: "/bad" });
    const { openProject } = await import("../src/core/storage");
    await expect(openProject()).rejects.toThrow();
  });
  it("exports through the native save dialog and leaves cancelled exports untouched", async () => {
    save.mockResolvedValueOnce("/chosen/a.tex").mockResolvedValueOnce(null);
    const { exportTextFile } = await import("../src/core/storage");
    await exportTextFile("a.tex", "x^2");
    await exportTextFile("b.tex", "y");
    expect(write).toHaveBeenCalledExactlyOnceWith("/chosen/a.tex", "x^2");
  });
  it("validates imported snapshots", async () => {
    open.mockResolvedValue("/in.json");
    read.mockResolvedValue('{"version":99}');
    const { openWorkspaceFile } = await import("../src/core/storage");
    await expect(openWorkspaceFile()).rejects.toThrow();
  });
});
