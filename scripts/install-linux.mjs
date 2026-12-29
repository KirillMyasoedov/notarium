import {
  constants,
  copyFile,
  mkdir,
  rename,
  chmod,
  writeFile,
} from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
if (process.platform !== "linux")
  throw new Error(
    "Эта команда предназначена для Linux. На Windows используйте Setup.exe.",
  );
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const systemEnv = { ...process.env };
// Use the host GIO metadata backend even when invoked from a Snap editor.
if (systemEnv.GIO_MODULE_DIR?.includes("/snap/"))
  delete systemEnv.GIO_MODULE_DIR;

const dataHome =
  process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
const appDir = join(dataHome, "notarium-app");
const binary = join(appDir, "notarium");
const icon = join(appDir, "notarium.png");
const applications = join(dataHome, "applications");
// Desktop Entry escaping is distinct from shell escaping; Exec runs no shell.
function execPath(path) {
  if (/[\r\n]/.test(path)) throw new Error("Недопустимый путь установки");
  return (
    '"' +
    path
      .replace(/\\/g, "\\\\\\\\")
      .replace(/"/g, '\\\\"')
      .replace(/`/g, "\\\\`")
      .replace(/\$/g, "\\\\$")
      .replace(/%/g, "%%") +
    '"'
  );
}
await mkdir(appDir, { recursive: true });
await mkdir(applications, { recursive: true });
const guides = join(appDir, "notarium-layout.json");
try {
  await copyFile(
    join(root, "src-tauri/notarium-layout.json"),
    guides,
    constants.COPYFILE_EXCL,
  );
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
console.log("Настройки сетки и границ:", guides);
await copyFile(
  join(root, "src-tauri/target/release/notarium"),
  binary + ".pending",
);
await chmod(binary + ".pending", 0o755);
await rename(binary + ".pending", binary);
await copyFile(join(root, "src-tauri/icons/128x128.png"), icon);
const desktop = [
  "[Desktop Entry]",
  "Version=1.0",
  "Type=Application",
  "Name=Notarium",
  "Comment=Notes, mathematics and sketches",
  "Comment[ru]=Конспекты, формулы и рисунки",
  `Exec=${execPath(binary)}`,
  `Icon=${icon.replace(/\\/g, "\\\\")}`,
  "Terminal=false",
  "Categories=Office;",
  "StartupWMClass=notarium",
  "StartupNotify=true",
  "",
].join("\n");
const menuPath = join(applications, "Notarium.desktop");
await writeFile(menuPath, desktop, { mode: 0o644 });
const result = spawnSync("xdg-user-dir", ["DESKTOP"], { encoding: "utf8" });
const desktopDir = result.status === 0 ? result.stdout.trim() : "";
if (desktopDir && desktopDir !== homedir()) {
  await mkdir(desktopDir, { recursive: true });
  const shortcut = join(desktopDir, "Notarium.desktop");
  await writeFile(shortcut, desktop, { mode: 0o755 });
  await chmod(shortcut, 0o755);
  const trust = spawnSync(
    "gio",
    ["set", shortcut, "metadata::trusted", "true"],
    { encoding: "utf8", env: systemEnv },
  );
  if (trust.status !== 0)
    console.warn(
      "Если система запросит подтверждение ярлыка, выберите «Разрешить запуск».",
    );
  console.log("Ярлык рабочего стола:", shortcut);
}
spawnSync("update-desktop-database", [applications], {
  stdio: "ignore",
  env: systemEnv,
});
console.log("Приложение установлено:", binary);
console.log("Ярлык меню приложений:", menuPath);
