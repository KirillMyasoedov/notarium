import { beforeEach, describe, expect, it, vi } from "vitest";
import { seedWorkspace } from "../src/core/model";
const { entries, write, save, open } = vi.hoisted(() => ({
  entries: new Map<string, string>(),
  write: vi.fn(),
  save: vi.fn(),
  open: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  BaseDirectory: { AppLocalData: 28 },
  mkdir: vi.fn(),
  exists: async (p: string) => entries.has(p),
  readTextFile: async (p: string) => {
    if (!entries.has(p)) throw new Error("Missing file");
    return entries.get(p)!;
  },
  writeTextFile: write,
  rename: async (from: string, to: string) => {
    if (!entries.has(from)) throw new Error("Missing pending file");
    entries.set(to, entries.get(from)!);
    entries.delete(from);
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save, open }));
describe("Native files, dialogs and recovery", () => {
  beforeEach(() => {
    entries.clear();
    vi.resetModules();
    write.mockReset().mockImplementation(async (p: string, s: string) => {
      entries.set(p, s);
    });
    save.mockReset();
    open.mockReset();
  });
  it("saves editable files and the previous revision", async () => {
    const { persistWorkspace, loadWorkspace } =
      await import("../src/core/storage");
    const first = seedWorkspace();
    await persistWorkspace(first);
    const second = { ...first, name: "Updated" };
    await persistWorkspace(second);
    expect(JSON.parse(entries.get("workspace.backup.json")!)).toEqual(first);
    expect(await loadWorkspace()).toEqual(second);
    expect(entries.has("workspace.pending.json")).toBe(false);
  });
  it("recovers the backup without overwriting a corrupt main file", async () => {
    const w = seedWorkspace();
    entries.set("workspace.json", "{broken");
    entries.set("workspace.backup.json", JSON.stringify(w));
    const { loadWorkspace } = await import("../src/core/storage");
    expect(await loadWorkspace()).toEqual(w);
    expect(entries.get("workspace.json")).toBe("{broken");
  });
  it("does not replace unparseable user data", async () => {
    entries.set("workspace.json", "bad");
    entries.set("workspace.backup.json", "bad");
    const { loadWorkspace } = await import("../src/core/storage");
    await expect(loadWorkspace()).rejects.toThrow();
    expect(entries.get("workspace.json")).toBe("bad");
  });
  it("serializes overlapping writes", async () => {
    const { persistWorkspace } = await import("../src/core/storage");
    const w = seedWorkspace();
    await Promise.all([
      persistWorkspace(w),
      persistWorkspace({ ...w, name: "second" }),
      persistWorkspace({ ...w, name: "third" }),
    ]);
    expect(JSON.parse(entries.get("workspace.json")!)).toHaveProperty(
      "name",
      "third",
    );
    expect(JSON.parse(entries.get("workspace.backup.json")!)).toHaveProperty(
      "name",
      "second",
    );
  });
  it("keeps the main snapshot intact after a disk error and allows retry", async () => {
    const { persistWorkspace } = await import("../src/core/storage");
    const w = seedWorkspace();
    await persistWorkspace(w);
    write.mockRejectedValueOnce(new Error("Disk full"));
    await expect(persistWorkspace({ ...w, name: "changed" })).rejects.toThrow(
      "Disk full",
    );
    expect(JSON.parse(entries.get("workspace.json")!)).toEqual(w);
    await persistWorkspace({ ...w, name: "retried" });
    expect(JSON.parse(entries.get("workspace.json")!)).toHaveProperty(
      "name",
      "retried",
    );
  });
  it("exports through the native save dialog", async () => {
    save.mockResolvedValue("/chosen/formula.tex");
    const { exportTextFile } = await import("../src/core/storage");
    await exportTextFile("formula.tex", "x^2");
    expect(entries.get("/chosen/formula.tex")).toBe("x^2");
  });
  it("cancelling native dialogs does not write or import data", async () => {
    save.mockResolvedValue(null);
    open.mockResolvedValue(null);
    const { exportTextFile, openWorkspaceFile } =
      await import("../src/core/storage");
    await exportTextFile("a.svg", "svg");
    expect(write).not.toHaveBeenCalled();
    expect(await openWorkspaceFile()).toBeNull();
  });
  it("validates files selected in the native open dialog", async () => {
    open.mockResolvedValue("/chosen/a.json");
    entries.set("/chosen/a.json", '{"version":99}');
    const { openWorkspaceFile } = await import("../src/core/storage");
    await expect(openWorkspaceFile()).rejects.toThrow();
    const w = seedWorkspace();
    entries.set("/chosen/a.json", JSON.stringify(w));
    expect(await openWorkspaceFile()).toEqual(w);
  });
});
