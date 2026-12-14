// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { needsSecondLine, watchFieldRoom } from "./composer-expand";

afterEach(() => vi.unstubAllGlobals());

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

describe("watchFieldRoom", () => {
  it("measures again when the row, the + beside the field or the buttons after it change size, until it is stopped", () => {
    const watched: Element[] = [];
    let fire = () => {};
    let disconnected = 0;
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { fire = callback; }
      observe(element: Element) { watched.push(element); }
      disconnect() { disconnected += 1; }
    });
    const shell = document.createElement("div");
    shell.innerHTML = "<div data-composer-row><div data-composer-lead></div><textarea></textarea><div data-composer-actions><button></button></div></div>";
    const measure = vi.fn();
    const stop = watchFieldRoom(shell, measure);
    expect(watched.map((element) => element.getAttributeNames()[0])).toEqual(["data-composer-row", "data-composer-lead", "data-composer-actions"]);
    fire();
    expect(measure).toHaveBeenCalledOnce();
    stop!();
    expect(disconnected).toBe(1);
  });
});
