import { flushSync } from "react-dom";
import { reducedMotion } from "@/lib/onboarding";

/** An attribute set on the document element while one transition runs, for the stylesheet to pick its animation by. */
export interface ViewTransitionMark {
  name: string;
  value: string;
}

const latestRun = new Map<string, number>();

/** Runs `update` inside a view transition, or at once with reduced motion or where the browser has none. */
export function withViewTransition(update: () => void, mark?: ViewTransitionMark): ViewTransition | null {
  if (reducedMotion() || typeof document.startViewTransition !== "function") {
    update();
    return null;
  }
  if (!mark) return document.startViewTransition(() => { flushSync(update); });
  const root = document.documentElement;
  const run = (latestRun.get(mark.name) ?? 0) + 1;
  latestRun.set(mark.name, run);
  root.setAttribute(mark.name, mark.value);
  const transition = document.startViewTransition(() => { flushSync(update); });
  transition.ready.catch(() => {});
  void transition.finished.catch(() => {}).finally(() => {
    if (latestRun.get(mark.name) === run) root.removeAttribute(mark.name);
  });
  return transition;
}
