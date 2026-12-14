import { describe, expect, it } from "vitest";
import { webSource, webSources } from "./web-sources";

const urls = (text: string) => webSources(text).map((source) => source.url);

describe("webSources", () => {
  it("reads Markdown links and bare addresses in the order the reply names them, each once", () => {
    const text = [
      "**Sources:**",
      "- [History of the bicycle (Wikipedia)](https://en.wikipedia.org/wiki/History_of_the_bicycle)",
      "- See https://www.britannica.com/technology/bicycle.",
      "- [Again](https://en.wikipedia.org/wiki/History_of_the_bicycle)",
    ].join("\n");
    expect(webSources(text)).toEqual([
      { url: "https://en.wikipedia.org/wiki/History_of_the_bicycle", page: "https://en.wikipedia.org/wiki/History_of_the_bicycle", title: "History of the bicycle (Wikipedia)", host: "en.wikipedia.org", address: "en.wikipedia.org/wiki/History_of_the_bicycle" },
      { url: "https://www.britannica.com/technology/bicycle", page: "https://www.britannica.com/technology/bicycle", title: "britannica.com/technology/bicycle", host: "www.britannica.com", address: "britannica.com/technology/bicycle" },
    ]);
  });

  it("skips images, code, local files and other schemes", () => {
    const text = [
      "![shot](https://example.com/shot.png) `https://example.com/inline`",
      "```",
      "curl https://example.com/fenced",
      "```",
      "[file](/tmp/a.txt) [mail](mailto:a@example.com) http://localhost/x",
    ].join("\n");
    expect(webSources(text)).toEqual([]);
  });

  it("skips links in fenced, indented and double-backtick code, and reads the ones around them", () => {
    const text = [
      "Before https://example.com/before and ``curl `x` https://example.com/double`` then `a` https://example.com/between `b`",
      "",
      "    curl https://example.com/indented",
      "    [doc](https://example.com/indented-link)",
      "",
      "~~~sh",
      "curl https://example.com/tilde",
      "~~~",
      "- item",
      "",
      "    - [nested item](https://example.com/nested)",
      "",
      "After https://example.com/after",
    ].join("\n");
    expect(urls(text)).toEqual(["https://example.com/before", "https://example.com/between", "https://example.com/nested", "https://example.com/after"]);
  });

  it("keeps balanced parentheses in an address, linked or bare", () => {
    expect(urls("[Bicycle](https://en.wikipedia.org/wiki/Bicycle_(disambiguation))")).toEqual(["https://en.wikipedia.org/wiki/Bicycle_(disambiguation)"]);
    expect(urls("See https://en.wikipedia.org/wiki/Bicycle_(disambiguation) for more")).toEqual(["https://en.wikipedia.org/wiki/Bicycle_(disambiguation)"]);
    expect(urls("(see https://example.com/a_(b)), then (https://example.com/c).")).toEqual(["https://example.com/a_(b)", "https://example.com/c"]);
  });

  it("lists a linked picture's link under the picture's description, not the picture", () => {
    expect(webSources("[![Build status](https://img.example/i.png)](https://link.example/t)")).toEqual([
      { url: "https://link.example/t", page: "https://link.example/t", title: "Build status", host: "link.example", address: "link.example/t" },
    ]);
    expect(webSources("[![](https://img.example/i.png)](https://link.example/t)")[0]!.title).toBe("link.example/t");
  });

  it("strips emphasis marks, an ellipsis and closing quotes from the end of a bare address", () => {
    const text = "**https://star.example/c** _https://under.example/d_ ~~https://tilde.example/e~~ “https://quote.example/f” https://dots.example/g… «https://angle.example/h»";
    expect(urls(text)).toEqual(["https://star.example/c", "https://under.example/d", "https://tilde.example/e", "https://quote.example/f", "https://dots.example/g", "https://angle.example/h"]);
  });

  it("lists two places on one page once, opening the first", () => {
    expect(webSources("https://docs.example.com/guide#install then [Usage](https://docs.example.com/guide#usage)")).toEqual([
      { url: "https://docs.example.com/guide#install", page: "https://docs.example.com/guide", title: "docs.example.com/guide", host: "docs.example.com", address: "docs.example.com/guide" },
    ]);
  });

  it("reads a reply of forty thousand unclosed brackets in one pass", () => {
    expect(urls(`${"[".repeat(40_000)} https://example.com/after`)).toEqual(["https://example.com/after"]);
    expect(urls(`${"](".repeat(20_000)} https://example.com/after`)).toEqual(["https://example.com/after"]);
    expect(urls(`${"`a ``".repeat(10_000)} https://example.com/after`)).toEqual(["https://example.com/after"]);
  });

  it("drops emphasis and escapes from a link's title", () => {
    expect(webSources("[**Tandem** \\[bicycle\\]](https://en.wikipedia.org/wiki/Tandem_bicycle)")[0]!.title).toBe("Tandem [bicycle]");
  });
});

describe("webSource", () => {
  it("refuses an address that does not parse", () => {
    expect(webSource("https://")).toBeNull();
  });

  it.each(["ftp://files.example.com/a", "javascript://example.com/%0Aalert(1)", "file://host.example/etc/passwd", "ws://example.com/socket"])("refuses %s: only http and https are web pages", (url) => {
    expect(webSource(url)).toBeNull();
  });

  it("shows a port in the address", () => {
    expect(webSource("https://example.com:8443/admin?tab=1")).toEqual({ url: "https://example.com:8443/admin?tab=1", page: "https://example.com:8443/admin?tab=1", title: "example.com:8443/admin?tab=1", host: "example.com", address: "example.com:8443/admin?tab=1" });
    expect(webSource("http://127.0.0.1:3000/x")!.address).toBe("127.0.0.1:3000/x");
  });

  it("strips sign-in details from the address it opens", () => {
    expect(webSource("https://user:secret@host.example/p#top")).toEqual({ url: "https://host.example/p#top", page: "https://host.example/p", title: "host.example/p", host: "host.example", address: "host.example/p" });
  });
});
