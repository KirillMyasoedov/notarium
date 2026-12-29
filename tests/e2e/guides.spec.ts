import { test, expect } from "./fixtures";
import { cell } from "../../src/layout/grid";

test("grid and measured bounds toggle independently outside the document", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const canvas = page.locator(".drawing-block").first();
  await expect(canvas).toBeVisible();
  const layer = page.locator(".layout-guides");
  const content = page.locator(".continuous-editor");
  const setGuides = async (showGrid: boolean, showObjectBounds: boolean) => {
    await page.evaluate(
      (options) => {
        sessionStorage.setItem("test.guides", JSON.stringify(options));
        window.dispatchEvent(new Event("focus"));
      },
      { showGrid, showObjectBounds },
    );
  };
  await expect(layer).toHaveCount(0);
  await setGuides(true, false);
  await expect(layer).toHaveCSS("background-size", cell + "px " + cell + "px");
  await expect(layer.locator(".layout-bound")).toHaveCount(0);
  await expect(layer).toHaveCSS("pointer-events", "none");
  await setGuides(false, true);
  await expect(layer).toHaveCSS("background-image", "none");
  await expect(layer.locator(".line").first()).toBeVisible();
  await expect(layer.locator(".math").first()).toBeVisible();
  await expect(content.locator(".layout-guides")).toHaveCount(0);
  const border = layer.locator(".graphic").first();
  // Browser layout rounds offsetWidth to whole CSS pixels before zoom.
  const checkBounds = () =>
    expect(async () => {
      const expected = (await canvas.boundingBox())!;
      const actual = (await border.boundingBox())!;
      for (const key of ["x", "y", "width", "height"] as const) {
        expect(actual[key]).toBeCloseTo(expected[key], 0);
      }
    }).toPass({ timeout: 10000 });
  await checkBounds();
  await setGuides(true, true);
  await expect(layer).toHaveClass(/show-grid/);
  await page.getByLabel("Масштаб документа").fill("130");
  await checkBounds();
  await canvas.hover();
  await expect(canvas.locator(".drawing-header")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(layer).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await setGuides(false, false);
  await expect(layer).toHaveCount(0);
});
