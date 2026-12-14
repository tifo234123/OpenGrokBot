// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mode = vi.hoisted(() => ({ advanced: false }));
vi.mock("@/lib/interface-mode", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/interface-mode")>(),
  useAdvancedMode: () => mode.advanced,
}));

const { AttachmentGallery } = await import("./AttachmentGallery");
const { imageShape } = await import("./AttachmentPreview");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const message = { threadId: "t", messageId: "m" };
const picture = "/store/123e4567-e89b-42d3-a456-426614174000.png";
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mode.advanced = false;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const draw = async (images: string[], width: number, height: number) => {
  await act(async () => root.render(createElement(AttachmentGallery, { images, message, beneath: true })));
  for (const img of host.querySelectorAll("img")) {
    Object.defineProperty(img, "naturalWidth", { value: width });
    Object.defineProperty(img, "naturalHeight", { value: height });
    await act(async () => { img.dispatchEvent(new Event("load")); });
  }
};
const shot = () => host.querySelector<HTMLElement>("[data-reply-shot]");

describe("a lone picture beneath a reply", () => {
  it.each([
    [1600, 900, "wide"],
    [1300, 1000, "wide"],
    [1299, 1000, "even"],
    [800, 800, "even"],
    [900, 1600, "tall"],
  ] as const)("calls a %i by %i picture %s", (width, height, shape) => {
    expect(imageShape({ width, height })).toBe(shape);
  });

  it("marks a landscape picture wide, for the 16:9 card", async () => {
    await draw([picture], 1600, 900);
    expect(shot()!.firstElementChild!.getAttribute("data-image-shape")).toBe("wide");
  });

  it("gives a portrait picture and a near-square chart their own shape, uncropped", async () => {
    await draw([picture], 900, 1600);
    const tall = shot()!.firstElementChild as HTMLElement;
    expect(tall.getAttribute("data-image-shape")).toBe("tall");
    expect(Number.parseFloat(tall.style.aspectRatio)).toBe(0.5625);
    await act(async () => root.render(null));
    await draw([picture], 1000, 900);
    const even = shot()!.firstElementChild as HTMLElement;
    expect(even.getAttribute("data-image-shape")).toBe("even");
    expect(Number.parseFloat(even.style.aspectRatio)).toBeCloseTo(1.1111, 3);
  });

  it("stays a small thumbnail in Advanced mode, a tall one cropped to 3:5 as before", async () => {
    mode.advanced = true;
    await draw([picture], 900, 1600);
    expect(shot()).toBeNull();
    const thumb = host.querySelector("img")!.closest("[data-image-shape]")!;
    expect(thumb.className.split(" ")).toEqual(expect.arrayContaining(["h-24", "w-auto", "max-w-48", "rounded-2xl", "border-0"]));
    expect(thumb.className).not.toContain("size-full");
    expect(Number.parseFloat((thumb as HTMLElement).style.aspectRatio)).toBe(0.6);
  });
});
