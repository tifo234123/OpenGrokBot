import { withViewTransition } from "../onboarding/view-transition";

/** The two parts that travel, on each side. bot-settings.css names them for the side `data-bot-hero` says is shown. */
export const BOT_HERO_HOOKS = {
  header: ["[data-chathead-pill-slot] [data-bot-hero-avatar]", "[data-chathead-pill-slot] [data-bot-hero-name]"],
  panel: ["#bot-panel [data-panel-avatar]", "#bot-panel [data-panel-name-row] h2"],
} as const;

type Side = keyof typeof BOT_HERO_HOOKS;

const hooked = (side: Side) => BOT_HERO_HOOKS[side].every((selector) => document.querySelector(selector) !== null);

let running = false;

/** The chat header's mascot grows into the bot panel's avatar and the name moves from the pill to the title; closing
 * the panel plays it back. A side without both hooks, or a transition already running (only one can run at a time,
 * and starting another skips it), makes it a plain open or close. */
export function withBotHero(update: () => void): void {
  if (typeof document === "undefined" || running || (document as { activeViewTransition?: unknown }).activeViewTransition) {
    update();
    return;
  }
  const from: Side | null = hooked("panel") ? "panel" : hooked("header") ? "header" : null;
  if (!from) {
    update();
    return;
  }
  const to: Side = from === "panel" ? "header" : "panel";
  const root = document.documentElement;
  root.dataset.botHero = from;
  running = true;
  const transition = withViewTransition(() => {
    root.dataset.botHero = to;
    update();
  });
  const done = () => {
    running = false;
    delete root.dataset.botHero;
  };
  if (!transition) {
    done();
    return;
  }
  void transition.updateCallbackDone.then(() => {
    if (!hooked(to)) transition.skipTransition();
  }, () => {});
  transition.ready.catch(() => {});
  void transition.finished.catch(() => {}).finally(done);
}
