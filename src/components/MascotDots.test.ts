// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ARRIVAL_SCROLL_MS } from "@/lib/bottom-follow";
import {
  DOT_DIM, DOT_PEAK_PX, DOT_PITCH_PX, DOT_REST_PX, dotColor, GLANCE_LEAD_MS, GLANCE_MS, MASCOT_PX, MascotDots, MORPH_MS,
  nextPhase, UNMORPH_MS, WAVE_MS, WAVE_PEAKS_MS, WAVE_RISE_MS, waveDelayMs,
} from "./MascotDots";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const css = readFileSync("src/styles/mascot-dots.css", "utf8").replace(/\r\n/g, "\n");
const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at) + 1);
};
const keyframes = (name: string) => {
  const at = css.indexOf(`@keyframes ${name} {`);
  expect(at, name).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("\n}", at) + 2);
};

describe("the measured motion", () => {
  it("pins the survey's numbers", () => {
    expect([MASCOT_PX, DOT_REST_PX, DOT_PEAK_PX, DOT_PITCH_PX, DOT_DIM]).toEqual([37, 8.5, 11.5, 13, 0.55]);
    expect([GLANCE_MS, GLANCE_LEAD_MS, MORPH_MS, UNMORPH_MS, WAVE_MS, WAVE_RISE_MS]).toEqual([250, 230, 240, 250, 1550, 300]);
    expect(WAVE_PEAKS_MS).toEqual({ centre: 0, right: 500, left: 1000 });
    expect(ARRIVAL_SCROLL_MS).toBe(350);
  });

  it("runs the wave centre, right, left, each peaking at its time", () => {
    expect([waveDelayMs(0), waveDelayMs(500), waveDelayMs(1000)]).toEqual([-300, -1350, -850]);
    for (const peak of [0, 500, 1000]) expect((((peak - waveDelayMs(peak)) % 1550) + 1550) % 1550).toBe(300);
    const wave = keyframes("md-wave");
    expect(wave).toContain("0% { scale: 0.7391; opacity: 0.55;");
    expect(wave).toContain("19.355% { scale: 1; opacity: 1;");
    expect(wave).toContain("38.71%, 100% { scale: 0.7391; opacity: 0.55; }");
    expect(rule('[data-mascot-dots="dots"] .md-dot')).toContain("animation: md-wave 1550ms linear var(--md-delay) infinite;");
    expect(0.7391 * 11.5).toBeCloseTo(8.5, 2);
  });

  it("folds in 240ms with the 1.56:1 squash at 133ms, and unfolds in 250ms", () => {
    expect(rule('[data-mascot-dots="to-dots"] .md-core')).toContain("animation: md-core-in 240ms linear both;");
    const fold = keyframes("md-core-in");
    expect(fold).toContain("55% { scale: 0.743 0.476; opacity: 1; }");
    expect(0.743 / 0.476).toBeCloseTo(1.56, 2);
    expect(fold).toContain("97%, 100% { scale: 0.311; opacity: 1; }");
    expect(0.311 * 37).toBeCloseTo(11.5, 1);
    expect(rule('[data-mascot-dots="to-face"] .md-core')).toContain("animation: md-core-out 250ms linear both;");
    expect(keyframes("md-eyes-in"), "the eyes roll in from the left").toContain("0%, 30% { translate: -72px 0; opacity: 0; }");
    expect(rule('[data-mascot-dots="glance"] .md-face .gloss-eyes')).toContain("animation: md-eyes-glance 250ms");
  });

  it("lands a reply from 70% over 120ms, ease-out", () => {
    expect(keyframes("md-reply-in")).toContain("from { opacity: 0.7; }");
    expect(rule("[data-simple-rows] .turn-answer > *")).toContain("animation: md-reply-in 120ms ease-out both;");
  });

  it("holds still under both reduced-motion settings", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\[data-mascot-dots="dots"\] \.md-dot \{ animation: none; \}/);
    expect(css).toContain(':root[data-reduced-motion="true"] [data-mascot-dots="dots"] .md-dot { animation: none; }');
    expect(css).toContain(':root[data-mascot-glance]:not([data-reduced-motion="true"]) .gloss-eyes');
  });

  it("is drawn by the app's stylesheet", () => {
    expect(readFileSync("src/styles.css", "utf8")).toContain('@import "./styles/mascot-dots.css";');
  });
});

describe("nextPhase", () => {
  it("folds and unfolds, glancing first only when asked", () => {
    expect(nextPhase("face", true, true)).toBe("glance");
    expect(nextPhase("face", true, false)).toBe("to-dots");
    expect(nextPhase("dots", false, false)).toBe("to-face");
    expect(nextPhase("dots", true, false)).toBe("dots");
  });

  it("jumps to the end when the state changes mid-fold, never queuing", () => {
    expect(nextPhase("to-dots", false, false)).toBe("face");
    expect(nextPhase("glance", false, false)).toBe("face");
    expect(nextPhase("to-face", true, true)).toBe("dots");
  });
});

describe("dotColor", () => {
  it("is the bot's plain colour, mixed toward ink only when it would vanish", () => {
    expect(dotColor({ color: "orange", mascotBodyColor: "#ec9a3a" })).toBe("#ec9a3a");
    expect(dotColor({ color: "orange", mascotBodyColor: "#050505" })).toBe("color-mix(in srgb, #050505 50%, var(--color-ink))");
    expect(dotColor({ color: "orange", mascotBodyColor: "#fafafa" })).toBe("color-mix(in srgb, #fafafa 50%, var(--color-ink))");
    expect(dotColor({ color: "orange", mascotBodyColor: "ink" })).toBe("var(--color-ink)");
  });
});

describe("MascotDots", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });
  const face = createElement("i", { "data-face": "" });
  const draw = (props: { dots: boolean; glance?: boolean; off?: boolean; size?: number }) =>
    act(() => root.render(createElement(MascotDots, { color: "#ec9a3a", ...props, children: face })));
  const box = () => host.querySelector<HTMLElement>("[data-mascot-dots]");
  const end = (animationName: string) => act(() => {
    const event = new Event("animationend", { bubbles: true }) as Event & { animationName: string };
    Object.defineProperty(event, "animationName", { value: animationName });
    box()!.querySelector(".md-core, .md-lead")!.dispatchEvent(event);
  });

  it("glances, folds, then waves, each step started by the end of the one before", () => {
    draw({ dots: true, glance: true });
    expect(box()!.dataset.mascotDots).toBe("glance");
    expect(host.querySelector("[data-face]")).not.toBeNull();
    end("md-glance-lead");
    expect(box()!.dataset.mascotDots).toBe("to-dots");
    expect(box()!.hasAttribute("data-md-glanced"), "the eyes leave from where the glance put them").toBe(true);
    end("md-core-in");
    expect(box()!.dataset.mascotDots).toBe("dots");
    expect(host.querySelector("[data-face]")).toBeNull();
    expect([...host.querySelectorAll("[data-md-dot]")].map((dot) => dot.getAttribute("data-md-dot"))).toEqual(["left", "right", "centre"]);
    draw({ dots: false });
    expect(box()!.dataset.mascotDots).toBe("to-face");
    end("md-core-out");
    expect(box()!.dataset.mascotDots).toBe("face");
    expect(host.querySelector("[data-md-dot]")).toBeNull();
  });

  it("ignores the mascot's own animations ending", () => {
    draw({ dots: false });
    draw({ dots: true });
    end("gloss-blink");
    expect(box()!.dataset.mascotDots).toBe("to-dots");
  });

  it("scales to its size, and draws the mascot alone when off", () => {
    draw({ dots: false, size: 30 });
    expect(box()!.style.getPropertyValue("--md-size")).toBe("30px");
    expect(Number(box()!.style.getPropertyValue("--md-scale"))).toBeCloseTo(30 / 37, 5);
    draw({ dots: true, off: true });
    expect(box()).toBeNull();
    expect(host.querySelector("[data-face]")).not.toBeNull();
  });
});
