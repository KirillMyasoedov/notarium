import { test as base, expect, type Page } from "@playwright/test";
import { seedWorkspace } from "../../src/core/model";
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript((initial) => {
      const get = (k: string, fallback: any) =>
        JSON.parse(
          sessionStorage.getItem("test." + k) || JSON.stringify(fallback),
        );
      const put = (k: string, v: any) =>
        sessionStorage.setItem("test." + k, JSON.stringify(v));
      if (!sessionStorage.getItem("test.app"))
        put("app", {
          workspace: initial,
          path: "/projects/Мои конспекты",
          preferences: { zoom: 100 },
        });
      Object.defineProperty(window, "__TAURI_INTERNALS__", {
        value: {
          metadata: { currentWindow: { label: "main" } },
          transformCallback: () => 1,
          invoke: async (command: string, args: any, options: any) => {
            let app = get("app", {});
            const files = get("files", {}),
              projects = get("projects", {});
            switch (command) {
              case "layout_guides":
                return get("guides", {
                  showGrid: false,
                  showObjectBounds: false,
                });
              case "get_app_state":
                return app;
              case "save_project":
                if (app.path !== args.expectedPath)
                  throw new Error("Project switched");
                app.workspace = args.workspace;
                put("app", app);
                projects[app.path] = args.workspace;
                put("projects", projects);
                return;
              case "save_preferences":
                app.preferences = args.preferences;
                put("app", app);
                return;
              case "create_project":
                app = {
                  ...app,
                  workspace: args.workspace,
                  path: args.parent + "/" + args.name,
                };
                projects[app.path] = args.workspace;
                put("projects", projects);
                put("app", app);
                return app;
              case "open_project":
                if (!projects[args.path]) throw new Error("Project not found");
                app = {
                  ...app,
                  workspace: projects[args.path],
                  path: args.path,
                };
                put("app", app);
                return app;
              case "move_project": {
                const path = args.parent + "/" + app.path.split("/").pop();
                projects[path] = app.workspace;
                delete projects[app.path];
                app.path = path;
                put("app", app);
                put("projects", projects);
                return { path };
              }
              case "reveal_project":
                return;
              case "plugin:event|listen":
                return 1;
              case "plugin:event|unlisten":
                return;
              case "plugin:fs|write_text_file":
                files[decodeURIComponent(options.headers.path)] =
                  new TextDecoder().decode(new Uint8Array(args));
                put("files", files);
                return;
              case "plugin:fs|read_text_file":
                if (!(args.path in files)) throw new Error("File not found");
                return Array.from(new TextEncoder().encode(files[args.path]));
              case "plugin:dialog|save":
                return "/exports/" + args.options.defaultPath;
              case "plugin:dialog|open":
                return get(
                  "dialogPath",
                  args.options.directory
                    ? "/projects"
                    : "/imports/workspace.json",
                );
              default:
                throw new Error("Unexpected native command: " + command);
            }
          },
        },
      });
      Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", {
        value: { unregisterListener: () => {} },
      });
    }, seedWorkspace());
    await use(page);
  },
});
export { expect };
export const nativeFiles = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(sessionStorage.getItem("test.files") || "{}") as Record<
        string,
        string
      >,
  );
export const nativeApp = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem("test.app") || "{}"));
export async function setNativeFile(page: Page, path: string, content: string) {
  await page.evaluate(
    ({ path, content }) => {
      const data = JSON.parse(sessionStorage.getItem("test.files") || "{}");
      data[path] = content;
      sessionStorage.setItem("test.files", JSON.stringify(data));
    },
    { path, content },
  );
}
