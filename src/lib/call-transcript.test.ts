import { describe, expect, it } from "vitest";
import type { Message } from "@/state/store";
import { captionSince, EMPTY_LIVE_TRANSCRIPT, foldLiveTranscript, turnsCallLines, type LiveTranscript } from "./call-transcript";

const said = (id: string, role: "user" | "bot", text: string, extra: Partial<Message> = {}): Message => ({ id, role, kind: "text", text, at: 1, ...extra });
const lines = (state: LiveTranscript) => state.lines.map((line) => `${line.who}: ${line.text}`);

describe("turnsCallLines", () => {
  it("lists what was said and answered since the call began, newest last, without cards, tools or automated lines", () => {
    const before = new Set(["old"]);
    const messages: Message[] = [
      said("old", "user", "From before the call"),
      said("u1", "user", "  Hey, can you join the call at 10?  "),
      { id: "tool", role: "bot", kind: "activity", at: 1 } as Message,
      said("b1", "bot", "Of course."),
      said("auto", "user", "A routine ran", { automated: true }),
      said("blank", "bot", "   "),
    ];
    expect(turnsCallLines(messages, before)).toEqual([
      { id: "u1", who: "you", text: "Hey, can you join the call at 10?" },
      { id: "b1", who: "bot", text: "Of course." },
    ]);
  });

  it("keeps only the last lines", () => {
    const messages = Array.from({ length: 6 }, (_, index) => said(`m${index}`, index % 2 ? "bot" : "user", `line ${index}`));
    expect(turnsCallLines(messages, new Set(), 3).map((line) => line.text)).toEqual(["line 3", "line 4", "line 5"]);
  });
});

describe("captionSince", () => {
  it("is the caption after the base, also once the caption has dropped the base's start", () => {
    expect(captionSince("Hello there. Sure thing.", "Hello there.")).toBe(" Sure thing.");
    expect(captionSince("there. Sure thing.", "Hello there.")).toBe(" Sure thing.");
    expect(captionSince("Brand new words", "")).toBe("Brand new words");
    expect(captionSince("Unrelated", "Hello there.")).toBe("Unrelated");
  });
});

describe("foldLiveTranscript", () => {
  it("turns the words heard and the voice's caption into alternating lines", () => {
    let state = foldLiveTranscript(EMPTY_LIVE_TRANSCRIPT, { heard: "", caption: "Hi, I'm here." });
    state = foldLiveTranscript(state, { heard: "Can you share", caption: "Hi, I'm here." });
    state = foldLiveTranscript(state, { heard: "Can you share the deck with the ad agency?", caption: "Hi, I'm here." });
    expect(lines(state)).toEqual(["bot: Hi, I'm here.", "you: Can you share the deck with the ad agency?"]);
    state = foldLiveTranscript(state, { heard: "", caption: "Hi, I'm here. Sure. Heads up," });
    state = foldLiveTranscript(state, { heard: "", caption: "Hi, I'm here. Sure. Heads up, slide 6 has sensitive financials." });
    expect(lines(state)).toEqual([
      "bot: Hi, I'm here.",
      "you: Can you share the deck with the ad agency?",
      "bot: Sure. Heads up, slide 6 has sensitive financials.",
    ]);
    state = foldLiveTranscript(state, { heard: "Good catch, yes", caption: state.caption });
    expect(lines(state).at(-1)).toBe("you: Good catch, yes");
  });

  it("starts a new line for a second thing the person says after the first was cleared", () => {
    let state = foldLiveTranscript(EMPTY_LIVE_TRANSCRIPT, { heard: "One", caption: "" });
    state = foldLiveTranscript(state, { heard: "", caption: "" });
    state = foldLiveTranscript(state, { heard: "Two", caption: "" });
    expect(lines(state)).toEqual(["you: One", "you: Two"]);
  });

  it("returns the same state when nothing changed, and keeps the last lines", () => {
    const once = foldLiveTranscript(EMPTY_LIVE_TRANSCRIPT, { heard: "A", caption: "" });
    expect(foldLiveTranscript(once, { heard: "A", caption: "" })).toBe(once);
    let state = EMPTY_LIVE_TRANSCRIPT;
    for (const word of ["a", "b", "c", "d", "e"]) {
      state = foldLiveTranscript(state, { heard: word, caption: state.caption });
      state = foldLiveTranscript(state, { heard: "", caption: `${state.caption} ${word}!` });
    }
    expect(state.lines).toHaveLength(4);
    expect(lines(state)).toEqual(["you: d", "bot: d!", "you: e", "bot: e!"]);
  });
});
