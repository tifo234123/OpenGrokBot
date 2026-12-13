import { FileSearch, Globe, Search, SquareTerminal, Wrench } from "lucide-react";
import { describe, expect, it } from "vitest";

import { turnGlyph } from "./turn-glyph";

describe("turnGlyph", () => {
  it("draws a magnifier for a web search, a globe for reading a page and a terminal for a command", () => {
    expect(turnGlyph("web")).toBe(Search);
    expect(turnGlyph("fetch")).toBe(Globe);
    expect(turnGlyph("command")).toBe(SquareTerminal);
    expect(turnGlyph("search")).toBe(FileSearch);
    expect(turnGlyph("tool")).toBe(Wrench);
  });

  it("has none for thinking, replying, nothing, or a name that only an object's prototype has", () => {
    for (const activity of ["thinking", "reply", undefined, "toString", "constructor"]) expect(turnGlyph(activity)).toBeNull();
  });
});
