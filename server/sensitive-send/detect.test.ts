import { describe, expect, it } from "vitest";

import { contactsIn, detect, maskContact } from "./detect.ts";

const kinds = (text: string) => detect(text).map((hit) => [hit.kind, hit.excerpt]);

describe("detect", () => {
  it("finds a figure under a financial label and names the label it belongs to", () => {
    expect(detect("Q3 Financials\nRevenue $4.2M\nGross margin 61%")).toEqual([{ kind: "financial", index: 22, excerpt: "Revenue $4.2M" }]);
    expect(kinds("Net income was $1,200,000 last quarter")).toEqual([["financial", "Net income was $1,200,000"]]);
    expect(kinds("EBITDA reached 3,400,000 USD")).toEqual([["financial", "EBITDA reached 3,400,000 USD"]]);
    expect(kinds("Receita do trimestre: R$ 2,5 mi")).toEqual([["financial", "Receita do trimestre: R$ 2,5 mi"]]);
  });

  it("leaves financial words without a figure, a figure without one, and a year alone", () => {
    expect(detect("We help brands grow revenue with better stories.")).toEqual([]);
    expect(detect("Campaign runs 12 weeks with 4,000 posters.")).toEqual([]);
    expect(detect("Budget review in 2025")).toEqual([]);
  });

  it("finds a card number only when its Luhn digit checks out", () => {
    expect(kinds("Card 4111 1111 1111 1111 exp 04/29")).toEqual([["card-number", "•••• 1111"]]);
    expect(kinds("Card 4111-1111-1111-1112")).toEqual([]);
    expect(kinds("Order 1234567890123456")).toEqual([]);
  });

  it("finds an IBAN that checks out, also with a capitalised word after it, and a labelled account number", () => {
    expect(kinds("Pay to DE89 3704 0044 0532 0130 00 BY FRIDAY")).toEqual([["bank-account", "DE•• •••• 3000"]]);
    expect(kinds("Pay to DE89 3704 0044 0532 0130 01")).toEqual([]);
    expect(kinds("Routing number 021000021, account no. 123456789")).toEqual([
      ["bank-account", "Routing number •••• 0021"], ["bank-account", "account no. •••• 6789"]]);
  });

  it("finds keys by the shapes the template scrub knows and passwords written as an assignment", () => {
    expect(kinds("Use sk-ant-abcdefghijklmnop1234 for the portal")).toEqual([["credential", "sk-a••••"]]);
    expect(kinds("portal password: Spring2025xyz")).toEqual([["credential", "password: Spri••••"]]);
    expect(kinds("password: see the vault")).toEqual([]);
  });

  it("finds government ids by shape and checksum", () => {
    expect(kinds("SSN 123-45-6789")).toEqual([["government-id", "•••-••-6789"]]);
    expect(kinds("SSN 000-45-6789")).toEqual([]);
    expect(kinds("NI number AB 12 34 56 C")).toEqual([["government-id", "AB •• •• •• C"]]);
    expect(kinds("CPF 529.982.247-25")).toEqual([["government-id", "•••.•••.•••-25"]]);
    expect(kinds("CPF 529.982.247-24")).toEqual([]);
    expect(kinds("Passport number: X1234567")).toEqual([["government-id", "Passport number ••••67"]]);
  });
});

describe("contactsIn", () => {
  it("lists personal addresses and phone numbers, leaving example and no-reply addresses", () => {
    expect(contactsIn("ana@brightside.io, noreply@brightside.io, demo@example.com, +1 415 555 0132").map((one) => [one.kind, one.value]))
      .toEqual([["email", "ana@brightside.io"], ["phone", "14155550132"]]);
  });

  it("masks what the card shows", () => {
    expect(maskContact("email", "ana@brightside.io")).toBe("a•••@brightside.io");
    expect(maskContact("phone", "14155550132")).toBe("••• 0132");
  });
});
