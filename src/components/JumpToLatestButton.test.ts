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

  it("is a 28px glass circle with a chevron in Simple mode's chat, 40px under a finger", () => {
    const down = renderToStaticMarkup(createElement(JumpToLatestButton, { onClick: () => {}, glass: true }));
    expect(classes(down)).toEqual(expect.arrayContaining(["chathead-glass", "size-7", "touch:size-10", "rounded-full"]));
    expect(classes(down)).not.toContain("size-9");
    expect(classes(down)).not.toContain("bg-raised");
    expect(down).toContain("lucide-chevron-down");
    expect(down).toContain('width="14"');
  });
});
