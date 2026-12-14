import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JumpToLatestButton } from "./JumpToLatestButton";

const classes = (markup: string) => /class="([^"]*)"/.exec(markup)![1]!.split(" ");

describe("JumpToLatestButton", () => {
  it("is the 36px raised circle with an arrow wherever it is not asked to be glass: Advanced chats, rooms and the room feed", () => {
    const down = renderToStaticMarkup(createElement(JumpToLatestButton, { onClick: () => {} }));
    expect(classes(down)).toEqual(expect.arrayContaining(["size-9", "rounded-full", "border", "border-hairline/40", "bg-raised", "shadow-lg", "hover:bg-raised-hover"]));
    expect(classes(down)).not.toContain("chathead-glass");
    expect(down).toContain("lucide-arrow-down");
    expect(down).toContain('width="18"');
    expect(renderToStaticMarkup(createElement(JumpToLatestButton, { onClick: () => {}, up: true }))).toContain("lucide-arrow-up");
  });

  it("is a 26px solid circle with a hairline, a shadow and a chevron in Simple mode's chat, 40px under a finger", () => {
    const down = renderToStaticMarkup(createElement(JumpToLatestButton, { onClick: () => {}, compact: true }));
    expect(classes(down)).toEqual(expect.arrayContaining(["size-[26px]", "touch:size-10", "rounded-full", "border", "border-hairline", "bg-card", "text-ink"]));
    expect(classes(down).some((name) => name.startsWith("shadow-"))).toBe(true);
    expect(classes(down)).not.toContain("chathead-glass");
    expect(down).toContain("lucide-chevron-down");
    expect(down).toContain('width="14"');
  });
});
