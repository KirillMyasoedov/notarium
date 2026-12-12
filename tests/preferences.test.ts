import { describe, it, expect } from "vitest";
import {
  normalizePreferences,
  clampZoom,
  keyChord,
} from "../src/core/preferences";
describe("Continuous zoom and configurable shortcuts", () => {
  it("allows every percent and clamps endpoints", () => {
    expect(clampZoom(137)).toBe(137);
    expect(clampZoom(12)).toBe(25);
    expect(clampZoom(400)).toBe(250);
  });
  it("keeps defaults when preferences are incomplete", () =>
    expect(normalizePreferences({ zoom: 137 }).shortcuts.math).toBe(
      "Ctrl+Alt+2",
    ));
  it("remembers a valid text color and defaults old settings to black", () => {
    expect(normalizePreferences(null).lastTextColor).toBe("#000000");
    expect(
      normalizePreferences({ lastTextColor: "#123456" }).lastTextColor,
    ).toBe("#123456");
    expect(
      normalizePreferences({ lastTextColor: "invalid" }).lastTextColor,
    ).toBe("#000000");
  });
  it("enables formula completion by default and preserves an explicit opt-out", () => {
    expect(normalizePreferences(null).mathCompletion).toBe(true);
    expect(normalizePreferences({ mathCompletion: false }).mathCompletion).toBe(
      false,
    );
  });
  it("normalizes modifier order and Cmd on macOS", () =>
    expect(
      keyChord({
        key: "m",
        ctrlKey: false,
        metaKey: true,
        altKey: true,
        shiftKey: false,
      }),
    ).toBe("Ctrl+Alt+M"));
});
