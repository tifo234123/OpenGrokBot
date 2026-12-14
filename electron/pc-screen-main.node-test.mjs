import assert from "node:assert/strict";
import test from "node:test";
import { createPcScreenMain, cursorOn, nativeBounds, pickDisplay, PC_CURSOR, PC_CURSOR_REQUEST, PC_FRAME, PC_FRAME_REQUEST } from "./pc-screen-main.mjs";

const PRIMARY = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } };
const SECOND = { id: 2, bounds: { x: 1920, y: 0, width: 1707, height: 960 } };

function fakeScreen(cursor = { x: 100, y: 100 }) {
  return {
    cursor,
    getCursorScreenPoint() { return this.cursor; },
    getDisplayNearestPoint: (point) => (point.x >= 1920 ? SECOND : PRIMARY),
    screenToDipPoint: (point) => ({ x: 1920 + (point.x - 1920) / 1.5, y: point.y / 1.5 }),
    dipToScreenRect: (_window, rect) => (rect.x >= 1920 ? { x: 1920, y: 0, width: 2560, height: 1440 } : rect),
  };
}

const image = (bytes) => ({ isEmpty: () => false, toJPEG: () => Buffer.from(bytes) });

test("picks the display the driver last acted on, else the one under the cursor", () => {
  const screen = fakeScreen({ x: 10, y: 10 });
  assert.equal(pickDisplay(screen, { x: 3200, y: 720 }, "win32").id, 2);
  assert.equal(pickDisplay(screen, undefined, "win32").id, 1);
});

test("gives the cursor as fractions of the shown display, null off it", () => {
  assert.deepEqual(cursorOn(SECOND, { x: 1920 + 1707 / 2, y: 480 }), { x: 0.5, y: 0.5 });
  assert.equal(cursorOn(SECOND, { x: 100, y: 100 }), null);
});

test("names a 150% display's physical pixels on Windows and its points elsewhere", () => {
  assert.deepEqual(nativeBounds(fakeScreen(), SECOND, "win32"), { x: 1920, y: 0, width: 2560, height: 1440 });
  assert.deepEqual(nativeBounds(fakeScreen(), SECOND, "darwin"), SECOND.bounds);
});

test("answers a frame request with a JPEG of the chosen display, then says when nothing changed", async () => {
  const bytes = "one";
  const asked = [];
  const desktopCapturer = { getSources: async (options) => { asked.push(options); return [{ display_id: "1", thumbnail: image("x") }, { display_id: "2", thumbnail: image(bytes) }]; } };
  const main = createPcScreenMain({ desktopCapturer, screen: fakeScreen({ x: 2000, y: 10 }), platform: "win32" });
  const posted = [];
  const proc = { postMessage: (message) => posted.push(message) };
  assert.equal(main.receive(proc, { type: PC_FRAME_REQUEST, requestId: "r1" }), true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(posted[0].type, PC_FRAME);
  assert.equal(posted[0].requestId, "r1");
  assert.equal(posted[0].png, Buffer.from("one").toString("base64"));
  assert.equal(posted[0].display.id, 2);
  assert.deepEqual(asked[0].thumbnailSize, { width: 1280, height: 720 });
  main.receive(proc, { type: PC_FRAME_REQUEST, requestId: "r2" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(posted[1].unchanged, true);
  main.receive(proc, { type: PC_CURSOR_REQUEST, requestId: "r3" });
  assert.equal(posted[2].type, PC_CURSOR);
  assert.ok(posted[2].cursor);
});

test("captures nothing on Linux, whose preview has its own path", async () => {
  const main = createPcScreenMain({ desktopCapturer: { getSources: async () => { throw new Error("not asked"); } }, screen: fakeScreen(), platform: "linux" });
  const posted = [];
  main.receive({ postMessage: (message) => posted.push(message) }, { type: PC_FRAME_REQUEST, requestId: "r" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(posted, [{ type: PC_FRAME, requestId: "r" }]);
});

test("leaves every other message alone", () => {
  const main = createPcScreenMain({ desktopCapturer: {}, screen: fakeScreen() });
  assert.equal(main.receive({ postMessage() { throw new Error("posted"); } }, { type: "openmausbot:local-computer" }), false);
  assert.equal(main.receive({ postMessage() {} }, null), false);
});
