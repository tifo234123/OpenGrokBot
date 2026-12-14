import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/privacy-switches", () => ({ useRemoteIcons: () => true }));

import { SourceMark } from "./SourceMark";

const mark = (host: string) => renderToStaticMarkup(createElement(SourceMark, { host }));

describe("SourceMark", () => {
  it("requests no picture for a site, even while website icons are on", () => {
    const local = mark("www.britannica.com");
    expect(local).not.toContain("<img");
    expect(local).toContain("data-letter-tile");
    expect(local).toContain(">B<");
  });

  it("draws the app's own mark for a site it ships one for", () => {
    const github = mark("github.com");
    expect(github).toContain("data-app-mark");
    expect(github).not.toContain("<img");
  });

  it.each(["192.168.1.10", "127.0.0.1", "[::1]", "localhost", "xn--mnchen-3ya.de", "www.xn--80ak6aa92e.com"])("draws a globe, not an initial, for %s", (host) => {
    const drawn = mark(host);
    expect(drawn).toContain("data-source-globe");
    expect(drawn).not.toContain("data-letter-tile");
    expect(drawn).not.toContain("<img");
  });
});
