import { withViewTransition } from "../onboarding/view-transition";

const HERO_PARTS = {
  header: ["[data-chathead-pill-slot] [data-bot-hero-mascot]", "[data-chathead-pill-slot] [data-bot-hero-name]"],
  panel: ["#bot-panel [data-panel-avatar]", "#bot-panel [data-panel-name-row] h2"],
} as const;

type Side = keyof typeof HERO_PARTS;

const shows = (side: Side) => HERO_PARTS[side].every((selector) => document.querySelector(selector) !== null);

let running = false;

function travel(from: Side, update: () => void): void {
  const to: Side = from === "panel" ? "header" : "panel";
  if (typeof document === "undefined" || running || (document as { activeViewTransition?: unknown }).activeViewTransition || !shows(from) || (from === "header" && shows("panel"))) {
    update();
    return;
  }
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
    if (!shows(to)) transition.skipTransition();
  }, () => {});
  transition.ready.catch(() => {});
  void transition.finished.catch(() => {}).finally(done);
}

/** Runs `open`, which shows the bot panel, while the chat header's mascot grows into the panel's avatar and the name
 * moves from the pill to the panel's title. It is a plain open when the header or the panel lacks either part, under
 * reduced motion, when the panel is already there, or while another view transition runs (only one can run at a time,
 * and starting a second would skip the first). */
export function openBotPanelWithHero(open: () => void): void {
  travel("header", open);
}

/** Runs `close`, which takes the bot panel away, playing `openBotPanelWithHero` back; a plain close in the same cases. */
export function closeBotPanelWithHero(close: () => void): void {
  travel("panel", close);
}
