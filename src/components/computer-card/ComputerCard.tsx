import { Loader } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Surface } from "../../../shared/wire";
import { cn } from "@/lib/cn";
import { computerBadgeLabel, handoffPlaceLabel, type ComputerBadge } from "@/lib/handoff";
import { t } from "@/lib/i18n";
import { usePcFrame, usePcPointers, type PcPointers } from "@/lib/pc-screen";
import type { BotAvatarProps } from "../Avatar";
import { HandoffPreview } from "../HandoffPreview";
import { PcExpandedView } from "./PcExpandedView";
import { PcScreen } from "./PcScreen";

/** Action needed and Working carry the spinner glyph (spinning only while Working); You're in control a solid dot. */
export function ComputerBadgePill({ badge }: { badge: ComputerBadge }) {
  return (
    <span className="pc-badge" data-badge={badge} role="status">
      {badge === "control" ? <span className="pc-badge-dot" aria-hidden="true" /> : <Loader size={11} aria-hidden="true" className="pc-badge-icon" />}
      {computerBadgeLabel(badge)}
    </span>
  );
}

/** A step the bot handed to the person on a computer, in Simple mode: what to do, the screen live with both pointers,
 * and Take over and I'm done until the person is done. */
export function ComputerCard({ botId, threadId, bot, place, instruction, badge, showScreen, pending, error, onTakeOver, onDone, still, pointers: givenPointers, children }: {
  botId: string;
  threadId: string;
  bot: BotAvatarProps["bot"] & { name: string };
  place: Surface;
  instruction: string;
  badge: ComputerBadge;
  showScreen: boolean;
  pending: boolean;
  error?: string | null;
  onTakeOver: () => void;
  onDone: () => void;
  still?: string | null;
  pointers?: PcPointers;
  children?: ReactNode;
}) {
  const local = place === "local";
  const frame = usePcFrame(botId, threadId, still);
  const pointers = usePcPointers(botId, threadId, givenPointers);
  const [from, setFrom] = useState<DOMRect | null | undefined>(undefined);
  const title = t("handoff.place.computer");
  return (
    <section className="pc-card" data-pc-card={badge} aria-label={t("computer.pc.cardLabel", { instruction })}>
      <div className="pc-card-head">
        <span className="pc-card-title">{title}</span>
        <ComputerBadgePill badge={badge} />
      </div>
      <p dir="auto" className="pc-card-text">{instruction}</p>
      {showScreen && (local ? (
        <PcScreen frame={frame} pointers={pointers} look={bot} onOpen={setFrom} openLabel={t("computer.pc.openAria", { name: bot.name })} className="pc-screen-card" />
      ) : (
        <div className="pc-screen pc-screen-card">
          <HandoffPreview botId={botId} threadId={threadId} place={place} onOpen={onTakeOver} disabled={pending} still={still}
            label={t("handoff.previewLabel", { name: bot.name, place: handoffPlaceLabel(place) })} />
        </div>
      ))}
      {badge !== "working" && (
        <div className="pc-card-actions">
          <button type="button" onClick={onTakeOver} disabled={pending || badge === "control"} className={cn("pc-button", "pc-button-take")}>{t("handoff.takeOver")}</button>
          <button type="button" onClick={onDone} disabled={pending} aria-busy={pending || undefined} className={cn("pc-button", "pc-button-done")}>{t("handoff.done")}</button>
        </div>
      )}
      {children}
      {error && <p role="alert" className="pc-card-error">{error}</p>}
      {from !== undefined && <PcExpandedView botId={botId} threadId={threadId} bot={bot} from={from} still={still} pointers={givenPointers} onClose={() => setFrom(undefined)} />}
    </section>
  );
}
