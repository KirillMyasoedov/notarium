import type { Locator } from "@playwright/test";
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
  await expect(
    page
      .locator(".topbar")
      .getByRole("button", { name: "Команды", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".topbar")
      .getByRole("button", { name: "Настройки", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".sidebar")
      .getByRole("button", { name: "Настройки", exact: true }),
  ).toBeVisible();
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
  await expect(page.getByLabel("Имя проекта")).toHaveCSS(
    "color",
    "rgb(17, 17, 17)",
  );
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
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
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

test("formatting toolbar stays above the document at every zoom", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const toolbar = page.getByRole("toolbar", { name: "Инструменты документа" });
  await expect(toolbar).toBeVisible();
  await expect(page.locator(".document .editor-tools")).toHaveCount(0);
  const original = (await toolbar.boundingBox())!;
  await page.getByLabel("Масштаб документа").fill("180");
  const scaled = (await toolbar.boundingBox())!;
  expect(scaled.height).toBe(original.height);
  expect(scaled.y).toBe(original.y);
  expect(scaled.y + scaled.height).toBeLessThan(
    (await page.locator(".document").boundingBox())!.y,
  );
  await page.locator(".editor-scroll").evaluate((el) => {
    el.scrollTop = 500;
  });
  expect((await toolbar.boundingBox())!.y).toBe(original.y);
});

test("heading menu applies all six sizes and restores ordinary paragraphs", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  const editor = page.locator(".continuous-editor");
  await editor.click();
  await page.keyboard.type("Heading");
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  let previous = Infinity;
  for (let level = 1; level <= 6; level++) {
    await page
      .getByRole("button", { name: "Стиль абзаца", exact: true })
      .click();
    await page
      .getByRole("menuitemradio", { name: `Заголовок ${level}`, exact: true })
      .click();
    const heading = editor.locator(`h${level}`);
    await expect(heading).toHaveText("Heading");
    await expect(heading).toHaveCSS("color", "rgb(0, 0, 0)");
    const size = await heading.evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    expect(size).toBeLessThan(previous);
    previous = size;
  }
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain('"level":6');
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(editor.locator("h6")).toHaveText("Heading");
  await editor.locator("h6").click();
  await page.getByRole("button", { name: "Стиль абзаца", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Обычный текст", exact: true })
    .click();
  await expect(editor.locator("p").first()).toHaveText("Heading");
});

test("text is black by default; palette, last color and custom color preserve selection", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  const editor = page.locator(".continuous-editor");
  await editor.click();
  await page.keyboard.type("Color me");
  await expect(editor).toContainText("Color me");
  await expect(editor).toHaveCSS("color", "rgb(0, 0, 0)");
  await editor.locator("p").first().click({ clickCount: 3 });
  expect(
    await page.evaluate(() => window.getSelection()?.toString().trim()),
  ).toBe("Color me");
  await page
    .getByRole("button", { name: "Выбрать цвет текста", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Красный", exact: true })
    .click();
  await expect(editor.locator("span[style]")).toHaveText("Color me");
  await expect(editor.locator("span[style]")).toHaveCSS(
    "color",
    "rgb(220, 38, 38)",
  );
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain("#dc2626");
  await expect
    .poll(async () => (await nativeApp(page)).preferences.lastTextColor)
    .toBe("#dc2626");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(editor.locator("span[style]")).toHaveCSS(
    "color",
    "rgb(220, 38, 38)",
  );
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия (2)",
  );
  await editor.click();
  await page.keyboard.type("Black again");
  await expect(editor).toContainText("Black again");
  await expect(editor.locator("p")).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(editor.locator("span[style]")).toHaveCount(0);
  await editor.locator("p").first().click({ clickCount: 3 });
  expect(
    await page.evaluate(() => window.getSelection()?.toString().trim()),
  ).toBe("Black again");
  await page
    .getByRole("button", { name: "Применить последний цвет", exact: true })
    .click();
  await expect(
    page.getByRole("menu", { name: "Цвет текста", exact: true }),
  ).toHaveCount(0);
  await expect(editor.locator("span[style]")).toHaveCSS(
    "color",
    "rgb(220, 38, 38)",
  );
  await page
    .getByRole("button", { name: "Выбрать цвет текста", exact: true })
    .click();
  await page.getByLabel("Другой цвет текста", { exact: true }).fill("#123456");
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await expect(editor.locator("span[style]")).toHaveCSS(
    "color",
    "rgb(18, 52, 86)",
  );
  await page
    .getByRole("button", { name: "Выбрать цвет текста", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", {
      name: "Автоматический (чёрный)",
      exact: true,
    })
    .click();
  await expect(editor.locator("span[style]")).toHaveCount(0);
  await expect(editor.locator("p")).toHaveCSS("color", "rgb(0, 0, 0)");
});

test("home after a deleted project has no error or document toolbar", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "test.app",
      JSON.stringify({
        workspace: null,
        path: null,
        preferences: { zoom: 100 },
      }),
    ),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("heading", { name: "Ваши записи — в вашей папке" }),
  ).toBeVisible();
  await expect(page.locator(".error-banner")).toHaveCount(0);
  await expect(
    page.getByRole("toolbar", { name: "Инструменты документа" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Создать проект", exact: true }),
  ).toBeEnabled();
});

test("checklist checkboxes align with their text and toggle independently", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  const editor = page.locator(".continuous-editor");
  await editor.click();
  await page.keyboard.type("point 1");
  await page.getByRole("button", { name: "Список задач", exact: true }).click();
  await editor.locator("li p").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("point 2");
  const items = editor.locator('ul[data-type="taskList"] > li');
  await expect(items).toHaveCount(2);
  for (const zoom of ["100", "150"]) {
    await page.getByLabel("Масштаб документа").fill(zoom);
    for (const item of await items.all()) {
      const checkbox = (await item
        .locator(":scope > label input")
        .boundingBox())!;
      const text = (await item.locator(":scope > div > p").boundingBox())!;
      expect(
        Math.abs(checkbox.y + checkbox.height / 2 - text.y - text.height / 2),
      ).toBeLessThan(1.5);
    }
  }
  await items.first().getByRole("checkbox").check();
  await expect(items.first().getByRole("checkbox")).toBeChecked();
  await expect(items.nth(1).getByRole("checkbox")).not.toBeChecked();
  await expect(items.first().locator("p")).toHaveText("point 1");
});

test("formula ghost completion waits for half a name and Tab accepts only the suggestion", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await page
    .getByRole("button", { name: "Вставить формулу", exact: true })
    .click();
  const input = page.getByLabel("Исходник формулы");
  await expect(input).toBeFocused();
  await expect(input).not.toHaveAttribute("list");
  await expect(page.locator("datalist")).toHaveCount(0);
  await expect(page.locator(".math-source-ghost")).toHaveCount(0);
  await input.fill("al");
  await expect(page.locator(".math-source-ghost")).toHaveCount(0);
  await input.press("End");
  await input.press("p");
  await expect(page.locator(".completion-suffix")).toHaveText("ha");
  await expect(page.locator(".completion-suffix")).toHaveCSS("opacity", "0.4");
  await expect(input).toHaveValue("alp");
  await input.press("Tab");
  await expect(input).toHaveValue("alpha");
  await expect(input).toBeFocused();
  await expect(page.locator(".math-source-ghost")).toHaveCount(0);
  await input.fill("y + alp");
  await expect(page.locator(".completion-suffix")).toHaveText("ha");
  await input.press("Escape");
  await expect(input).toBeFocused();
  await expect(page.locator(".math-source-ghost")).toHaveCount(0);
  await input.fill("y + bet");
  await input.press("Tab");
  await expect(input).toHaveValue("y + beta");
  await input.press("Enter");
  await expect(input).toHaveCount(0);
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes[0].content),
    )
    .toContain("y + beta");
});

test("formula completion can be disabled persistently without blocking normal Tab navigation", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page
    .locator(".sidebar")
    .getByRole("button", { name: "Настройки", exact: true })
    .click();
  const toggle = page.getByRole("checkbox", {
    name: "Дополнение названий в формулах",
    exact: true,
  });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect
    .poll(async () => (await nativeApp(page)).preferences.mathCompletion)
    .toBe(false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page
    .locator(".sidebar")
    .getByRole("button", { name: "Настройки", exact: true })
    .click();
  await expect(toggle).not.toBeChecked();
  await page.getByRole("button", { name: "К документу" }).click();
  await page
    .getByRole("button", { name: "Вставить формулу", exact: true })
    .click();
  const input = page.getByLabel("Исходник формулы");
  await input.fill("alp");
  await expect(page.locator(".math-source-ghost")).toHaveCount(0);
  await input.press("Tab");
  await expect(input).toHaveValue("alp");
  await expect(input).not.toBeFocused();
  await page.getByRole("button", { name: "Готово", exact: true }).click();
});

// Probe rendered vertex positions independently of stroke width and CTM math.
async function renderedDrawingVertices(shape: Locator) {
  return shape.evaluate((element) => {
    const svg = (element as SVGGraphicsElement).ownerSVGElement!;
    const points =
      element.tagName === "polyline"
        ? [
            (element as SVGPolylineElement).points.getItem(0),
            (element as SVGPolylineElement).points.getItem(
              (element as SVGPolylineElement).points.numberOfItems - 1,
            ),
          ]
        : (() => {
            const r = element as SVGRectElement;
            return [
              { x: r.x.baseVal.value, y: r.y.baseVal.value },
              {
                x: r.x.baseVal.value + r.width.baseVal.value,
                y: r.y.baseVal.value + r.height.baseVal.value,
              },
            ];
          })();
    return points.map((point) => {
      const marker = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "circle",
      );
      marker.setAttribute("cx", String(point.x));
      marker.setAttribute("cy", String(point.y));
      marker.setAttribute("r", ".1");
      svg.append(marker);
      const box = marker.getBoundingClientRect();
      marker.remove();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
  });
}

test("drawing strokes stay under the pointer across zoom, scrolling and viewport proportions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1800, height: 1200 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  await expect(
    page.getByRole("button", { name: "Курсор", exact: true, pressed: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  for (const [zoom, height] of [
    ["85", ""],
    ["100", ""],
    ["137", ""],
    ["200", ""],
    ["137", "400px"],
  ]) {
    await page.getByLabel("Масштаб документа").fill(zoom);
    await canvas.evaluate((svg, height) => {
      svg.style.height = height;
    }, height);
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    const start = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.35 };
    const finish = { x: box.x + box.width * 0.55, y: box.y + box.height * 0.6 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(finish.x, finish.y, { steps: 6 });
    await page.mouse.up();
    const stroke = canvas.locator("polyline").last();
    await expect(stroke).toBeVisible();
    const [drawnStart, drawnEnd] = await renderedDrawingVertices(stroke);
    expect(
      Math.abs(drawnStart.x - start.x),
      `start x at ${zoom}%, height ${height}`,
    ).toBeLessThan(1.5);
    expect(
      Math.abs(drawnStart.y - start.y),
      `start y at ${zoom}%, height ${height}`,
    ).toBeLessThan(1.5);
    expect(Math.abs(drawnEnd.x - finish.x)).toBeLessThan(1.5);
    expect(Math.abs(drawnEnd.y - finish.y)).toBeLessThan(1.5);
    await page.keyboard.press("Escape");
  }
});

test("figures and dragging share the drawing coordinate system", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1800, height: 1200 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await page.getByLabel("Масштаб документа").fill("150");
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.evaluate((svg) => {
    svg.style.height = "400px";
  });
  await canvas.hover();
  const box = (await canvas.boundingBox())!;
  const start = {
    x: Math.round(box.x + box.width * 0.25),
    y: Math.round(box.y + box.height * 0.3),
  };
  const end = {
    x: Math.round(box.x + box.width * 0.5),
    y: Math.round(box.y + box.height * 0.55),
  };
  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  const rect = canvas.locator("[data-drawing-shape] > rect");
  await expect(rect).toHaveCount(1);
  const before = (await rect.boundingBox())!;
  const [drawnStart, drawnEnd] = await renderedDrawingVertices(rect);
  expect(Math.abs(drawnStart.x - start.x)).toBeLessThan(1.5);
  expect(Math.abs(drawnStart.y - start.y)).toBeLessThan(1.5);
  expect(Math.abs(drawnEnd.x - end.x)).toBeLessThan(1.5);
  expect(Math.abs(drawnEnd.y - end.y)).toBeLessThan(1.5);
  await page.getByRole("button", { name: "Курсор", exact: true }).click();
  const center = {
    x: before.x + before.width / 2,
    y: before.y + before.height / 2,
  };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 80, center.y + 45, { steps: 5 });
  await page.mouse.up();
  const after = (await rect.boundingBox())!;
  expect(Math.abs(after.x - before.x - 80)).toBeLessThan(1.5);
  expect(Math.abs(after.y - before.y - 45)).toBeLessThan(1.5);
  expect(Math.abs(after.width - before.width)).toBeLessThan(1.5);
  expect(Math.abs(after.height - before.height)).toBeLessThan(1.5);
});

test("scaled pages reserve their visible dimensions and print without a transform", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const article = page.locator(".document");
  await expect(article).toBeVisible();
  for (const zoom of ["85", "130", "200"]) {
    await page.getByLabel("Масштаб документа").fill(zoom);
    await expect
      .poll(async () => {
        const paper = (await article.boundingBox())!,
          frame = (await page.locator(".document-scale").boundingBox())!;
        return Math.max(
          Math.abs(paper.width - frame.width),
          Math.abs(paper.height - frame.height),
        );
      })
      .toBeLessThan(2.1);
    expect(await article.evaluate((el) => getComputedStyle(el).zoom)).toBe("1");
  }
  await page.emulateMedia({ media: "print" });
  await expect(article).toHaveCSS("transform", "none");
  await expect(page.locator(".document-tools-host")).not.toBeVisible();
});

test("drawing text is entered in a dragged rectangle and drawing shortcuts undo one action at a time", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  await canvas.scrollIntoViewIfNeeded();
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + dx, box.y + y + dy, { steps: 6 });
    await page.mouse.up();
  };
  await drag(30, 30, 50, 25);
  await drag(30, 90, 50, 25);
  const strokes = canvas.locator("polyline");
  await expect(strokes).toHaveCount(2);
  await page.locator(".drawing-block").dispatchEvent("keydown", {
    key: "я",
    code: "KeyZ",
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  await expect(strokes).toHaveCount(1);

  await page.getByRole("button", { name: "Подпись", exact: true }).click();
  await drag(260, 145, -150, -90);
  const field = page.getByRole("textbox", { name: "Текст на рисунке" });
  await expect(field).toBeFocused();
  const rectangle = (await field.boundingBox())!;
  const bounds = (await canvas.boundingBox())!;
  expect(rectangle.x - bounds.x).toBeCloseTo(110, 0);
  expect(rectangle.width).toBeCloseTo(150, 0);
  const textOutline = canvas.locator(
    "[data-selection] > rect[stroke-dasharray]",
  );
  await expect(textOutline).toHaveCount(1);
  await expect(field).toHaveCSS("outline-style", "none");
  await field.fill("Первая строка\n".repeat(12));
  expect(
    await field.evaluate((input) => input.scrollHeight > input.clientHeight),
  ).toBe(true);
  await expect(textOutline).toHaveAttribute(
    "height",
    (await canvas
      .locator("foreignObject[data-text-draft]")
      .getAttribute("height")) ?? "",
  );
  await field.fill("Первая строка\nВторая строка");
  await field.press("Control+Home");
  await field.press("Delete");
  await expect(field).toHaveValue("ервая строка\nВторая строка");
  await field.fill("Первая строка\nВторая строка");
  const handle = (await canvas
    .locator('[data-resize-handle="1,1"]')
    .boundingBox())!;
  await drag(
    handle.x + handle.width / 2 - bounds.x,
    handle.y + handle.height / 2 - bounds.y,
    45,
    30,
  );
  expect((await field.boundingBox())!.width).toBeCloseTo(
    rectangle.width + 45,
    0,
  );
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Первая строка\nВторая строка");
  await page.getByLabel("Размер текста").selectOption("28");
  await expect(field).toHaveCSS("font-size", "28px");
  await expect(
    page.getByRole("button", { name: "Готово", exact: true }),
  ).toHaveCount(0);
  await field.press("Escape");
  await expect(
    canvas.locator("[data-selection], [data-text-draft]"),
  ).toHaveCount(0);
  const label = canvas.locator("foreignObject div");
  await expect(label).toHaveText("Первая строка\nВторая строка");
  await expect(label).toHaveCSS("font-size", "28px");
  await expect(label).toHaveCSS("color", "rgb(0, 0, 0)");
  await page.keyboard.press("Control+z");
  await expect(label).toHaveCount(0);
  await expect(strokes).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await expect(label).toHaveText("Первая строка\nВторая строка");
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain('"fontSize":28');
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(label).toHaveCSS("font-size", "28px");
  await canvas.hover();
  await page.getByRole("button", { name: "Подпись", exact: true }).click();
  await drag(305, 155, 140, 70);
  await field.fill("Подпись сохраняется по клику");
  const afterReload = (await canvas.boundingBox())!;
  await page.mouse.click(afterReload.x + 470, afterReload.y + 110);
  await expect(label.last()).toHaveText("Подпись сохраняется по клику");
  await expect(
    canvas.locator("[data-selection], [data-text-draft]"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Курсор", exact: true }).click();
  await label.last().dblclick();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Подпись сохраняется по клику");
  await expect(canvas.locator("[data-resize-handle]")).toHaveCount(8);
  await field.fill("Исправленная подпись");
  await field.press("Escape");
  await expect(label.last()).toHaveText("Исправленная подпись");
  await expect(canvas.locator("[data-resize-handle]")).toHaveCount(0);
  expect(dialogs).toEqual([]);
});

test("drawing controls keep a scrolled canvas in view", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.evaluate(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    const note = app.workspace.notes.find(
      (n: { id: string }) => n.id === app.workspace.activeId,
    );
    note.content = {
      type: "doc",
      content: [
        ...Array.from({ length: 60 }, (_, i) => ({
          type: "paragraph",
          content: [{ type: "text", text: `Строка ${i + 1}` }],
        })),
        {
          type: "drawingObject",
          attrs: { data: { id: "drawing", type: "drawing", shapes: [] } },
        },
        { type: "paragraph" },
      ],
    };
    app.preferences.zoom = 130;
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const scroll = page.locator(".editor-scroll");
  const canvas = page.getByLabel("Полотно для рисования");
  const select = page.getByRole("button", { name: "Курсор" });
  await canvas.click();
  await select.scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("button", { name: "Курсор", exact: true, pressed: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  // Keep the entire toolbar in view. Playwright scrolls even a partially
  // clipped icon into view before dispatching pointerdown.
  await scroll.evaluate((el) => {
    const toolbar = el.querySelector(".drawing-toolbar")!;
    el.scrollTop += toolbar.getBoundingClientRect().top -
      el.getBoundingClientRect().top - 12;
  });
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 70, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 140, box.y + 70, { steps: 6 });
  await page.mouse.up();
  await expect(canvas.locator("polyline")).toHaveCount(1);

  const before = await scroll.evaluate((el) => el.scrollTop);
  expect(before).toBeGreaterThan(500);
  // A real click on the SVG child used to enter ProseMirror's mouse handler.
  await select.locator("svg").click();
  await expect(select).toHaveClass(/active/);
  await expect(select).toBeFocused();
  expect(await scroll.evaluate((el) => el.scrollTop)).toBeCloseTo(before, 0);
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  await page.getByLabel("Толщина линии").fill("5");
  expect(await scroll.evaluate((el) => el.scrollTop)).toBeCloseTo(before, 0);
  await expect(canvas.locator("polyline")).toHaveCount(1);
});

test("eraser cuts gaps in thin strokes and undoes an entire pass together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await page.getByLabel("Масштаб документа").fill("130");
  await page.getByLabel("Полотно для рисования").hover();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  await page.getByLabel("Толщина линии").fill("1.5");
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const move = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y);
  async function drag(x: number, y: number, endX: number, endY: number) {
    await move(x, y);
    await page.mouse.down();
    await move(endX, endY);
    await page.mouse.up();
  }
  await drag(90, 45, 90, 135);
  await drag(150, 45, 150, 135);
  await drag(215, 45, 215, 135);
  const strokes = canvas.locator("[data-drawing-shape] > polyline");
  await expect(strokes).toHaveCount(3);
  await page.getByRole("button", { name: "Ластик", exact: true }).click();

  const size = page.getByRole("slider", { name: "Размер ластика" });
  await expect(size).toHaveValue("14");
  const cursor = canvas.locator("[data-eraser-cursor]");
  const gap = () =>
    strokes.evaluateAll((lines) => {
      const first = (lines[2] as SVGPolylineElement).points;
      const last = (lines[3] as SVGPolylineElement).points;
      return last.getItem(0).y - first.getItem(first.numberOfItems - 1).y;
    });
  await size.fill("8");
  await move(215, 90);
  await expect(cursor).toHaveAttribute("r", "4");
  await page.mouse.click(box.x + 215, box.y + 90);
  await expect(strokes).toHaveCount(4);
  const narrowGap = await gap();
  await page.keyboard.press("Control+z");
  await expect(strokes).toHaveCount(3);

  await size.fill("34");
  await move(215, 90);
  await expect(cursor).toHaveAttribute("r", "17");
  await page.mouse.click(box.x + 215, box.y + 90);
  await expect(strokes).toHaveCount(4);
  expect(await gap()).toBeGreaterThan(narrowGap + 20);
  await size.fill("14");
  // Cross the other two in one move.
  await drag(55, 90, 185, 90);
  await expect(strokes).toHaveCount(6);
  const fragments = await strokes.evaluateAll((lines) =>
    lines.map((line) => {
      const points = (line as SVGPolylineElement).points;
      return [points.getItem(0).y, points.getItem(points.numberOfItems - 1).y];
    }),
  );
  for (let i = 0; i < fragments.length; i += 2) {
    expect(fragments[i][1]).toBeLessThan(fragments[i + 1][0]);
    expect(fragments[i][0]).toBeLessThan(fragments[i][1]);
    expect(fragments[i + 1][0]).toBeLessThan(fragments[i + 1][1]);
  }
  await page.keyboard.press("Control+z");
  await expect(strokes).toHaveCount(4);
  await page.keyboard.press("Control+z");
  await expect(strokes).toHaveCount(3);
  await page.keyboard.press("Control+Shift+z");
  await expect(strokes).toHaveCount(4);
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  await expect(size).toHaveCount(0);
  await expect(cursor).toHaveCount(0);
});

test("the thickness slider sets new pencil strokes and figure outlines", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 980 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await expect
    .poll(async () => typeof (await nativeApp(page)).workspace.notes[0].content)
    .toBe("object");
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  await canvas.scrollIntoViewIfNeeded();
  const thickness = page.getByRole("slider", { name: "Толщина линии" });
  const cases = [
    { tool: "Карандаш", tag: "polyline", width: "0.5" },
    { tool: "Прямоугольник", tag: "rect", width: "6.5" },
    { tool: "Эллипс", tag: "ellipse", width: "13" },
    { tool: "Стрелка", tag: "line", width: "24" },
  ];
  for (const [index, { tool, tag, width }] of cases.entries()) {
    await page.getByRole("button", { name: tool, exact: true }).click();
    if (index === 0) await expect(thickness).toHaveValue("2.5");
    await thickness.fill(width);
    const box = (await canvas.boundingBox())!;
    const x = box.x + 45 + index * 110;
    await page.mouse.move(x, box.y + 45);
    await page.mouse.down();
    await page.mouse.move(x + 70, box.y + 110, { steps: 4 });
    await page.mouse.up();
    await expect(
      canvas.locator(`[data-drawing-shape] > ${tag}`),
    ).toHaveAttribute("stroke-width", width);
  }
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain('"width":24');
  await page.reload({ waitUntil: "domcontentloaded" });
  for (const { tag, width } of cases) {
    await expect(
      canvas.locator(`[data-drawing-shape] > ${tag}`),
    ).toHaveAttribute("stroke-width", width);
  }
});

test("figure erasure stays on the figure and the canvas zoom keeps pointer coordinates aligned", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 980 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  const surface = page.locator(".drawing-surface");
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + dx, box.y + y + dy, { steps: 6 });
    await page.mouse.up();
  };
  await canvas.scrollIntoViewIfNeeded();
  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await drag(90, 50, 180, 90);
  const figure = canvas.locator("[data-drawing-shape]");
  const outline = figure.locator(":scope > rect:not([data-selection])");
  await expect(outline).toHaveAttribute("fill", "none");
  await page.getByRole("button", { name: "Ластик", exact: true }).click();
  await drag(180, 30, 0, 40);
  await expect(figure).toHaveCount(1);
  await expect(outline).toHaveAttribute("mask", /^url\(#/);
  const mask = figure.locator("mask g");
  const cut = await mask.locator("polyline").getAttribute("points");
  expect(cut).toBeTruthy();
  const pixels = await canvas.evaluate(async (element) => {
    const svg = element.cloneNode(true) as SVGSVGElement;
    svg.setAttribute("width", "720");
    svg.setAttribute("height", "300");
    svg.querySelector("[data-eraser-cursor]")?.remove();
    const rect = svg.querySelector("[data-drawing-shape] > rect")!;
    const left = Number(rect.getAttribute("x"));
    const top = Number(rect.getAttribute("y"));
    const width = Number(rect.getAttribute("width"));
    const image = new Image();
    image.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await image.decode();
    const probe = document.createElement("canvas");
    probe.width = 720;
    probe.height = 300;
    const context = probe.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const alpha = (x: number) =>
      context.getImageData(Math.round(x), Math.round(top), 1, 1).data[3];
    return { intact: alpha(left + width / 4), erased: alpha(left + width / 2) };
  });
  expect(pixels.intact).toBeGreaterThan(200);
  expect(pixels.erased).toBe(0);

  await page.keyboard.press("Control+z");
  await expect(mask).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await expect(mask.locator("polyline")).toHaveAttribute("points", cut!);

  await page.getByRole("button", { name: "Курсор" }).click();
  const before = await mask.getAttribute("transform");
  await drag(220, 95, 40, 25);
  await expect(mask).not.toHaveAttribute("transform", before!);
  await expect(mask.locator("polyline")).toHaveAttribute("points", cut!);
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain('"erasures"');
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(mask.locator("polyline")).toHaveAttribute("points", cut!);
  await canvas.hover();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();

  const base = (await canvas.boundingBox())!;
  const anchor = {
    x: base.x + base.width * 0.63,
    y: base.y + base.height * 0.38,
  };
  const visible = async () =>
    (await canvas.getAttribute("viewBox"))!.split(" ").map(Number);
  const [x, y, width, height] = await visible();
  const world = { x: x + width * 0.63, y: y + height * 0.38 };
  const zoomAtAnchor = async (delta: number) => {
    await page.mouse.move(anchor.x, anchor.y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, delta);
    await page.keyboard.up("Control");
  };
  const expectAnchor = async () => {
    const [x, y, width, height] = await visible();
    const box = (await canvas.boundingBox())!;
    expect(
      Math.abs(box.x + ((world.x - x) * box.width) / width - anchor.x),
    ).toBeLessThan(1.5);
    expect(
      Math.abs(box.y + ((world.y - y) * box.height) / height - anchor.y),
    ).toBeLessThan(1.5);
  };
  await zoomAtAnchor(-Math.log(2) / 0.0015);
  await expect
    .poll(async () => (await visible())[2])
    .toBeLessThan(width * 0.51);
  await expectAnchor();
  await zoomAtAnchor(Math.log(2 / 0.5) / 0.0015);
  await expect
    .poll(async () => (await visible())[2])
    .toBeGreaterThan(width * 1.9);
  await expectAnchor();
  const reduced = (await canvas.boundingBox())!;
  const window = (await surface.boundingBox())!;
  expect(Math.abs(reduced.width - window.width)).toBeLessThan(2);
  expect(Math.abs(reduced.height - window.height)).toBeLessThan(2);
  const [visibleX] = await visible();
  expect(visibleX).toBeLessThan(0);

  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await drag(15, 20, 42, 38);
  const outsideOldBounds = canvas.locator("[data-drawing-shape] > rect").last();
  expect(Number(await outsideOldBounds.getAttribute("x"))).toBeLessThan(0);
  await page.getByRole("button", { name: "Выделение", exact: true }).click();
  await drag(66, 70, -58, -59);
  await expect(canvas.locator(".selected-shape")).toHaveCount(1);
  await expect(canvas.locator(".selected-shape > rect")).toHaveAttribute(
    "x",
    (await outsideOldBounds.getAttribute("x"))!,
  );
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();

  await zoomAtAnchor(-Math.log(2 / 0.5) / 0.0015);
  await expect
    .poll(async () => (await visible())[2])
    .toBeLessThan(width * 0.52);
  await expect(page.getByLabel("Масштаб документа")).toHaveValue("100");
  await surface.locator(".drawing-scroll").evaluate((el) => {
    el.scrollLeft = 120;
    el.scrollTop = 55;
  });
  const bounds = (await surface.boundingBox())!;
  const from = { x: bounds.x + 70, y: bounds.y + 55 };
  const to = { x: bounds.x + 150, y: bounds.y + 110 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  const stroke = canvas.locator("[data-drawing-shape] > polyline");
  await expect(stroke).toHaveCount(1);
  const [start, end] = await renderedDrawingVertices(stroke);
  expect(Math.abs(start.x - from.x)).toBeLessThan(1.5);
  expect(Math.abs(start.y - from.y)).toBeLessThan(1.5);
  expect(Math.abs(end.x - to.x)).toBeLessThan(1.5);
  expect(Math.abs(end.y - to.y)).toBeLessThan(1.5);
});

test("selection resizes a rectangle, straight lines have endpoints, and arrowheads match their stroke", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 980 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  await canvas.scrollIntoViewIfNeeded();
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  const drawAt = async (x: number, y: number, dx: number, dy: number) => {
    const box = (await canvas.boundingBox())!;
    await drag(box.x + x, box.y + y, dx, dy);
  };
  const dragHandle = async (name: string, dx: number, dy: number) => {
    const handle = (await canvas
      .locator(`[data-resize-handle="${name}"]`)
      .boundingBox())!;
    await drag(
      handle.x + handle.width / 2,
      handle.y + handle.height / 2,
      dx,
      dy,
    );
  };
  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await drawAt(80, 55, 100, 60);
  const rect = canvas.locator("[data-drawing-shape] > rect");
  await expect(rect).toHaveAttribute("stroke", "#000000");
  await expect(canvas.locator("[data-resize-handle]")).toHaveCount(8);
  const original = Number(await rect.getAttribute("width"));
  const oldHeight = Number(await rect.getAttribute("height"));
  await dragHandle("1,1", 65, 20);
  expect(Number(await rect.getAttribute("width"))).toBeGreaterThan(
    original + 40,
  );
  expect(Number(await rect.getAttribute("height"))).toBeGreaterThan(
    oldHeight + 10,
  );
  await dragHandle("-1,0", 25, 0);
  expect(Number(await rect.getAttribute("width"))).toBeLessThan(original + 55);
  await page.keyboard.press("Control+z");
  expect(Number(await rect.getAttribute("width"))).toBeGreaterThan(
    original + 55,
  );

  await page.keyboard.press("Escape");
  await expect(canvas.locator("[data-resize-handle]")).toHaveCount(0);
  await expect(rect).toHaveCount(1);

  await page.getByRole("button", { name: "Линия", exact: true }).click();
  await drawAt(300, 58, 110, 0);
  const line = canvas.locator("[data-drawing-shape] > line").first();
  await expect(line).toHaveAttribute("stroke", "#000000");
  await expect(line).not.toHaveAttribute("marker-end");
  await page.getByRole("button", { name: "Курсор", exact: true }).click();
  const lineCanvas = (await canvas.boundingBox())!;
  await page.mouse.click(lineCanvas.x + 355, lineCanvas.y + 58);
  const start = await line.getAttribute("y1");
  await dragHandle("endpoint-1", 0, 40);
  await expect(line).not.toHaveAttribute("y2", start!);

  await page.getByRole("button", { name: "Стрелка", exact: true }).click();
  await page.locator('.swatch[title="#db6075"]').click();
  await drawAt(300, 145, 110, 40);
  const arrow = canvas.locator("[data-drawing-shape] > line").last();
  await expect(arrow).toHaveAttribute("stroke", "#db6075");
  const marker = await arrow.getAttribute("marker-end");
  const headId = marker!.slice(5, -1);
  await expect(canvas.locator(`marker[id="${headId}"] path`)).toHaveAttribute(
    "fill",
    "#db6075",
  );
});

test("drawing marquee selects, moves and deletes enclosed objects as a group", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 980 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.hover();
  await canvas.scrollIntoViewIfNeeded();
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.move(box.x + x + dx, box.y + y + dy, { steps: 6 });
    await page.mouse.up();
  };
  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await drag(70, 55, 60, 55);
  await drag(190, 60, 65, 50);
  await drag(280, 65, 65, 55);
  await drag(430, 180, 0, 0);
  const shapes = canvas.locator("[data-drawing-shape]");
  await expect(shapes).toHaveCount(3);
  const selected = canvas.locator(".selected-shape");
  await expect(selected).toHaveCount(0);
  const cursor = page.getByRole("button", { name: "Курсор", exact: true });
  const marquee = page.getByRole("button", { name: "Выделение", exact: true });
  await cursor.click();
  await drag(310, 135, -270, -95);
  await expect(selected).toHaveCount(0);
  await marquee.click();
  await drag(310, 135, -270, -95);
  await expect(selected).toHaveCount(2);
  const coordinates = async () => {
    const rectangles = await canvas
      .locator("[data-drawing-shape] > rect")
      .all();
    return Promise.all(
      rectangles.map(async (rect) => Number(await rect.getAttribute("x"))),
    );
  };
  const initial = await coordinates();
  const handles = canvas.locator("[data-resize-handle]");
  await expect(handles).toHaveCount(16);
  const handle = canvas.locator('[data-resize-handle="1,1"]').first();
  const handleBox = (await handle.boundingBox())!;
  const canvasBox = (await canvas.boundingBox())!;
  const rectangles = shapes.locator(":scope > rect");
  const initialWidth = Number(await rectangles.first().getAttribute("width"));
  const otherWidth = await rectangles.nth(1).getAttribute("width");
  await drag(
    handleBox.x + handleBox.width / 2 - canvasBox.x,
    handleBox.y + handleBox.height / 2 - canvasBox.y,
    28,
    18,
  );
  expect(
    Number(await rectangles.first().getAttribute("width")),
  ).toBeGreaterThan(initialWidth);
  await expect(rectangles.nth(1)).toHaveAttribute("width", otherWidth!);
  await expect(marquee).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(rectangles.first()).toHaveAttribute(
    "width",
    String(initialWidth),
  );
  await cursor.click();
  await expect(handles).toHaveCount(16);
  await drag(100, 80, 45, 50);
  const moved = await coordinates();
  expect(moved[0] - initial[0]).toBeGreaterThan(30);
  expect(moved[1] - initial[1]).toBeCloseTo(moved[0] - initial[0]);
  expect(moved[2]).toBe(initial[2]);
  await page.keyboard.press("Control+z");
  expect(await coordinates()).toEqual(initial);
  await page.keyboard.press("Escape");
  await expect(selected).toHaveCount(0);
  await page.keyboard.press("Delete");
  await expect(shapes).toHaveCount(3);
  await marquee.click();
  await drag(310, 135, -270, -95);
  await expect(selected).toHaveCount(2);
  await page.keyboard.press("Delete");
  await expect(shapes).toHaveCount(1);
  expect(await coordinates()).toEqual([initial[2]]);
  await page.keyboard.press("Control+z");
  await expect(shapes).toHaveCount(3);
  expect(await coordinates()).toEqual(initial);
});

test("drawing block resizes by its outer border with the toolbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await expect
    .poll(async () => typeof (await nativeApp(page)).workspace.notes[0].content)
    .toBe("object");
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await page.getByLabel("Полотно для рисования").hover();
  const block = page.locator(".drawing-block");
  const canvas = block.getByLabel("Полотно для рисования");
  const toolbar = block.locator(".drawing-toolbar");
  await expect(
    block.locator(".drawing-frame > [data-drawing-edge]"),
  ).toHaveCount(8);
  await expect(
    page.getByRole("button", { name: "Курсор", exact: true, pressed: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await canvas.scrollIntoViewIfNeeded();
  const initial = (await canvas.boundingBox())!;
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  await drag(initial.x + 150, initial.y + 110, 75, 65);
  const object = canvas.locator("[data-drawing-shape] > rect");
  await expect(object).toHaveCount(1);
  await page.keyboard.press("Escape");
  const original = (await object.boundingBox())!;
  const size = async () =>
    (await canvas.getAttribute("viewBox"))!.split(" ").map(Number);
  const dragEdge = async (edge: string, dx: number, dy: number) => {
    const target = block.locator(
      `.drawing-frame > [data-drawing-edge="${edge}"]`,
    );
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    await drag(box.x + box.width / 2, box.y + box.height / 2, dx, dy);
  };
  // The initial canvas fills the writing area. Make room for a horizontal expansion.
  await dragEdge("right", -90, 0);
  const initialBlock = (await block.boundingBox())!;
  const initialToolbar = (await toolbar.boundingBox())!;
  await dragEdge("bottom-right", 60, 75);
  const expandedBlock = (await block.boundingBox())!;
  expect(Math.abs(expandedBlock.width - initialBlock.width - 60)).toBeLessThan(
    2,
  );
  expect(
    Math.abs(expandedBlock.height - initialBlock.height - 75),
  ).toBeLessThan(2);
  expect((await toolbar.boundingBox())!.width).toBeGreaterThan(
    initialToolbar.width,
  );
  const enlarged = await size();
  expect(enlarged[2]).toBeGreaterThan(665);
  expect(enlarged[3]).toBeGreaterThan(300);
  await dragEdge("top-left", 50, 40);
  const resized = await size();
  expect(resized[0]).toBeGreaterThan(0);
  expect(resized[1]).toBeGreaterThan(0);
  expect(resized[0] + resized[2]).toBe(enlarged[2]);
  expect(resized[1] + resized[3]).toBe(enlarged[3]);
  const resizedBlock = (await block.boundingBox())!;
  expect(Math.abs(expandedBlock.width - resizedBlock.width - 50)).toBeLessThan(
    2,
  );
  expect(
    Math.abs(expandedBlock.height - resizedBlock.height - 40),
  ).toBeLessThan(2);
  for (const section of [toolbar, canvas]) {
    const bounds = (await section.boundingBox())!;
    expect(Math.abs(bounds.x - resizedBlock.x)).toBeLessThan(2);
    expect(Math.abs(bounds.width - resizedBlock.width)).toBeLessThan(3);
  }
  const after = (await object.boundingBox())!;
  expect(Math.abs(after.width - original.width)).toBeLessThan(1.5);
  expect(Math.abs(after.height - original.height)).toBeLessThan(1.5);
  await page.keyboard.press("Control+z");
  expect(await size()).toEqual(enlarged);
  await page.keyboard.press("Control+Shift+z");
  expect(await size()).toEqual(resized);
  await expect
    .poll(async () =>
      JSON.stringify((await nativeApp(page)).workspace.notes.at(-1).content),
    )
    .toContain(
      JSON.stringify({
        x: resized[0],
        y: resized[1],
        width: resized[2],
        height: resized[3],
      }),
    );
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(object).toHaveCount(1);
  // The frame is persisted, but the reopened view fits the saved rectangle.
  const reopened = (await block.boundingBox())!;
  expect(reopened.width).toBeCloseTo(resizedBlock.width, 0);
  expect(reopened.height).toBeCloseTo(resizedBlock.height, 0);
  const fitted = (await canvas.boundingBox())!;
  const centered = (await object.boundingBox())!;
  expect(
    Math.abs(centered.x + centered.width / 2 - fitted.x - fitted.width / 2),
  ).toBeLessThan(1);
  expect(
    Math.abs(centered.y + centered.height / 2 - fitted.y - fitted.height / 2),
  ).toBeLessThan(1);
  expect(centered.height / fitted.height).toBeGreaterThan(0.8);
  expect(centered.height / fitted.height).toBeLessThan(0.91);
  expect((await size())[2]).toBeLessThan(resized[2]);
});

test("drawing window follows the pointer until it reaches nearby text and fits controls when narrow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await expect
    .poll(async () => typeof (await nativeApp(page)).workspace.notes[0].content)
    .toBe("object");
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    const note = app.workspace.notes.find(
      (n: { id: string }) => n.id === app.workspace.activeId,
    );
    note.content = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Текст перед рисунком" }],
        },
        { type: "paragraph" },
        {
          type: "drawingObject",
          attrs: {
            data: {
              type: "drawing",
              id: "drag-test",
              shapes: [],
              canvasBounds: { x: 0, y: 0, width: 160, height: 115 },
            },
          },
        },
        ...Array.from({ length: 5 }, () => ({ type: "paragraph" })),
        {
          type: "paragraph",
          content: [{ type: "text", text: "Текст после рисунка" }],
        },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const window = page.locator(".drawing-block");
  const caption = window.locator(".drawing-caption");
  await window.hover();
  await page.getByRole("button", { name: "Карандаш", exact: true }).click();
  await expect(
    page.getByRole("slider", { name: "Масштаб холста" }),
  ).toHaveCount(0);
  const thickness = page.getByRole("slider", { name: "Толщина линии" });
  const withinWindow = await thickness.evaluate((input) => {
    const bounds = input.closest(".drawing-block")!.getBoundingClientRect();
    const label = input.closest("label")!;
    return [label, ...label.children].every((element) => {
      const field = element.getBoundingClientRect();
      return field.left >= bounds.left && field.right <= bounds.right;
    });
  });
  expect(withinWindow).toBe(true);
  await thickness.fill("5");
  await expect(thickness).toHaveValue("5");

  const above = page.getByText("Текст перед рисунком", { exact: true });
  const below = page.getByText("Текст после рисунка", { exact: true });
  await caption.scrollIntoViewIfNeeded();
  const start = (await window.boundingBox())!;
  const lower = (await below.boundingBox())!.y;
  const drag = async (dx: number, dy: number) => {
    const bar = (await caption.boundingBox())!;
    await page.mouse.move(bar.x + 25, bar.y + bar.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + 25 + dx, bar.y + bar.height / 2 + dy, {
      steps: 6,
    });
    await page.mouse.up();
  };
  await drag(90, 260);
  const moved = (await window.boundingBox())!;
  expect(moved.x - start.x).toBeCloseTo(90, 0);
  expect(moved.y).toBeGreaterThan(start.y);
  expect(lower - moved.y - moved.height).toBeGreaterThanOrEqual(1.9);
  expect(lower - moved.y - moved.height).toBeLessThan(12);
  expect((await below.boundingBox())!.y).toBeCloseTo(lower, 0);
  await drag(0, -300);
  const upper = (await above.boundingBox())!;
  const gap = (await window.boundingBox())!.y - upper.y - upper.height;
  expect(gap).toBeGreaterThanOrEqual(1.9);
  expect(gap).toBeLessThan(12);

  await page.keyboard.press("Control+z");
  const undone = (await window.boundingBox())!;
  expect(undone.y).toBeCloseTo(moved.y, 0);
  expect(undone.x).toBeCloseTo(moved.x, 0);
  // Leave the drawing to expose the insertion area under its floating toolbar.
  await page.getByLabel("Название документа").click();
  await expect(window.locator(".drawing-header")).toBeHidden();
  await page.mouse.click(start.x + 25, start.y + 25);
  await page
    .getByRole("button", { name: "Вставить формулу", exact: true })
    .click();
  await expect(page.locator(".node-mathObject")).toHaveCount(1);
  expect(
    await window.evaluate((element) => {
      const formula = element
        .closest(".continuous-editor")!
        .querySelector(".node-mathObject")!;
      return Boolean(
        formula.compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  ).toBe(true);
  await expect
    .poll(async () => (await window.boundingBox())!.y)
    .toBeCloseTo(moved.y, 0);
});

test("visual math loads on demand and oversized images report an inline error", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("Функции графика").first()).toBeVisible();
  await page.locator(".inline-formula-button").first().click();
  await page.getByRole("button", { name: "Визуальный ввод" }).click();
  await expect(page.locator(".mathlive-host math-field")).toBeVisible();
  await page.getByRole("button", { name: "К исходнику" }).click();
  await expect(page.getByLabel("Исходник формулы")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "large.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(4 * 1024 * 1024 + 1),
  });
  await expect(page.locator(".error-banner")).toContainText("4 МБ");
  expect(dialogs).toEqual([]);
});

test("drawing header follows hover and activation without moving the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1500, height: 1100 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect
    .poll(async () => typeof (await nativeApp(page)).workspace.notes[0].content)
    .toBe("object");
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    const drawing = (id: string) => ({
      type: "drawingObject",
      attrs: {
        data: {
          id,
          type: "drawing",
          shapes: [],
          canvasBounds: { x: 0, y: 0, width: 650, height: 170 },
        },
      },
    });
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        drawing("first"),
        {
          type: "paragraph",
          content: [{ type: "text", text: "Между рисунками" }],
        },
        drawing("second"),
        { type: "paragraph" },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.mouse.move(5, 5);
  await page.reload({ waitUntil: "domcontentloaded" });
  const [first, second] = [
    page.locator(".drawing-block").first(),
    page.locator(".drawing-block").last(),
  ];
  await expect(page.locator(".drawing-block")).toHaveCount(2);
  const header = first.locator(".drawing-header");
  const other = second.locator(".drawing-header");
  const canvas = first.locator("svg.drawing-canvas");
  const title = page.getByLabel("Название документа");
  const paper = await page
    .locator(".document")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  await expect(first.locator(".drawing-frame")).toHaveCSS(
    "background-color",
    paper,
  );
  await expect(header).toBeHidden();
  await expect(other).toBeHidden();
  const start = await canvas.boundingBox();
  const next = await second.boundingBox();
  await canvas.hover();
  await expect(header).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(start);
  expect(await second.boundingBox()).toEqual(next);
  await title.hover();
  await expect(header).toBeHidden();
  await canvas.click();
  await title.hover();
  await expect(header).toBeVisible();
  await title.click();
  await expect(header).toBeHidden();
  await canvas.hover();
  await first
    .getByRole("button", { name: "Прямоугольник", exact: true })
    .click();
  await title.hover();
  await expect(header).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 25, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect(first.locator("[data-resize-handle]")).toHaveCount(8);
  await second.locator(".drawing-canvas").click();
  await expect(header).toBeHidden();
  await expect(first.locator("[data-resize-handle]")).toHaveCount(0);
  await expect(other).toBeVisible();
  await title.click();
  await expect(other).toBeHidden();
  await canvas.hover();
  await first.getByRole("button", { name: "Подпись", exact: true }).click();
  await page.mouse.move(box.x + 150, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 350, box.y + 100, { steps: 4 });
  await page.mouse.up();
  await first.getByLabel("Текст на рисунке").fill("Тест");
  await title.click();
  await expect(header).toBeHidden();
  await expect(first.locator("foreignObject div")).toHaveText("Тест");
  expect(await canvas.boundingBox()).toEqual(start);
});

test("drawing caption persists below the canvas and can be renamed and cleared", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const drawing = page.locator(".drawing-block").first();
  const canvas = drawing.locator("svg.drawing-canvas");
  const field = drawing.getByRole("textbox", { name: "Название рисунка" });
  const caption = drawing.locator("button.drawing-title");
  const savedDocument = async () =>
    JSON.stringify((await nativeApp(page)).workspace.notes[0].content);

  await canvas.hover();
  await expect(caption).toHaveCount(0);
  await expect(drawing.getByTitle("Название рисунка")).toHaveCount(0);
  await expect(field).toBeHidden();
  await canvas.click();
  await expect(field).toHaveAttribute("placeholder", "Добавить название");
  const frame = drawing.locator(".drawing-frame");
  const box = (await frame.boundingBox())!;
  expect((await field.boundingBox())!.y).toBeGreaterThanOrEqual(
    box.y + box.height - 0.1,
  );
  await field.click();
  await expect(field).toBeFocused();
  await field.fill("Пружинный маятник");
  await field.press("Enter");
  await expect(caption).toHaveText("Пружинный маятник");
  expect((await caption.boundingBox())!.y).toBeGreaterThanOrEqual(
    box.y + box.height - 0.1,
  );
  await caption.click();
  await field.fill("Схема маятника");
  await page.getByLabel("Название документа").click();
  await expect(caption).toHaveText("Схема маятника");
  await expect.poll(savedDocument).toContain("Схема маятника");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(caption).toHaveText("Схема маятника");
  await caption.click();
  await field.fill("");
  await field.press("Enter");
  await expect(caption).toHaveCount(0);
  await expect(field).toBeVisible();
  await page.getByLabel("Название документа").click();
  await expect(field).toBeHidden();
  await expect.poll(savedDocument).not.toContain("Схема маятника");
  await expect(canvas).toBeVisible();
});
