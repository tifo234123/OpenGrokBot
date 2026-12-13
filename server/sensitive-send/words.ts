// What the bot is told about a content check, in English like every other tool result it reads: enough to say in chat
// what was found and where, never a number or key in full.
import type { SensitiveCheck, SensitiveKind, SensitiveSpot, UncheckedReason } from "../../shared/sensitive-check.ts";

const KIND: Record<SensitiveKind, string> = {
  financial: "financial figures",
  "card-number": "a payment card number",
  "bank-account": "a bank account number",
  credential: "a password or API key",
  "government-id": "a government ID number",
  "contact-list": "a list of people's contact details",
};

const REASON: Record<UncheckedReason, string> = {
  unsupported: "a kind of file the check cannot read",
  unreadable: "it could not be read",
  encrypted: "it is password-protected",
  "too-large": "it is too large to check",
};

const REGION: Record<NonNullable<SensitiveSpot["region"]>, string> = {
  notes: "the speaker notes of ",
  header: "the header of ",
  footer: "the footer of ",
  footnotes: "the footnotes of ",
  comments: "the comments of ",
};

export function spotText(spot: SensitiveSpot): string {
  const where = [
    spot.slide !== undefined ? `slide ${spot.slide}` : "",
    spot.page !== undefined ? `page ${spot.page}` : "",
    spot.sheet !== undefined ? `sheet "${spot.sheet}"` : "",
    spot.cell !== undefined ? `cell ${spot.cell}` : spot.line !== undefined ? `line ${spot.line}` : "",
    spot.paragraph !== undefined && spot.line === undefined ? `paragraph ${spot.paragraph}` : "",
  ].filter(Boolean).join(", ");
  const whole = spot.file ?? `the message's ${spot.field ?? "text"}`;
  const region = spot.region ? REGION[spot.region] : "";
  return `${region}${where ? `${where} of ` : ""}${whole}`;
}

/** The findings, the files left unchecked and the parts cut short, as one sentence each. */
export function checkText(check: SensitiveCheck): string {
  const lines = check.findings.map((finding) =>
    `${KIND[finding.kind]} in ${spotText(finding.spot)} (${finding.excerpt})${finding.more ? `, and ${finding.more} more there` : ""}`);
  if (check.more) lines.push(`${check.more} more findings`);
  for (const one of check.unchecked) lines.push(`${one.file} was not checked: ${REASON[one.reason]}`);
  for (const one of check.capped) lines.push(`only the start of ${one.file ?? `the message's ${one.field ?? "text"}`} was checked`);
  return lines.join("; ");
}

export const removedText = (check: SensitiveCheck) => check.removes.map(spotText).join("; ");

const NOT_SENT = {
  cancelled: "OpenMausBot did not send this: the person cancelled it.",
  timeout: "OpenMausBot did not send this: nobody answered in time.",
  unattended: "OpenMausBot did not send this: a script run cannot ask the person, and the content check needs them to look first.",
};

export function cancelledText(check: SensitiveCheck, why: keyof typeof NOT_SENT): string {
  const lead = NOT_SENT[why];
  return `${lead} Before sending, OpenMausBot's content check found: ${checkText(check)}. Tell the person what was found and where, `
    + (check.removable ? `and ask whether to send it without ${removedText(check)}.` : "and ask how they would like to send it.");
}

export function sentNote(check: SensitiveCheck, copies: readonly string[]): string {
  if (check.sent === "without") {
    return `OpenMausBot note: the person chose to send this without ${removedText(check)}, because the content check found: ${checkText(check)}. `
      + `${copies.length ? `The copy that was sent is at ${copies.join(", ")}; the original is unchanged. ` : ""}Tell the person what was left out.`;
  }
  return `OpenMausBot note: the person chose to send this as it was, after the content check found: ${checkText(check)}.`;
}
