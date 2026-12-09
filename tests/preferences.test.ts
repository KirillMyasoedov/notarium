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
