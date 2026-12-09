import { invoke } from "@tauri-apps/api/core";
import { writeTextFile, readTextFile } from "@tauri-apps/plugin-fs";
import { open, save } from "@tauri-apps/plugin-dialog";
import { validateWorkspace, type Workspace } from "./model";
import { normalizePreferences, type Preferences } from "./preferences";
export type ProjectSession = {
  workspace: Workspace | null;
  path: string | null;
  preferences?: Preferences;
  error?: string;
};
let queue = Promise.resolve();
export async function loadAppState(): Promise<ProjectSession> {
  const state = await invoke<ProjectSession>("get_app_state");
  return {
    ...state,
    workspace: state.workspace ? validateWorkspace(state.workspace) : null,
    preferences: normalizePreferences(state.preferences ?? null),
  };
}
export function persistWorkspace(
  workspace: Workspace,
  path: string,
): Promise<void> {
  const task = queue
    .catch(() => {})
    .then(() =>
      invoke<void>("save_project", { workspace, expectedPath: path }),
    );
  queue = task;
  return task;
}
export async function flushSaves() {
  await queue;
}
export async function openProject(): Promise<ProjectSession | null> {
  const path = await open({
    directory: true,
    multiple: false,
    title: "Открыть папку проекта Notarium",
  });
  if (!path) return null;
  await flushSaves();
  const s = await invoke<ProjectSession>("open_project", { path });
  return { ...s, workspace: validateWorkspace(s.workspace) };
}
export async function createProject(
  name: string,
  workspace: Workspace,
): Promise<ProjectSession | null> {
  const parent = await open({
    directory: true,
    multiple: false,
    title: "Расположение нового проекта",
  });
  if (!parent) return null;
  await flushSaves();
  const s = await invoke<ProjectSession>("create_project", {
    parent,
    name,
    workspace: { ...workspace, name },
  });
  return { ...s, workspace: validateWorkspace(s.workspace) };
}
export async function moveProject(): Promise<{
  path: string;
  warning?: string;
} | null> {
  const parent = await open({
    directory: true,
    multiple: false,
    title: "Переместить проект в папку",
  });
  if (!parent) return null;
  await flushSaves();
  return invoke<{ path: string; warning?: string }>("move_project", { parent });
}
export const revealProject = () => invoke<void>("reveal_project");
export const savePreferences = (preferences: Preferences) =>
  invoke<void>("save_preferences", { preferences });
export async function exportTextFile(
  name: string,
  data: string,
): Promise<void> {
  const extension = name.split(".").pop() || "txt";
  const path = await save({
    defaultPath: name,
    filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
  });
  if (path) await writeTextFile(path, data);
}
export async function exportWorkspace(w: Workspace) {
  await exportTextFile(`${w.name}.notarium.json`, JSON.stringify(w, null, 2));
}
export async function openWorkspaceFile(): Promise<Workspace | null> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Notarium", extensions: ["json"] }],
  });
  return path ? validateWorkspace(JSON.parse(await readTextFile(path))) : null;
}
