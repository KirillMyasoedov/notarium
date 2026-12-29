import { test, expect } from "./fixtures";

test("ordinary scrolling stays native outside zoom and local canvas panning", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const canvas = page.locator(".drawing-surface").first();
  const scroll = page.locator(".editor-scroll");
  await expect(canvas).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  async function blocking(selector: string) {
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: "document.querySelector(" + JSON.stringify(selector) + ")",
    });
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", {
      objectId: result.objectId!,
      depth: 1,
    });
    await cdp.send("Runtime.releaseObject", { objectId: result.objectId! });
    return listeners.filter((event) => event.type === "wheel" && !event.passive)
      .length;
  }
  const main = "main";
  const surface = ".drawing-surface";
  expect(await blocking(main)).toBe(0);
  expect(await blocking(surface)).toBe(0);
  const position = () => scroll.evaluate((el) => el.scrollTop);
  await scroll.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(position).toBeGreaterThan(0);
  await canvas.scrollIntoViewIfNeeded();
  await canvas.hover();
  await page.keyboard.down("Control");
  expect(await blocking(main)).toBe(1);
  expect(await blocking(surface)).toBe(1);
  await page.mouse.wheel(0, -450);
  await page.keyboard.up("Control");
  await expect(canvas).toHaveAttribute("data-scaled", "true");
  expect(await blocking(main)).toBe(0);
  expect(await blocking(surface)).toBe(1);
  const before = await position();
  const inner = canvas.locator(".drawing-scroll");
  const y = await inner.evaluate((el) => el.scrollTop);
  await page.mouse.wheel(0, 25);
  await expect
    .poll(() => inner.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(y);
  expect(await position()).toBe(before);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, 600);
  await page.keyboard.up("Control");
  await expect.poll(() => blocking(surface)).toBe(0);
  await page.keyboard.down("Control");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  expect(await blocking(main)).toBe(0);
  expect(await blocking(surface)).toBe(0);
  await page.keyboard.up("Control");
});
