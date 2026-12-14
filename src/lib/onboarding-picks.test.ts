// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { onboardingPicks, saveOnboardingPicks, suggestionsFor } from "./onboarding-picks";

beforeEach(() => localStorage.clear());

describe("the welcome's picks", () => {
  it("suggest five bots for the person's work, and a general five before they pick one", () => {
    expect(suggestionsFor(null)).toEqual(["chief", "briefing", "inbox", "deck", "research"]);
    expect(suggestionsFor("sales")).toEqual(["prospector", "inbox", "meetingNotes", "research", "deck"]);
  });

  it("round-trip on this device, dropping a role or an app this version doesn't know", () => {
    expect(onboardingPicks()).toEqual({ role: null, apps: [] });
    saveOnboardingPicks({ role: "design", apps: ["gmail", "notion"] });
    expect(onboardingPicks()).toEqual({ role: "design", apps: ["gmail", "notion"] });
    localStorage.setItem("omb-onboarding-picks", JSON.stringify({ role: "astronaut", apps: ["gmail", "nope"] }));
    expect(onboardingPicks()).toEqual({ role: null, apps: ["gmail"] });
    localStorage.setItem("omb-onboarding-picks", "{");
    expect(onboardingPicks()).toEqual({ role: null, apps: [] });
  });
});
