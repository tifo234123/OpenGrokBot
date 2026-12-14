import { describe, expect, it } from "vitest";
import { toolLines, toolTitle } from "./connector-tools";

describe("toolTitle", () => {
  it("drops the app's prefix and reads the rest as a sentence", () => {
    expect(toolTitle("STRIPE_CREATE_CUSTOMER", "stripe")).toBe("Create customer");
    expect(toolTitle("GOOGLECALENDAR_FIND_EVENT", "googlecalendar")).toBe("Find event");
    expect(toolTitle("send_message", "slack")).toBe("Send message");
    expect(toolTitle("SLACK", "slack")).toBe("Slack");
  });
});

describe("toolLines", () => {
  it("cuts the tail every description repeats and hides a line that only repeats the title", () => {
    const boiler = "in stripe for the person, with the fields the request names and nothing more.";
    expect(toolLines([
      { name: "STRIPE_LIST_CUSTOMERS", description: `List customers ${boiler}` },
      { name: "STRIPE_REFUND_PAYMENT", description: `Refund a payment by its id ${boiler}` },
    ], "stripe")).toEqual([null, "Refund a payment by its id."]);
  });

  it("keeps descriptions that share no long tail as they are", () => {
    expect(toolLines([
      { name: "GMAIL_SEND_EMAIL", description: "Sends an email to one or more people." },
      { name: "GMAIL_LIST_LABELS", description: "Lists every label on the account." },
      { name: "GMAIL_GET_PROFILE" },
    ], "gmail")).toEqual(["Sends an email to one or more people.", "Lists every label on the account.", null]);
  });
});
