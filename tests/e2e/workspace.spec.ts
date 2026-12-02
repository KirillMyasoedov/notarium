import { test, expect, nativeFiles, setNativeFile } from "./fixtures";
test("lecture workflow: edit, save, reopen, search, link, draw, undo and export", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Гармонические колебания",
  );
  await page.screenshot({
    path: "test-results/notarium-initial.png",
    fullPage: true,
  });
  await page.getByLabel("Название документа").fill("Лекция 1 — механика");
  await page.locator(".prose").first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Новый абзац лекции.");
  await expect(page.getByText("Все изменения сохранены")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Лекция 1 — механика",
  );
  await expect(page.locator(".prose").first()).toContainText(
    "Новый абзац лекции",
  );
  await page
    .getByRole("button", { name: "Новая запись", exact: false })
    .first()
    .click();
  await page.getByLabel("Название документа").fill("Следующая лекция");
  await page.getByRole("button", { name: "Связать с записью" }).click();
  await page.locator(".link-list button").first().click();
  await page.locator('a[href^="notarium:"]').click();
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Лекция 1 — механика",
  );
  await expect(page.locator(".backlinks")).toContainText("Следующая лекция");
  await page.getByLabel("Поиск по документам").fill("Новый абзац");
  await expect(page.locator(".note-tree .note-row")).toHaveCount(1);
  await page.getByLabel("Поиск по документам").fill("");
  await page.getByRole("button", { name: "Формула", exact: true }).click();
  const input = page.getByLabel("Исходник формулы").last();
  await input.fill("matrix_2,2");
  await page.getByLabel("Ячейка 1, 1").fill("a/b");
  await input.fill("matrix_3,3");
  await expect(page.getByLabel("Ячейка 1, 1")).toHaveValue("a/b");
  await page
    .getByRole("button", { name: "Визуальный ввод", exact: true })
    .last()
    .click();
  await expect(page.locator("math-field")).toBeVisible();
  await page.getByRole("button", { name: "К исходнику" }).click();
  await page.getByRole("button", { name: "Рисунок", exact: true }).click();
  const canvas = page.getByLabel("Полотно для рисования").last();
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  if (!rect) throw new Error("Canvas missing");
  await page.mouse.move(rect.x + 30, rect.y + 30);
  await page.mouse.down();
  await page.mouse.move(rect.x + 100, rect.y + 100, { steps: 10 });
  await page.mouse.up();
  await expect(canvas.locator("polyline")).toHaveCount(1);
  await page.getByTitle("Отменить изменение документа · Ctrl+Alt+Z").click();
  await expect(canvas.locator("polyline")).toHaveCount(0);
  await page.getByTitle("Повторить изменение документа").click();
  await expect(canvas.locator("polyline")).toHaveCount(1);
  await page.getByTitle("Действия с документом").click();
  await page
    .getByRole("button", { name: "Экспорт пространства", exact: true })
    .click();
  await expect
    .poll(async () =>
      Object.keys(await nativeFiles(page)).some(
        (p) => p.startsWith("/exports/") && p.endsWith(".notarium.json"),
      ),
    )
    .toBe(true);
  await page.screenshot({ path: "test-results/notarium.png", fullPage: true });
  expect(errors).toEqual([]);
});
test("malformed import does not destroy current notes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await setNativeFile(page, "/imports/workspace.json", '{"version":99}');
  await page.getByTitle("Действия с документом").click();
  await page.getByRole("button", { name: "Открыть файл пространства" }).click();
  await expect(page.locator(".error-banner")).toContainText(
    "Не удалось импортировать",
  );
  await expect(page.getByLabel("Название документа")).toHaveValue(
    "Гармонические колебания",
  );
});

test("keyboard commands, local image and plot validation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Название документа")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+Alt+2");
  await page.getByLabel("Исходник формулы").last().fill("sqrt_3(x) + alpha");
  await expect(
    page.locator(".math-preview").last().locator(".katex-error"),
  ).toHaveCount(0);
  await page
    .locator(".text-block input[type=file]")
    .first()
    .setInputFiles({
      name: "dot.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
  await expect(page.locator(".prose img")).toHaveCount(1);
  await page.getByLabel("Функции графика").fill("bad(x)");
  await expect(page.locator(".plot-block .error")).toContainText("Неизвестная");
  await page.getByLabel("Функции графика").fill("sin(x); x^2");
  await expect(page.locator(".plot-legend span")).toHaveCount(2);
  await expect(page.locator(".plot-block .error")).toHaveCount(0);
});
