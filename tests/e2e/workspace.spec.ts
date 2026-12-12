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
  await canvas.scrollIntoViewIfNeeded();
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
  const rect = canvas.locator("g > rect:not([data-selection])");
  await expect(rect).toHaveCount(1);
  const before = (await rect.boundingBox())!;
  const [drawnStart, drawnEnd] = await renderedDrawingVertices(rect);
  expect(Math.abs(drawnStart.x - start.x)).toBeLessThan(1.5);
  expect(Math.abs(drawnStart.y - start.y)).toBeLessThan(1.5);
  expect(Math.abs(drawnEnd.x - end.x)).toBeLessThan(1.5);
  expect(Math.abs(drawnEnd.y - end.y)).toBeLessThan(1.5);
  await page
    .getByRole("button", { name: "Выбрать и переместить", exact: true })
    .click();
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
  await field.fill("Первая строка\nВторая строка");
  await page.getByLabel("Размер текста").selectOption("28");
  await expect(field).toHaveCSS("font-size", "28px");
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  const label = canvas.locator("foreignObject div");
  await expect(label).toHaveText("Первая строка\nВторая строка");
  await expect(label).toHaveCSS("font-size", "28px");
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
  const select = page.getByRole("button", { name: "Выбрать и переместить" });
  await select.scrollIntoViewIfNeeded();
  await scroll.evaluate((el) => {
    el.scrollTop += 35;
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
  await page.keyboard.press("Control+n");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Без названия",
  );
  await page.locator(".continuous-editor").click();
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  const canvas = page.getByLabel("Полотно для рисования");
  await canvas.scrollIntoViewIfNeeded();
  const thickness = page.getByRole("slider", { name: "Толщина линии" });
  await expect(thickness).toHaveValue("2.5");
  const cases = [
    { tool: "Карандаш", tag: "polyline", width: "0.5" },
    { tool: "Прямоугольник", tag: "rect", width: "6.5" },
    { tool: "Эллипс", tag: "ellipse", width: "13" },
    { tool: "Стрелка", tag: "line", width: "24" },
  ];
  for (const [index, { tool, tag, width }] of cases.entries()) {
    await page.getByRole("button", { name: tool, exact: true }).click();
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
