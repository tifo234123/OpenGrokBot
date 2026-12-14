// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComposerCamera } from "./ComposerCamera";

type FakeStream = { getTracks: () => { stop: ReturnType<typeof vi.fn> }[] };

function fakeStream(): FakeStream {
  const track = { stop: vi.fn() };
  return Object.assign(new MediaStream(), { getTracks: () => [track] }) as unknown as FakeStream;
}

let root: Root;
let container: HTMLDivElement;
let streams: FakeStream[];
let open: ReturnType<typeof vi.fn>;
let finishFrame: ((blob: Blob | null) => void) | null;
let holdFrame: boolean;
let made: string[];
let revoked: string[];

const settle = async () => {
  for (let turn = 0; turn < 3; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    flushSync(() => {});
  }
};
const stops = (stream: FakeStream) => stream.getTracks()[0]!.stop.mock.calls.length;
const captureButton = () => document.body.querySelector<HTMLButtonElement>("[data-camera-capture]");
const video = () => document.body.querySelector<HTMLVideoElement>("video")!;
const reportSize = (width: number, height: number) => {
  Object.defineProperty(video(), "videoWidth", { configurable: true, value: width });
  Object.defineProperty(video(), "videoHeight", { configurable: true, value: height });
  flushSync(() => video().dispatchEvent(new Event("loadedmetadata")));
};
const mount = () => flushSync(() => root.render(createElement(ComposerCamera, { mode: "photo", onTaken: () => {}, onClose: () => {} })));
const goLive = async () => {
  mount();
  await settle();
  reportSize(640, 480);
};
const press = (button: HTMLButtonElement | null | undefined) => flushSync(() => button!.click());

beforeEach(() => {
  streams = [];
  finishFrame = null;
  holdFrame = false;
  made = [];
  revoked = [];
  open = vi.fn(async () => {
    streams.push(fakeStream());
    return streams.at(-1);
  });
  vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: open } });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: () => {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData: () => {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => {
    if (holdFrame) finishFrame = done;
    else done(new Blob(["frame"]));
  });
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    made.push(`blob:${made.length + 1}`);
    return made.at(-1)!;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => { revoked.push(url); });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  flushSync(() => root.unmount());
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the composer's camera", () => {
  it("keeps the capture button off until the video reports its size", async () => {
    mount();
    await settle();
    expect(open).toHaveBeenCalledOnce();
    expect(captureButton()!.disabled).toBe(true);
    reportSize(0, 0);
    expect(captureButton()!.disabled).toBe(true);
    reportSize(640, 480);
    expect(captureButton()!.disabled).toBe(false);
  });

  it("stops the camera once a frame is taken and opens it again on Retake", async () => {
    await goLive();
    press(captureButton());
    await settle();
    expect(document.body.querySelector("img")?.getAttribute("src")).toBe("blob:1");
    expect(stops(streams[0]!)).toBe(1);
    expect(open).toHaveBeenCalledOnce();
    press([...document.body.querySelectorAll("button")].find((button) => button.textContent === "Retake"));
    await settle();
    expect(open).toHaveBeenCalledTimes(2);
    expect(revoked).toEqual(["blob:1"]);
    expect(captureButton()!.disabled).toBe(true);
    expect(stops(streams[1]!)).toBe(0);
  });

  it("stops the camera when the dialog goes away", async () => {
    await goLive();
    expect(stops(streams[0]!)).toBe(0);
    flushSync(() => root.render(null));
    expect(stops(streams[0]!)).toBe(1);
  });

  it("stops a camera that only opens after the dialog went away", async () => {
    let grant: (stream: FakeStream) => void = () => {};
    open.mockImplementationOnce(() => new Promise<FakeStream>((resolve) => { grant = resolve; }));
    mount();
    flushSync(() => root.render(null));
    const late = fakeStream();
    grant(late);
    await settle();
    expect(stops(late)).toBe(1);
  });

  it("makes no preview of a frame that is ready only after the dialog went away", async () => {
    holdFrame = true;
    await goLive();
    press(captureButton());
    await settle();
    expect(finishFrame).not.toBeNull();
    flushSync(() => root.render(null));
    finishFrame!(new Blob(["frame"]));
    await settle();
    expect(made).toEqual([]);
  });

  it("frees the preview when the dialog goes away with a picture taken", async () => {
    await goLive();
    press(captureButton());
    await settle();
    expect(made).toEqual(["blob:1"]);
    expect(revoked).toEqual([]);
    flushSync(() => root.render(null));
    expect(revoked).toEqual(["blob:1"]);
  });
});
