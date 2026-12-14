import { useEffect, useState } from "react";

import { readAdvancedMode } from "@/lib/interface-mode";
import { productName } from "@/lib/brand";

import { MausAvatar } from "../Avatar";
import { Layer } from "../Layer";

export const SPLASH_MS = 2500;
export const SPLASH_SEEN_KEY = "omb-launch-splash-seen";
const DISMISS_KEYS: ReadonlySet<string> = new Set(["Escape", "Enter", " "]);

export function launchSplashDue(storage: Pick<Storage, "getItem"> | null, automated: boolean, advanced: boolean): boolean {
  if (automated || advanced) return false;
  try {
    return storage?.getItem(SPLASH_SEEN_KEY) !== "1";
  } catch {
    return false;
  }
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function LaunchSplash() {
  const [shown, setShown] = useState(() => launchSplashDue(sessionStore(), navigator.webdriver === true, readAdvancedMode()));
  useEffect(() => {
    if (!shown) return;
    try {
      sessionStore()?.setItem(SPLASH_SEEN_KEY, "1");
    } catch {
      // setItem throws when the browser's storage is full; the splash then shows again on the next load.
    }
    const end = () => setShown(false);
    const timer = setTimeout(end, SPLASH_MS);
    const onKey = (event: KeyboardEvent) => {
      if (!DISMISS_KEYS.has(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      end();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [shown]);
  if (!shown) return null;
  return (
    <Layer>
      <div data-launch-splash data-skin="midnight" role="img" aria-label={productName()} onClick={() => setShown(false)}>
        <MausAvatar color="chrome" size={58} state="idle" animated={false} trackPointer={false} />
      </div>
    </Layer>
  );
}
