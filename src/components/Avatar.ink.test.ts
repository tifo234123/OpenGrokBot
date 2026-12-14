import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./ObjectAvatar", () => ({ ObjectAvatar: ({ fill }: { fill: string }) => createElement("i", { "data-fill": fill }) }));
const { MausAvatar } = await import("./Avatar");

const fill = (bodyColor?: string) =>
  /data-fill="([^"]*)"/.exec(renderToStaticMarkup(createElement(MausAvatar, { color: "green", animated: false, bodyId: "star", bodyColor })))?.[1];

describe("MausAvatar on an engine-drawn body", () => {
  it("fills it with a custom hex, and with the bot colour when the body colour is the skin's ink", () => {
    expect(fill("#123456")).toBe("#123456");
    expect(fill()).toMatch(/^#[0-9a-f]{6}$/i);
    expect(fill("ink")).toBe(fill());
  });
});
