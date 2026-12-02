import { spawn, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const env = {
  ...process.env,
  PATH: [join(homedir(), ".cargo", "bin"), process.env.PATH || ""].join(
    delimiter,
  ),
};
if (spawnSync("cargo", ["--version"], { env, stdio: "ignore" }).status !== 0) {
  console.error("Для desktop-сборки установите Rust: https://rustup.rs");
  process.exit(1);
}
if (
  process.platform === "linux" &&
  spawnSync(
    "pkg-config",
    ["--exists", "webkit2gtk-4.1", "gtk+-3.0", "openssl"],
    { env, stdio: "ignore" },
  ).status !== 0
) {
  console.error(
    "Не установлены системные зависимости Tauri. Выполните:\nsudo apt-get update && sudo apt-get install -y build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libssl-dev\nДругие дистрибутивы: https://v2.tauri.app/start/prerequisites/",
  );
  process.exit(1);
}
const child = spawn(
  process.execPath,
  [
    join(root, "node_modules", "@tauri-apps", "cli", "tauri.js"),
    ...process.argv.slice(2),
  ],
  { cwd: root, env, stdio: "inherit" },
);
child.on("error", (e) => {
  console.error(e.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
