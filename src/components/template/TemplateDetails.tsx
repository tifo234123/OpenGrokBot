import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Settings, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { usePopoverDismiss } from "@/hooks/use-popover-dismiss";
import { askBot, creditShown, templateDetails } from "@/lib/template-share";
import { useStoreDispatch } from "@/state/store-select";
import { TEMPLATE_UPDATE_MESSAGE, type TemplateDetails } from "../../../shared/share-card";
import { CopyLinkButton, Face, type TemplateActions } from "../TemplateCard";

const WIDTH = 340;
const GAP = 8;
const EDGE = 12;

type Box = { left: number; right: number; top: number; bottom: number };

/** Where the popover sits: beside its card, level with the card's top, where the window has room at the card's end, so
 * the messages under the card stay readable; else under its button, else above it; always inside the window. */
export function detailsPlacement(anchor: Box, height: number, viewport: { width: number; height: number }, rtl = false, card?: Box): { left: number; top: number } {
  const side = card && (rtl ? card.left - GAP - WIDTH : card.right + GAP);
  if (card && side !== undefined && side >= EDGE && side + WIDTH <= viewport.width - EDGE) {
    return { left: side, top: Math.max(EDGE, Math.min(card.top, viewport.height - EDGE - height)) };
  }
  const start = rtl ? anchor.right - WIDTH : anchor.left;
  const left = Math.max(EDGE, Math.min(start, viewport.width - WIDTH - EDGE));
  const below = anchor.bottom + GAP;
  const top = below + height <= viewport.height - EDGE ? below : Math.max(EDGE, anchor.top - GAP - height);
  return { left, top };
}

function Row({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-b border-hairline/50 last:border-b-0">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((shown) => !shown)}
        className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-start transition-colors duration-[120ms] hover:bg-ink/[0.04] motion-reduce:transition-none">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium leading-[18px] text-ink">{label}</span>
          <span dir="auto" className="block truncate text-[12px] leading-4 text-ink-tertiary">{value}</span>
        </span>
        <ChevronRight size={14} aria-hidden="true" className={cn("shrink-0 text-ink-tertiary transition-transform duration-[120ms] motion-reduce:transition-none rtl:-scale-x-100", open && "rotate-90")} />
      </button>
      <div id={id} hidden={!open} className="px-3 pb-3 text-[13px] leading-[18px] text-ink-secondary">{children}</div>
    </div>
  );
}

const text = (value: string) => <p dir="auto" className="whitespace-pre-wrap break-words">{value}</p>;

function Rows({ details }: { details: TemplateDetails }) {
  const lead = details.bots[0];
  const none = t("template.simple.none");
  const instructions = [lead?.description, lead?.instructions].filter((part) => part?.trim()).join("\n\n");
  return (
    <div data-template-detail-rows="" className="mt-3 overflow-hidden rounded-xl bg-ink/[0.04]">
      <Row label={t("template.simple.context")} value={t("template.simple.contextLine")}>
        {instructions ? text(instructions) : <p>{none}</p>}
        {details.skills.length > 0 && <ul className="mt-2 flex flex-col gap-1">{details.skills.map((skill) => (
          <li key={skill.name} dir="auto"><span className="font-medium text-ink">{skill.name}</span>{skill.description && ` · ${skill.description}`}</li>
        ))}</ul>}
      </Row>
      <Row label={t("template.simple.routines")} value={details.routines.map((routine) => routine.name).join(", ") || none}>
        {details.routines.length ? <ul className="flex flex-col gap-2">{details.routines.map((routine, index) => (
          <li key={`${routine.name}-${index}`}><div dir="auto" className="font-medium text-ink">{routine.name}</div>{text(routine.prompt)}</li>
        ))}</ul> : <p>{none}</p>}
      </Row>
      <Row label={t("template.simple.integrations")} value={details.apps.map((app) => app.label).join(", ") || none}>
        {details.apps.length ? <ul className="flex flex-col gap-1">{details.apps.map((app, index) => (
          <li key={`${app.label}-${index}`} dir="auto"><span className="font-medium text-ink">{app.label}</span>{app.reason && ` · ${app.reason}`}</li>
        ))}</ul> : <p>{none}</p>}
      </Row>
    </div>
  );
}

/** View details on Simple mode's template card: who made it, what it brings, Copy link once published, and behind the
 * gear Update bot and Delete template. */
export function TemplateDetailsPopover({ actions, anchor, botId, threadId, onClose }: {
  actions: TemplateActions; anchor: HTMLElement | null; botId?: string; threadId?: string; onClose: () => void;
}) {
  const { card } = actions;
  const dispatch = useStoreDispatch();
  const [details, setDetails] = useState<TemplateDetails | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<"main" | "settings">("main");
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const inside = useMemo(() => ({ contains: (target: unknown) => Boolean(root.current?.contains(target as Node) || anchor?.contains(target as Node)) }), [anchor]);
  usePopoverDismiss(true, useRef(inside), onClose);

  useEffect(() => {
    let live = true;
    templateDetails(card.id).then((answer) => { if (live) setDetails(answer.details); },
      (cause: unknown) => { if (live) setError(cause instanceof Error && cause.message ? cause.message : t("template.failed")); });
    return () => { live = false; };
  }, [card.id]);
  useEffect(() => { if (card.status === "gone") onClose(); }, [card.status, onClose]);
  useLayoutEffect(() => {
    const measure = () => {
      if (!anchor || !root.current) return;
      setPlace(detailsPlacement(anchor.getBoundingClientRect(), root.current.offsetHeight, { width: window.innerWidth, height: window.innerHeight },
        getComputedStyle(anchor).direction === "rtl", anchor.closest("[data-template-card]")?.getBoundingClientRect()));
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [anchor, details, view, error]);

  const lead = card.avatars[0];
  const by = creditShown(card.publishedBy) ?? creditShown(actions.author);
  const about = details?.bots[0]?.description?.trim() || card.tagline;
  return createPortal(
    <div ref={root} role="dialog" aria-labelledby={titleId} data-template-details-popover={view}
      style={{ width: WIDTH, left: place?.left ?? -9999, top: place?.top ?? 0 }}
      className="template-details popover-surface fixed z-50 max-h-[min(560px,calc(100vh-24px))] overflow-y-auto rounded-xl border border-hairline/50 bg-menu p-4 shadow-lg">
      {view === "main" ? <>
        <button type="button" onClick={() => setView("settings")} aria-label={t("template.simple.settings")} title={t("template.simple.settings")}
          className="absolute end-2 top-2 flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors duration-[120ms] hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none">
          <Settings size={16} aria-hidden="true" />
        </button>
        {lead && <Face avatar={lead} size={44} />}
        <h2 id={titleId} dir="auto" className="mt-2 truncate pe-8 text-[15px] font-semibold leading-[22px] text-ink">{card.name}</h2>
        {by && <p dir="auto" data-template-by className="truncate text-[12px] leading-4 text-ink-tertiary">{t("template.simple.by", { name: by })}</p>}
        {about && <p dir="auto" className="mt-2 text-[13px] leading-[18px] text-ink-secondary">{about}</p>}
        {details ? <Rows details={details} />
          : error ? <p role="alert" className="mt-3 text-[13px] text-danger">{error}</p>
          : <p role="status" className="mt-3 flex items-center gap-2 text-[13px] text-ink-secondary"><Loader2 size={14} aria-hidden="true" className="template-card-spin" />{t("template.loading")}</p>}
        {card.status === "published" && card.link && <div className="mt-3 flex justify-end">
          <CopyLinkButton link={card.link} className="ui-button ui-button-pill" />
        </div>}
      </> : <>
        <div className="-ms-2 -mt-2 flex items-center gap-1">
          <button type="button" onClick={() => setView("main")} aria-label={t("template.simple.back")} title={t("template.simple.back")}
            className="flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors duration-[120ms] hover:bg-ink/[0.06] hover:text-ink motion-reduce:transition-none">
            <ChevronLeft size={16} aria-hidden="true" className="rtl:-scale-x-100" />
          </button>
          <h2 id={titleId} className="text-[15px] font-semibold leading-[22px] text-ink">{t("template.simple.settings")}</h2>
        </div>
        <div className="mt-3 flex flex-col items-center gap-3">
          {lead && <Face avatar={lead} size={56} />}
          {botId && <button type="button" data-template-update className="ui-button ui-button-pill w-full"
            onClick={() => { onClose(); askBot(dispatch, botId, threadId, TEMPLATE_UPDATE_MESSAGE); }}>
            <RefreshCw size={14} aria-hidden="true" />{t("template.simple.updateBot")}
          </button>}
          <p className="text-center text-[12px] leading-4 text-ink-tertiary">{t("template.simple.deleteWarning")}</p>
          <button type="button" data-template-delete disabled={actions.busy !== null} onClick={() => void actions.remove()}
            className="template-delete flex h-8 w-full items-center justify-center gap-1.5 rounded-full bg-danger px-3 text-[13px] font-medium text-danger-ink transition-[filter] duration-[120ms] hover:brightness-110 disabled:opacity-50 motion-reduce:transition-none">
            {actions.busy === "delete" ? <Loader2 size={14} aria-hidden="true" className="template-card-spin" /> : <Trash2 size={14} aria-hidden="true" />}
            {t("template.simple.delete")}
          </button>
        </div>
      </>}
    </div>,
    document.body,
  );
}
