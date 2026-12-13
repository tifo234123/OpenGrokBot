import { describe, expect, it } from "vitest";
import { webSource, webSources } from "./web-sources";

describe("webSources", () => {
  it("reads Markdown links and bare addresses in the order the reply names them, each once", () => {
    const text = [
      "**Sources:**",
      "- [History of the bicycle (Wikipedia)](https://en.wikipedia.org/wiki/History_of_the_bicycle)",
      "- See https://www.britannica.com/technology/bicycle.",
      "- [Again](https://en.wikipedia.org/wiki/History_of_the_bicycle)",
    ].join("\n");
    expect(webSources(text)).toEqual([
      { url: "https://en.wikipedia.org/wiki/History_of_the_bicycle", title: "History of the bicycle (Wikipedia)", host: "en.wikipedia.org", address: "en.wikipedia.org/wiki/History_of_the_bicycle" },
      { url: "https://www.britannica.com/technology/bicycle", title: "britannica.com/technology/bicycle", host: "www.britannica.com", address: "britannica.com/technology/bicycle" },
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

  it("drops emphasis and escapes from a link's title", () => {
    expect(webSources("[**Tandem** \\[bicycle\\]](https://en.wikipedia.org/wiki/Tandem_bicycle)")[0]!.title).toBe("Tandem [bicycle]");
  });

  it("refuses an address that does not parse", () => {
    expect(webSource("https://")).toBeNull();
  });
});
