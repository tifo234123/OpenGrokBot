import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hook = vi.hoisted(() => ({
  snapshot: undefined as undefined | (() => boolean),
}));

vi.mock("react", () => ({
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => boolean) => {
    hook.snapshot = snapshot;
    return snapshot();
  },
}));

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

let local: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  vi.resetModules();
  local = memoryStorage();
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("window", new EventTarget());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("color my messages", () => {
  it("is on in Simple mode until the person turns it off", async () => {
    local.setItem("omb-advanced-mode", "0");
    const preference = await import("./user-bubble-preference");
    expect(preference.readColorUserBubbles()).toBe(true);
    expect(preference.useColorUserBubbles()).toBe(true);
    local.setItem(preference.USER_BUBBLE_COLOR_KEY, "0");
    expect(preference.readColorUserBubbles()).toBe(false);
    expect(preference.useColorUserBubbles()).toBe(false);
    local.setItem(preference.USER_BUBBLE_COLOR_KEY, "1");
    expect(preference.readColorUserBubbles()).toBe(true);
  });

  it("is off in Advanced mode until the person turns it on", async () => {
    local.setItem("omb-advanced-mode", "1");
    const preference = await import("./user-bubble-preference");
    expect(preference.readColorUserBubbles()).toBe(false);
    expect(preference.useColorUserBubbles()).toBe(false);
    local.setItem(preference.USER_BUBBLE_COLOR_KEY, "1");
    expect(preference.readColorUserBubbles()).toBe(true);
    expect(preference.useColorUserBubbles()).toBe(true);
    local.setItem(preference.USER_BUBBLE_COLOR_KEY, "0");
    expect(preference.readColorUserBubbles()).toBe(false);
  });

  it("draws the skin's own bubble in Simple mode under Carbon and Onyx until the person turns colour on", async () => {
    local.setItem("omb-advanced-mode", "0");
    vi.stubGlobal("document", { documentElement: { dataset: { skin: "carbon" } } });
    const preference = await import("./user-bubble-preference");
    expect(preference.readColorUserBubbles()).toBe(false);
    expect(preference.useColorUserBubbles()).toBe(false);
    document.documentElement.dataset.skin = "midnight";
    expect(preference.readColorUserBubbles()).toBe(true);
    document.documentElement.dataset.skin = "onyx";
    local.setItem(preference.USER_BUBBLE_COLOR_KEY, "1");
    expect(preference.readColorUserBubbles()).toBe(true);
  });

  it("follows the mode when this device's storage cannot be read, which is Simple", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => {} });
    const preference = await import("./user-bubble-preference");
    expect(preference.readColorUserBubbles()).toBe(true);
  });

  it("remembers the choice on this device", async () => {
    let preference = await import("./user-bubble-preference");
    preference.setColorUserBubbles(true);
    expect(local.getItem(preference.USER_BUBBLE_COLOR_KEY)).toBe("1");
    vi.resetModules();
    preference = await import("./user-bubble-preference");
    local.setItem("omb-advanced-mode", "1");
    expect(preference.readColorUserBubbles()).toBe(true);
    preference.setColorUserBubbles(false);
    expect(local.getItem(preference.USER_BUBBLE_COLOR_KEY)).toBe("0");
    expect(preference.readColorUserBubbles()).toBe(false);
  });
});
