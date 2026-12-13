import { afterEach, describe, expect, it, vi } from "vitest";
import { cameraAvailable, captureName } from "./ComposerCamera";

afterEach(() => vi.unstubAllGlobals());

describe("ComposerCamera", () => {
  it("names a photo as a JPEG and a scan as a PNG, stamped with the capture time", () => {
    const at = new Date(Date.UTC(2026, 11, 13, 17, 42, 5));
    expect(captureName("photo", at)).toBe("photo-20261213-174205.jpg");
    expect(captureName("scan", at)).toBe("scan-20261213-174205.png");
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
