import { test as base, expect, type Page } from "@playwright/test";
// Only the test harness emulates Tauri IPC. Production always uses native plugins.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      const files = () =>
        JSON.parse(
          sessionStorage.getItem("test.native.files") || "{}",
        ) as Record<string, string>;
      const put = (data: Record<string, string>) =>
        sessionStorage.setItem("test.native.files", JSON.stringify(data));
      Object.defineProperty(window, "__TAURI_INTERNALS__", {
        value: {
          invoke: async (command: string, args: any, options: any) => {
            const data = files();
            switch (command) {
              case "plugin:fs|mkdir":
                return;
              case "plugin:fs|exists":
                return args.path in data;
              case "plugin:fs|read_text_file":
                if (!(args.path in data)) throw new Error("File not found");
                return Array.from(new TextEncoder().encode(data[args.path]));
              case "plugin:fs|write_text_file":
                data[decodeURIComponent(options.headers.path)] =
                  new TextDecoder().decode(new Uint8Array(args));
                put(data);
                return;
              case "plugin:fs|rename":
                if (!(args.oldPath in data))
                  throw new Error("Missing pending file");
                data[args.newPath] = data[args.oldPath];
                delete data[args.oldPath];
                put(data);
                return;
              case "plugin:dialog|save":
                return "/exports/" + args.options.defaultPath;
              case "plugin:dialog|open":
                return "/imports/workspace.json";
              default:
                throw new Error("Unexpected native command: " + command);
            }
          },
        },
      });
    });
    await use(page);
  },
});
export { expect };
export async function nativeFiles(page: Page) {
  return page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("test.native.files") || "{}") as Record<
        string,
        string
      >,
  );
}
export async function setNativeFile(page: Page, path: string, content: string) {
  await page.evaluate(
    ({ path, content }) => {
      const data = JSON.parse(
        sessionStorage.getItem("test.native.files") || "{}",
      );
      data[path] = content;
      sessionStorage.setItem("test.native.files", JSON.stringify(data));
    },
    { path, content },
  );
}
