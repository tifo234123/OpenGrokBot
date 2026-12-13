import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/privacy-switches", () => ({ useRemoteIcons: () => true }));

import { SourceMark } from "./SourceMark";

describe("SourceMark", () => {
  it("requests no picture for a site unless asked to, even while website icons are on", () => {
    const local = renderToStaticMarkup(createElement(SourceMark, { host: "www.britannica.com" }));
    expect(local).not.toContain("<img");
    expect(local).toContain("data-letter-tile");
    expect(local).toContain(">B<");
  });

  it("shows the site's favicon when asked to and website icons are on", () => {
    expect(renderToStaticMarkup(createElement(SourceMark, { host: "www.britannica.com", remote: true }))).toContain("<img");
  });
});
