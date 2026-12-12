import { describe, expect, it } from "vitest";

import { GENERAL_AGENT_PROMPT } from "../../shared/personality-creator";
import { generalityHint, promptSpecifics } from "./prompt-generality";

describe("generalityHint", () => {
  it("leaves the general starting prompt and ordinary instructions alone", () => {
    expect(generalityHint(GENERAL_AGENT_PROMPT)).toBeNull();
    expect(generalityHint("Help me answer 2 kinds of email, politely.")).toBeNull();
  });

  it("notes instructions past 350 words", () => {
    expect(generalityHint("word ".repeat(350))).toBeNull();
    expect(generalityHint("word ".repeat(351))).toBe("long");
  });

  it("notes instructions full of links, addresses, dates and numbers", () => {
    const specific = "Email ana@acme.test and bo@acme.test, check https://acme.test/a and www.acme.test, meet on March 3 at 9:30, budget 4,000, call 555-0100, room 12, floor 3.";
    expect(promptSpecifics(specific)).toBe(10);
    expect(generalityHint(specific)).toBe("specific");
    expect(generalityHint("Visit https://acme.test on May 2 and spend 300.")).toBeNull();
  });
});
