import {
  BaseDirectory,
  mkdir,
  exists,
  readTextFile,
  writeTextFile,
  rename,
} from "@tauri-apps/plugin-fs";
import { open, save } from "@tauri-apps/plugin-dialog";
import { seedWorkspace, validateWorkspace, type Workspace } from "./model";
const opts = { baseDir: BaseDirectory.AppLocalData };
let cache: string | null = null;
let queue = Promise.resolve();
export async function loadWorkspace(): Promise<Workspace> {
  await mkdir("", { ...opts, recursive: true });
  for (const name of ["workspace.json", "workspace.backup.json"]) {
    if (await exists(name, opts)) {
      try {
        const data = await readTextFile(name, opts);
        const w = validateWorkspace(JSON.parse(data));
        cache = data;
        return w;
      } catch {
        /* try backup */
      }
    }
  }
  if (
    (await exists("workspace.json", opts)) ||
    (await exists("workspace.backup.json", opts))
  )
    throw new Error(
      "Не удалось прочитать рабочее пространство и резервную копию. Исходные файлы сохранены.",
    );
  return seedWorkspace();
}
export function persistWorkspace(w: Workspace): Promise<void> {
  const data = JSON.stringify(w);
  const task = queue
    .catch(() => {})
    .then(async () => {
      if (cache) await writeTextFile("workspace.backup.json", cache, opts);
      await writeTextFile("workspace.pending.json", data, opts);
      await rename("workspace.pending.json", "workspace.json", {
        oldPathBaseDir: BaseDirectory.AppLocalData,
        newPathBaseDir: BaseDirectory.AppLocalData,
      });
      cache = data;
    });
  queue = task;
  return task;
}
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
  if (!path) return null;
  return validateWorkspace(JSON.parse(await readTextFile(path)));
}
