import { test, expect } from "./fixtures";

test("long note reuses measured lines and shows a translucent moving paragraph", async ({
  page,
}) => {
  const { text, frames } = await prepareNote(page);
  const metrics = await page.evaluateHandle(() => {
    const stats = { ranges: 0, added: 0, rects: 0 };
    const range = Range.prototype.getClientRects;
    Range.prototype.getClientRects = function () {
      stats.ranges++;
      return range.call(this);
    };
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      stats.rects++;
      return rect.call(this);
    };
    new MutationObserver((list) => {
      for (const r of list) stats.added += r.addedNodes.length;
    }).observe(document.querySelector(".layout-guides")!, { childList: true });
    return stats;
  });
  await page.keyboard.type("X");
  await frames();
  const typed = await metrics.jsonValue();
  const start = (await text.boundingBox())!;
  await page.mouse.move(1, 1);
  await text.hover();
  const grip = page.locator(".text-grip");
  await grip.hover();
  const box = (await grip.boundingBox())!;
  await metrics.evaluate((stats) => {
    stats.rects = stats.ranges = stats.added = 0;
  });
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, {
    steps: 10,
  });
  await frames();
  const moving = await text.evaluate((el) => ({
    x: el.getBoundingClientRect().x,
    opacity: Number(getComputedStyle(el).opacity),
  }));
  console.log({ typed, drag: await metrics.jsonValue(), moving });
  await page.mouse.up();
  await expect(text).toHaveCSS("opacity", "1");
  await expect(text).toHaveText("Строка 0X");
  expect(moving.x - start.x).toBeCloseTo(160, 0);
  expect(moving.opacity).toBeGreaterThan(0.4);
  expect(moving.opacity).toBeLessThan(1);
  expect(typed.ranges).toBeLessThan(40);
  expect(typed.added).toBeLessThan(10);
});

async function prepareNote(page: import("@playwright/test").Page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    app.workspace.notes[0].content = {
      type: "doc",
      content: Array.from({ length: 200 }, (_, i) => ({
        type: "paragraph",
        attrs: { placement: { x: 16, y: 48 + i * 40 } },
        content: [{ type: "text", text: "Строка " + i }],
      })),
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
    sessionStorage.setItem(
      "test.guides",
      JSON.stringify({ showGrid: true, showObjectBounds: true }),
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const text = page.locator(".spatial-page > p").first();
  await expect(page.locator(".layout-bound")).toHaveCount(200);
  await text.click();
  await page.keyboard.press("End");
  const frames = () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          let count = 0;
          const wait = () =>
            ++count < 5 ? requestAnimationFrame(wait) : resolve();
          requestAnimationFrame(wait);
        }),
    );
  await frames();
  return { text, frames };
}
test("rapid typing and repeated Backspace leave other paragraphs alone", async ({
  page,
}) => {
  const { text, frames } = await prepareNote(page);
  const metrics = await page.evaluateHandle(() => {
    const stats = { other: 0, inputs: 0, started: 0, elapsed: 0 };
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.matches(".spatial-page > p:not(:first-child)")) stats.other++;
      return rect.call(this);
    };
    document.addEventListener(
      "input",
      () => {
        stats.inputs++;
        const now = performance.now();
        if (!stats.started) stats.started = now;
        stats.elapsed = now - stats.started;
      },
      true,
    );
    return stats;
  });
  await page.keyboard.type("abcdefghijklmnopqrstuvwx");
  for (let i = 0; i < 20; i++) await page.keyboard.press("Backspace");
  expect(await text.textContent()).toBe("Строка 0abcd");
  await frames();
  const stats = await metrics.jsonValue();
  console.log("typing + Backspace", stats);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("test.app")!).workspace.notes[0]
            .content.content[0].content[0].text,
      ),
    )
    .toBe("Строка 0abcd");
  expect(stats.other).toBeLessThan(200);
});

test("switching notes immediately after input keeps the final edit", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const heading = page.locator(".continuous-editor > h2").first();
  await heading.click();
  await page.keyboard.press("End");
  await page.keyboard.insertText(" Quick edit!");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Control+n");
  await expect(page.locator(".note-title")).toHaveValue("Без названия");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const w = JSON.parse(sessionStorage.getItem("test.app")!).workspace;
        return w.notes.find(
          (n: { id: string; content: unknown }) =>
            n.id !== w.activeId &&
            JSON.stringify(n.content).includes("Quick edit"),
        )?.content;
      }),
    )
    .toBeTruthy();
  await page
    .locator(".sidebar")
    .getByText("Гармонические колебания", { exact: true })
    .click();
  await expect(heading).toContainText("Quick edit");
  await expect(heading).not.toContainText("Quick edit!");
});

test("continuous input across a project view refresh never restores stale text", async ({
  page,
}) => {
  const { text } = await prepareNote(page);
  const mismatch = await text.evaluate(async (p) => {
    for (let i = 0; i < 80; i++) {
      if (i < 40) document.execCommand("insertText", false, "a");
      else document.execCommand("delete");
      await new Promise((resolve) => setTimeout(resolve, 21));
      if (p.textContent !== "Строка 0" + "a".repeat(i < 40 ? i + 1 : 79 - i))
        return i;
    }
    return null;
  });
  expect(mismatch).toBeNull();
  await expect(text).toHaveText("Строка 0");
});
