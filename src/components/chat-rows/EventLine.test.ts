import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Message } from "@/state/store";
import { changeEventRow, MessagedEventLines } from "./EventLine";
import { createElement } from "react";

const card = (extra: object) => ({ id: "c", role: "bot", kind: "options", at: 10, card: { title: "", subtitle: "", options: [], answered: "allow", requestId: "req", ...extra } }) as unknown as Message;
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("EventLine", () => {
  it("states a created routine with a clock and its name, and offers Undo", () => {
    const html = renderToStaticMarkup(changeEventRow(card({ routineRequest: { operation: { action: "create", routine: { name: "Weekly brief" } }, resultId: "r1" } }), "b", "t", 0) as never);
    expect(html).toMatch(/data-event-line="routine-created"/);
    expect(html).toContain("lucide-clock");
    expect(text(html)).toBe("Created routineWeekly briefUndo");
  });

  it("states a rename in plain words", () => {
    const html = renderToStaticMarkup(changeEventRow(card({ profileRequest: { targetBotId: "b", changes: { name: "Sales Outbound" } } }), "b", "t", 0) as never);
    expect(text(html)).toBe("Renamed toSales Outbound");
  });

  it("leaves any other card alone", () => {
    expect(changeEventRow(card({}), "b", "t", 0)).toBeNull();
  });

  it("adds Message from once the teammate answered, both opening the exchange", () => {
    const html = renderToStaticMarkup(createElement(MessagedEventLines, { name: "Scout", color: "green", answered: true, onOpen: () => {} }));
    expect(html.match(/data-event-line="[^"]+"/g)).toEqual(['data-event-line="messaged"', 'data-event-line="message-from"']);
    expect(html.match(/aria-label="Open the conversation with Scout"/g)).toHaveLength(2);
  });
});
