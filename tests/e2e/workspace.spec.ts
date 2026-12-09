import {
  test,
  expect,
  nativeApp,
  nativeFiles,
  setNativeFile,
} from "./fixtures";
test("continuous typing and cursor-based inline and block objects", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await expect(page.getByText("Продолжить конспект")).toHaveCount(0);
  await expect(page.locator(".new-note")).toHaveCount(0);
  await expect(page.locator("kbd")).toHaveCount(0);
  const first = page.locator(".continuous-editor > h2").first();
  await first.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" BEFORE ");
  await page
    .getByRole("button", { name: "Вставить формулу", exact: true })
    .click();
  await expect(page.getByLabel("Исходник формулы")).toBeVisible();
  await page.getByLabel("Исходник формулы").fill("a/b");
  await page.getByLabel("Исходник формулы").press("Enter");
  await expect(page.locator(".continuous-editor")).toBeFocused();
  await page.keyboard.type(" AFTER ");
  await expect(first).toContainText("AFTER");
  await expect(first.locator(".inline-object")).toHaveCount(1);
  await first.click();
  await page.keyboard.press("End");
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await expect(
    page.locator(".continuous-editor > .react-renderer").first(),
  ).toBeVisible();
  const after = await page
    .locator(".continuous-editor > *")
    .evaluateAll((nodes) =>
      nodes.map((n) => ({
        tag: n.tagName,
        text: n.textContent?.slice(0, 40),
        drawing: !!n.querySelector(".drawing-block"),
      })),
    );
  expect(after[1].drawing).toBe(true);
  await page.keyboard.type("После рисунка");
  await expect(page.locator(".continuous-editor")).toContainText(
    "После рисунка",
  );
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes[0].content),
    )
    .toContain("После рисунка");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toContainText(
    "После рисунка",
  );
  expect(errors).toEqual([]);
});
test("arbitrary zoom, Ctrl wheel and persisted preferences", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Масштаб документа")).toBeVisible();
  await page.getByLabel("Масштаб документа").fill("137");
  await expect(page.getByLabel("Процент масштаба")).toHaveValue("137");
  await page.locator(".editor-scroll").hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -90);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => +(await page.getByLabel("Процент масштаба").inputValue()))
    .toBeGreaterThan(137);
  const value = await page.getByLabel("Процент масштаба").inputValue();
  await expect
    .poll(async () => (await nativeApp(page)).preferences.zoom)
    .toBe(+value);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Процент масштаба")).toHaveValue(value);
});
test("nested folders and files: menus, rename, move, drag and deletion", async ({
  page,
}) => {
  const prompts: string[] = [];
  page.on("dialog", (d) => {
    prompts.push(d.message());
    void d.dismiss();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Добавить в библиотеку").click();
  await page.getByRole("menuitem", { name: "Новая папка" }).click();
  await expect(
    page.locator(".tree-row").filter({ hasText: "Без названия" }),
  ).toHaveCount(1);
  await page.getByLabel("Меню Без названия", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Переименовать" }).click();
  await page.getByLabel("Новое название").fill("Физика");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await page.getByLabel("Добавить потомка Физика", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Новая папка" }).click();
  await page.getByLabel("Меню Без названия", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Переименовать" }).click();
  await page.getByLabel("Новое название").fill("Семестр");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();
  await page.getByLabel("Добавить потомка Семестр", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Новая запись" }).click();
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  const state = await nativeApp(page);
  const w = state.workspace; // Await the native save before inspecting the moved tree.
  await expect
    .poll(async () => ((await nativeApp(page)).workspace.notes as any[]).length)
    .toBe(2);
  const source = page.locator(".tree-row").filter({
    has: page.getByRole("button", { name: "Меню Без названия", exact: true }),
  });
  const target = page.locator(".tree-row").filter({
    has: page.getByRole("button", { name: "Меню Идеи", exact: true }),
  });
  await source.dragTo(target);
  await expect
    .poll(async () => {
      const ws = (await nativeApp(page)).workspace;
      return ws.notes.find((n: any) => n.title === "Без названия")?.parentId;
    })
    .toBe(w.folders.find((f: any) => f.title === "Идеи").id);
  await page.getByLabel("Меню Физика", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Удалить" }).click();
  await page.getByRole("button", { name: "Удалить", exact: true }).click();
  await expect(page.getByLabel("Меню Физика", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Меню Семестр", { exact: true })).toHaveCount(0);
  expect(prompts).toEqual([]);
});
test("project menu creates, moves and reopens separate roots", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const original = (await nativeApp(page)).path;
  await page.getByLabel("Меню проекта").click();
  await page
    .getByRole("button", { name: "Создать проект…", exact: true })
    .click();
  await page.getByLabel("Имя проекта").fill("Другой проект");
  await page.getByRole("button", { name: "Выбрать расположение…" }).click();
  await expect(page.locator(".status-path")).toHaveText(
    "/projects/Другой проект",
  );
  await page.getByLabel("Добавить в библиотеку").click();
  await page.getByRole("menuitem", { name: "Новая запись" }).click();
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.evaluate(() =>
    sessionStorage.setItem("test.dialogPath", JSON.stringify("/moved")),
  );
  await page.getByLabel("Меню проекта").click();
  await page.getByRole("button", { name: "Переместить проект…" }).click();
  await expect(page.locator(".status-path")).toHaveText("/moved/Другой проект");
  await page.evaluate(
    (path) => sessionStorage.setItem("test.dialogPath", JSON.stringify(path)),
    original,
  );
  await page.getByLabel("Меню проекта").click();
  await page.getByRole("button", { name: "Открыть проект…" }).click();
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Гармонические колебания",
  );
});
test("object hotkeys can be changed in settings, without instructions on the document", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .getByRole("button", { name: "Настройки", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Горячие клавиши" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ctrl+Alt+2", exact: true }).click();
  await page.keyboard.press("Control+Alt+m");
  await page.getByRole("button", { name: "К документу" }).click();
  await page.locator(".continuous-editor").click();
  await page.keyboard.press("Control+Alt+m");
  await expect(page.getByLabel("Исходник формулы")).toBeVisible();
  await page.getByLabel("Исходник формулы").fill("sqrt(x)");
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(page.locator("kbd")).toHaveCount(0);
});
test("malformed import does not destroy current notes and export uses native dialog", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await setNativeFile(page, "/imports/workspace.json", '{"version":99}');
  await page.getByLabel("Действия с документом").click();
  await page.getByRole("button", { name: "Импорт записей из JSON" }).click();
  await expect(page.locator(".error-banner")).toContainText(
    "Неподдерживаемый формат",
  );
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Гармонические колебания",
  );
  // A concurrent successful autosave must not erase the import error.
  await expect(page.locator(".saved")).toContainText("Сохранено");
  await expect(page.locator(".error-banner")).toContainText(
    "Неподдерживаемый формат",
  );
  await page.getByRole("button", { name: "Экспорт проекта в JSON" }).click();
  await expect
    .poll(async () =>
      Object.keys(await nativeFiles(page)).some((p) =>
        p.startsWith("/exports/"),
      ),
    )
    .toBe(true);
});

test("a drawing is anchored under the current paragraph inside a list", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page.keyboard.type("First");
  await page
    .getByRole("button", { name: "Маркированный список", exact: true })
    .click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Second");
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const items = page.locator(".continuous-editor > ul > li");
  await expect(items).toHaveCount(2);
  await expect(items.nth(1).locator(".drawing-block")).toHaveCount(1);
  await expect(items.nth(0).locator(".drawing-block")).toHaveCount(0);
  await page.keyboard.type("Continue");
  await expect(items.nth(1)).toContainText("Continue");
});
