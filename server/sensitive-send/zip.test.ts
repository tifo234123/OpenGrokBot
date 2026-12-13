import { describe, expect, it } from "vitest";

import { partText, readZip, writeZip, ZipUnreadable } from "./zip.ts";

const LIMITS = { maxParts: 100, maxBytes: 1024 * 1024 };
const zip = writeZip([{ name: "a.xml", data: Buffer.from("<a>one</a>") }, { name: "dir/b.xml", data: Buffer.from("<b>two</b>".repeat(50)) }]);

describe("readZip and writeZip", () => {
  it("reads back what it wrote, and keeps a part it was not asked to change byte for byte", () => {
    const parts = readZip(zip, LIMITS);
    expect([...parts.keys()]).toEqual(["a.xml", "dir/b.xml"]);
    expect(partText(parts.get("dir/b.xml")!)).toBe("<b>two</b>".repeat(50));
    const again = readZip(writeZip([parts.get("a.xml")!, { name: "dir/b.xml", data: Buffer.from("<b>new</b>") }]), LIMITS);
    expect(again.get("a.xml")!.compressed.equals(parts.get("a.xml")!.compressed)).toBe(true);
    expect(partText(again.get("dir/b.xml")!)).toBe("<b>new</b>");
  });

  it("says a password-protected Office file is protected rather than damaged", () => {
    const ole = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.alloc(512)]);
    expect(() => readZip(ole, LIMITS)).toThrow(expect.objectContaining({ encrypted: true }));
    const flagged = Buffer.from(zip);
    flagged.writeUInt16LE(1, flagged.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 8);
    expect(() => readZip(flagged, LIMITS)).toThrow(expect.objectContaining({ encrypted: true }));
  });

  it("refuses a file that is not a ZIP and one that inflates past the limit", () => {
    expect(() => readZip(Buffer.from("not a zip at all, just text that is long enough"), LIMITS)).toThrow(ZipUnreadable);
    expect(() => readZip(zip, { maxParts: 100, maxBytes: 100 })).toThrow("the file is too large to check");
  });
});
