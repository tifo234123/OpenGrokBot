import { describe, expect, it } from "vitest";
import type { Message } from "@/state/store";
import { REPLY_HOLD_MS, releasedRows } from "./held-reply";

const row = (id: string, at: number): Message => ({ id, role: "bot", kind: "text", text: "", at });

describe("releasedRows", () => {
  it("keeps a live row off the page for 2s from its first words, and saved rows always", () => {
    expect(REPLY_HOLD_MS).toBe(2000);
    const rows = [row("saved", 0), row("live:a", 1_000)];
    expect(releasedRows(rows, 2_999).map((one) => one.id)).toEqual(["saved"]);
    expect(releasedRows(rows, 3_000).map((one) => one.id)).toEqual(["saved", "live:a"]);
  });
});
