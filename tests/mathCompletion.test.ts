import { describe, expect, it } from "vitest";
import { mathCompletion } from "../src/core/mathCompletion";
describe("Inline mathematical name completion", () => {
  it("waits for at least half the name and two characters", () => {
    expect(mathCompletion("", 0)).toBeNull();
    expect(mathCompletion("a", 1)).toBeNull();
    expect(mathCompletion("al", 2)).toBeNull();
    expect(mathCompletion("alp", 3)).toEqual({ word: "alpha", suffix: "ha" });
    expect(mathCompletion("be", 2)).toEqual({ word: "beta", suffix: "ta" });
    expect(mathCompletion("p", 1)).toBeNull();
  });
  it("handles function and capitalized symbol names after operators", () => {
    expect(mathCompletion("x + sq", 6)).toEqual({ word: "sqrt", suffix: "rt" });
    expect(mathCompletion("Gam", 3)).toEqual({ word: "Gamma", suffix: "ma" });
    expect(mathCompletion("mat", 3)).toEqual({ word: "matrix", suffix: "rix" });
  });
  it("does not complete known names, quoted strings, unknown words or text in the middle", () => {
    for (const source of ["alpha", "xyz", '"alp', '"text \\" alp'])
      expect(mathCompletion(source, source.length)).toBeNull();
    expect(mathCompletion("alphabet", 3)).toBeNull();
    expect(mathCompletion("alp + x", 3)).toBeNull();
    expect(mathCompletion('"x" + alp', 9)).toEqual({
      word: "alpha",
      suffix: "ha",
    });
  });
});
