import { FileQuestion, TriangleAlert } from "lucide-react";
import { t } from "@/lib/i18n";
import { sensitiveKindLabel, sensitiveSpotLabel, sensitiveUncheckedLabel } from "@/lib/sensitive-check";
import type { SensitiveCheck } from "../../shared/sensitive-check";

/** What the content check found in a send, where, and what it could not read; the card's answers come after it. */
export function SensitiveFindings({ check }: { check: SensitiveCheck }) {
  const notes = [
    ...check.unchecked.map((one) => sensitiveUncheckedLabel(one.file, one.reason)),
    ...check.capped.map((one) => t("approval.sensitive.capped", { name: one.file ?? t("approval.sensitive.where.message") })),
  ];
  return (
    <div data-sensitive-check className="mt-2 space-y-1.5" aria-label={t("approval.aria.sensitiveFindings")} role="group">
      {check.findings.length > 0 && (
        <ul className="space-y-1">
          {check.findings.map((finding, index) => (
            <li key={index} data-sensitive-finding={finding.kind} className="flex min-w-0 items-start gap-1.5 text-[13px] leading-[18px]">
              <TriangleAlert size={13} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
              <span className="min-w-0 break-words">
                <span className="font-medium text-ink">{sensitiveKindLabel(finding.kind)}</span>
                <span className="text-ink-secondary"> · {sensitiveSpotLabel(finding.spot)}</span>
                <span dir="auto" className="ms-1.5 rounded-md bg-ink/[0.05] px-1.5 font-mono text-[12px] text-ink-secondary">{finding.excerpt}</span>
                {finding.more ? <span className="text-ink-tertiary"> {t("approval.sensitive.more", { count: finding.more })}</span> : null}
              </span>
            </li>
          ))}
          {check.more ? <li className="ps-[19px] text-[13px] leading-[18px] text-ink-tertiary">{t("approval.sensitive.moreFindings", { count: check.more })}</li> : null}
        </ul>
      )}
      {notes.map((note) => (
        <p key={note} data-sensitive-unchecked className="flex min-w-0 items-start gap-1.5 text-[13px] leading-[18px] text-ink-secondary">
          <FileQuestion size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span className="min-w-0 break-words">{note}</span>
        </p>
      ))}
      {check.removable && check.removes.length > 0 && !check.sent && (
        <p data-sensitive-removes className="text-[13px] leading-[18px] text-ink-secondary">
          {t("approval.sensitive.removes", { parts: check.removes.map(sensitiveSpotLabel).join("; ") })}
        </p>
      )}
    </div>
  );
}
