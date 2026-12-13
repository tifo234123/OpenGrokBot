import { describe, expect, it } from "vitest";
import { needsSecondLine } from "./composer-expand";

const tenPerChar = (text: string) => text.length * 10;

describe("needsSecondLine", () => {
  it("takes a second line for a typed new line or text wider than the room beside the buttons", () => {
    expect(needsSecondLine("", 100, tenPerChar)).toBe(false);
    expect(needsSecondLine("short", 100, tenPerChar)).toBe(false);
    expect(needsSecondLine("exactly10!", 100, tenPerChar)).toBe(false);
    expect(needsSecondLine("eleven chars", 100, tenPerChar)).toBe(true);
    expect(needsSecondLine("a\nb", 100, tenPerChar)).toBe(true);
  });

  it("stays on one line when the text cannot be measured or there is no room to measure against", () => {
    expect(needsSecondLine("a long message", 100, () => null)).toBe(false);
    expect(needsSecondLine("a long message", 0, tenPerChar)).toBe(false);
  });
});
