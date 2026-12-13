import { t } from "@/lib/i18n";
import type { LocaleKey } from "@/locales";
import type { SensitiveKind, SensitiveSpot, UncheckedReason } from "../../shared/sensitive-check";

const KIND: Record<SensitiveKind, LocaleKey> = {
  financial: "approval.sensitive.kind.financial",
  "card-number": "approval.sensitive.kind.cardNumber",
  "bank-account": "approval.sensitive.kind.bankAccount",
  credential: "approval.sensitive.kind.credential",
  "government-id": "approval.sensitive.kind.governmentId",
  "contact-list": "approval.sensitive.kind.contactList",
};

const REGION: Record<NonNullable<SensitiveSpot["region"]>, LocaleKey> = {
  notes: "approval.sensitive.where.notes",
  header: "approval.sensitive.where.header",
  footer: "approval.sensitive.where.footer",
  footnotes: "approval.sensitive.where.footnotes",
  comments: "approval.sensitive.where.comments",
};

const UNCHECKED: Record<UncheckedReason, LocaleKey> = {
  unsupported: "approval.sensitive.unchecked.unsupported",
  unreadable: "approval.sensitive.unchecked.unreadable",
  encrypted: "approval.sensitive.unchecked.encrypted",
  "too-large": "approval.sensitive.unchecked.tooLarge",
};

export const sensitiveKindLabel = (kind: SensitiveKind) => t(KIND[kind]);

/** The message's own text is named by what a person sees: its subject, or the message. */
function wholeLabel(spot: SensitiveSpot): string {
  if (spot.file) return spot.file;
  return t(/^(?:subject|title)$/i.test(spot.field ?? "") ? "approval.sensitive.where.subject" : "approval.sensitive.where.message");
}

/** "deck.pptx · slide 3 · speaker notes", "budget.xlsx · sheet Q3 · cell B2", "Message · paragraph 2". */
export function sensitiveSpotLabel(spot: SensitiveSpot): string {
  return [
    wholeLabel(spot),
    spot.slide !== undefined ? t("approval.sensitive.where.slide", { number: spot.slide }) : "",
    spot.page !== undefined ? t("approval.sensitive.where.page", { number: spot.page }) : "",
    spot.sheet !== undefined ? t("approval.sensitive.where.sheet", { name: spot.sheet }) : "",
    spot.cell !== undefined ? t("approval.sensitive.where.cell", { cell: spot.cell })
      : spot.line !== undefined ? t("approval.sensitive.where.line", { number: spot.line })
        : spot.paragraph !== undefined ? t("approval.sensitive.where.paragraph", { number: spot.paragraph }) : "",
    spot.region ? t(REGION[spot.region]) : "",
  ].filter(Boolean).join(" · ");
}

export const sensitiveUncheckedLabel = (file: string, reason: UncheckedReason) => t(UNCHECKED[reason], { file });
