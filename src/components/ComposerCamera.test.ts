import { afterEach, describe, expect, it, vi } from "vitest";
import { cameraAvailable, captureName, scanPixels } from "./ComposerCamera";

afterEach(() => vi.unstubAllGlobals());

describe("ComposerCamera", () => {
  it("names a photo as a JPEG and a scan as a PNG, stamped with the capture time", () => {
    const at = new Date(Date.UTC(2026, 11, 13, 17, 42, 5));
    expect(captureName("photo", at)).toBe("photo-20261213-174205.jpg");
    expect(captureName("scan", at)).toBe("scan-20261213-174205.png");
  });

  it("turns a scanned frame grey with its contrast raised, and leaves its alpha alone", () => {
    const pixels = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 200, 100, 150, 200, 255, 128, 128, 128, 10, 60, 60, 60, 255]);
    scanPixels(pixels);
    expect([...pixels]).toEqual([255, 255, 255, 255, 0, 0, 0, 200, 160, 160, 160, 255, 138, 138, 138, 10, 39, 39, 39, 255]);
  });

  it("offers the camera in a browser that has one, and never in the desktop app", () => {
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    vi.stubGlobal("window", {});
    expect(cameraAvailable()).toBe(true);
    vi.stubGlobal("window", { ogb: { platform: "darwin" } });
    expect(cameraAvailable()).toBe(false);
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    expect(cameraAvailable()).toBe(false);
  });
});
