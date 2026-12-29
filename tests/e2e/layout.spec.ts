import { test, expect, nativeApp } from "./fixtures";
import type { Page } from "@playwright/test";
async function open(page: Page) {
  await page.setViewportSize({ width: 1550, height: 1150 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await expect
    .poll(async () => typeof (await nativeApp(page)).workspace.notes[0].content)
    .toBe("object");
  await page.evaluate(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Образец" }] },
        {
          type: "drawingObject",
          attrs: {
            data: {
              type: "drawing",
              id: "move",
              shapes: [],
              canvasBounds: { x: 0, y: 0, width: 250, height: 190 },
            },
          },
        },
        { type: "paragraph" },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".drawing-frame").hover();
}
async function drag(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}
test("free page places text and another drawing beside a moved frame", async ({
  page,
}) => {
  await open(page);
  const frame = page.locator(".drawing-frame").first();
  const bar = (await page.locator(".drawing-caption").boundingBox())!;
  const start = (await frame.boundingBox())!;
  await drag(page, bar.x + 24, bar.y + 12, 345, 0);
  await expect(page.locator(".spatial-page")).toHaveCount(1);
  const moved = (await frame.boundingBox())!;
  expect(moved.x - start.x).toBeCloseTo(345, 0);
  await page.mouse.click(start.x + 20, start.y + 22);
  await page.keyboard.type("In the gap");
  const typed = page.getByText("In the gap", { exact: true });
  await expect(typed).toBeVisible();
  expect((await typed.boundingBox())!.x).toBeLessThan(moved.x);
  await page.mouse.click(start.x + 20, start.y + 80);
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await expect(page.locator(".drawing-frame")).toHaveCount(2);
  const boxes = await page
    .locator(".drawing-frame")
    .evaluateAll((els) =>
      els
        .map((el) => el.getBoundingClientRect().toJSON())
        .sort((a, b) => a.x - b.x),
    );
  expect(boxes[0].right).toBeLessThan(boxes[1].left);
  expect(boxes[1].x).toBeCloseTo(moved.x, 0);
  expect(boxes[1].y).toBeCloseTo(moved.y, 0);
  await expect
    .poll(
      async () =>
        JSON.stringify(
          (await nativeApp(page)).workspace.notes[0].content,
        ).match(/drawingObject/g)?.length,
    )
    .toBe(2);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".spatial-page")).toBeVisible();
  await expect(typed).toBeVisible();
  await expect(page.locator(".drawing-frame")).toHaveCount(2);
});
test("free page snaps dragged text to cells and reuses the vacated area", async ({
  page,
}) => {
  await open(page);
  const text = page.getByText("Образец", { exact: true });
  const start = (await text.boundingBox())!;
  await page.mouse.move(5, 5);
  await text.hover();
  const grip = page.locator(".text-grip");
  await grip.hover();
  await expect(grip).toHaveCSS("cursor", "grab");
  await expect(grip).toBeVisible();
  expect(
    await grip.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return (
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ) === el
      );
    }),
  ).toBe(true);
  await page.mouse.down();
  await expect(page.locator(".continuous-editor")).toHaveCSS(
    "cursor",
    "grabbing",
  );
  await page.mouse.move(start.x - 12 + 221, start.y + 12, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".continuous-editor")).not.toHaveCSS(
    "cursor",
    "grabbing",
  );
  await expect
    .poll(async () => (await text.boundingBox())!.x - start.x)
    .toBeCloseTo(224, 0);
  const after = (await text.boundingBox())!;

  await page.mouse.click(start.x + 5, start.y + 12);
  await page.keyboard.type("New line");
  await expect(page.getByText("New line", { exact: true })).toBeVisible();
  expect((await text.boundingBox())!.x).toBeCloseTo(after.x, 0);
});
test("free page detaches an inline formula and moves a plot without snapping", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Образец " },
            {
              type: "mathObject",
              attrs: { data: { type: "math", id: "eq", source: "x^2" } },
            },
            { type: "text", text: " после" },
          ],
        },
        {
          type: "plotObject",
          attrs: {
            placement: { x: 0, y: 220, width: 320 },
            data: {
              type: "plot",
              id: "graph",
              expression: "x",
              min: -2,
              max: 2,
            },
          },
        },
        { type: "paragraph" },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const plot = page.locator(".plot-block");
  await expect(page.getByLabel("Функции графика")).toBeVisible();
  const bar = (await plot.locator(".block-caption").boundingBox())!;
  const start = (await plot.boundingBox())!;
  await drag(page, bar.x + 24, bar.y + 14, 105, 5);
  await expect
    .poll(async () => (await plot.boundingBox())!.x - start.x)
    .toBeCloseTo(105, 0);
  const formula = page.locator(".inline-formula-button");
  await formula.hover();
  const grip = (await page.locator(".formula-grip").boundingBox())!;
  const before = (await formula.boundingBox())!;
  await drag(page, grip.x + 6, grip.y + 6, 130, 90);
  await expect
    .poll(async () => (await formula.boundingBox())!.y - before.y)
    .toBeGreaterThan(70);
  await expect(page.locator(".continuous-editor > p").first()).toHaveText(
    "Образец после",
  );
  await expect(formula).toHaveCount(1);
});
test("free page wraps edited lines next to a drawing and keeps the lower edge clear", async ({
  page,
}) => {
  await open(page);
  const frame = page.locator(".drawing-frame");
  const bar = (await page.locator(".drawing-caption").boundingBox())!;
  const start = (await frame.boundingBox())!;
  await drag(page, bar.x + 24, bar.y + 12, 345, 0);
  const moved = (await frame.boundingBox())!;
  await page.mouse.click(start.x + 16, start.y + 26);
  await page.keyboard.insertText("A wrapped sentence on the page. ".repeat(5));
  const paragraph = page
    .locator(".continuous-editor > p")
    .filter({ hasText: "A wrapped" });
  // The text may already span two lines before the editor's next layout pass.
  await expect(async () => {
    const box = (await paragraph.boundingBox())!;
    expect(box.height).toBeGreaterThan(50);
    expect(box.x + box.width).toBeLessThan(moved.x);
    expect(box.y).toBeLessThan(moved.y + moved.height);
  }).toPass({ timeout: 10000 });
  const bounds = (await paragraph.boundingBox())!;
  expect((await frame.boundingBox())!.x).toBeCloseTo(moved.x, 0);
  const edge = (await page
    .locator('.drawing-frame [data-drawing-edge="left"]')
    .boundingBox())!;
  await drag(page, edge.x + edge.width / 2, edge.y + edge.height / 2, -180, 0);
  expect((await frame.boundingBox())!.x).toBeGreaterThan(
    bounds.x + bounds.width,
  );
});

test("left edge shrinks a full-width drawing at fractional page width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1540, height: 1350 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    app.preferences.zoom = 150;
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        {
          type: "drawingObject",
          attrs: {
            placement: { x: 0, y: 24, width: 416 },
            data: {
              type: "drawing",
              id: "above",
              shapes: [],
              canvasBounds: { x: 0, y: 0, width: 450, height: 130 },
            },
          },
        },
        { type: "paragraph", attrs: { placement: { x: 0, y: 208 } } },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
    sessionStorage.setItem(
      "test.guides",
      JSON.stringify({ showGrid: true, showObjectBounds: true }),
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const root = page.locator(".continuous-editor.spatial-page");
  await expect(root).toBeVisible();
  const origin = (await root.boundingBox())!;
  await page.mouse.click(origin.x + 1, origin.y + 333);
  await page
    .getByRole("button", { name: "Вставить рисунок", exact: true })
    .click();
  await expect(page.locator(".drawing-frame")).toHaveCount(2);
  const frame = page.locator(".drawing-frame").last();
  await frame.scrollIntoViewIfNeeded();
  const start = (await frame.boundingBox())!;
  expect(Math.abs(start.width - origin.width)).toBeLessThan(1);
  const x = start.x + 1,
    y = start.y + 120;
  expect(
    await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.getAttribute("data-drawing-edge"),
      { x, y },
    ),
  ).toBe("left");
  await drag(page, x, y, 120, 0);
  const after = (await frame.boundingBox())!;
  expect(Math.abs(after.x - start.x - 120)).toBeLessThan(2);
  expect(Math.abs(after.x + after.width - start.x - start.width)).toBeLessThan(
    1,
  );
  await drag(page, after.x + 1, y, -60, 0);
  const expanded = (await frame.boundingBox())!;
  expect(Math.abs(after.x - expanded.x - 60)).toBeLessThan(2);
  expect(
    Math.abs(expanded.x + expanded.width - start.x - start.width),
  ).toBeLessThan(1);
});

test("a drawing waits at the wall and lands beyond it during the same drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 1150 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    const drawing = (id: string, x: number) => ({
      type: "drawingObject",
      attrs: {
        placement: { x, y: 160, width: 160 },
        data: {
          type: "drawing",
          id,
          shapes: [],
          canvasBounds: { x: 0, y: 0, width: 160, height: 120 },
        },
      },
    });
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        drawing("moving", 0),
        drawing("wall", 240),
        { type: "paragraph" },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const frames = page.locator(".continuous-editor .drawing-frame");
  await expect(frames).toHaveCount(2);
  const moving = frames.first();
  await moving.hover();
  const bar = (await page
    .locator(".continuous-editor .drawing-caption")
    .first()
    .boundingBox())!;
  const start = (await moving.boundingBox())!;
  const wall = (await frames.last().boundingBox())!;
  const x = bar.x + 24,
    y = bar.y + 12;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const preview = page.locator(".page-preview .drawing-frame");
  await page.mouse.move(x + 360, y, { steps: 5 });
  const stopped = (await preview.boundingBox())!;
  expect(stopped.x).toBeGreaterThan(start.x);
  expect(stopped.x + stopped.width).toBeLessThan(wall.x);
  await page.mouse.move(x + 440, y);
  await expect
    .poll(async () => (await preview.boundingBox())!.x - start.x)
    .toBeCloseTo(440, 0);
  const landed = (await preview.boundingBox())!;
  expect(landed.x).toBeGreaterThan(wall.x + wall.width);
  expect(landed.x - start.x).toBeCloseTo(440, 0);
  await page.mouse.up();
  await expect
    .poll(async () => (await moving.boundingBox())!.x)
    .toBeCloseTo(landed.x, 0);
  expect(await frames.last().boundingBox()).toEqual(wall);
  await page.keyboard.press("Control+z");
  await expect
    .poll(async () => (await moving.boundingBox())!.x)
    .toBeCloseTo(start.x, 0);
});

test("checklist keeps its shape and checkmarks throughout a drag", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1550, height: 1150 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".continuous-editor")).toBeVisible();
  await page.addInitScript(() => {
    const app = JSON.parse(sessionStorage.getItem("test.app")!);
    app.preferences.zoom = 150;
    app.workspace.notes[0].content = {
      type: "doc",
      content: [
        {
          type: "taskList",
          attrs: { placement: { x: 16, y: 80 } },
          content: [1, 2].map((n) => ({
            type: "taskItem",
            attrs: { checked: n === 1 },
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "point " + n }],
              },
            ],
          })),
        },
        { type: "paragraph" },
      ],
    };
    sessionStorage.setItem("test.app", JSON.stringify(app));
    sessionStorage.setItem(
      "test.guides",
      JSON.stringify({ showObjectBounds: true }),
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const list = page.locator('.spatial-page > ul[data-type="taskList"]');
  await list.hover();
  const geometry = () =>
    page.evaluate(() => {
      const el =
        document.querySelector("ul.page-preview, .page-preview ul") ??
        document.querySelector(".spatial-page > ul")!;
      const box = el.getBoundingClientRect();
      const parts = Array.from(el.querySelectorAll("input,p"), (node) => {
        const r = node.getBoundingClientRect();
        return [
          r.x - box.x,
          r.y - box.y,
          r.width,
          r.height,
          node instanceof HTMLInputElement ? node.checked : null,
        ];
      });
      return { x: box.x, shape: [box.width, box.height, ...parts] };
    });
  const start = await geometry();
  const handle = page.locator(".text-grip");
  await handle.hover();
  const grip = (await handle.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(grip.x + 12 + 144, grip.y + 12 + 48, { steps: 5 });
  await expect
    .poll(async () => (await geometry()).x - start.x)
    .toBeCloseTo(144, 0);
  const moving = await geometry();
  expect(moving.x - start.x).toBeCloseTo(144, 0);
  expect(moving.shape).toEqual(start.shape);
  await page.mouse.up();
  await expect.poll(async () => (await geometry()).x).toBeCloseTo(moving.x, 0);
  expect((await geometry()).shape).toEqual(start.shape);
  await expect(list.getByRole("checkbox").first()).toBeChecked();
  await expect(list.getByRole("checkbox").last()).not.toBeChecked();
});
