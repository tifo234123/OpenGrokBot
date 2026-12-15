# Computer use & browser use in OpenMausBot

Decision doc, 2026-08-12. How bots in OpenMausBot get local computer use and
browser use. macOS, Windows x64 and packaged Ubuntu x64 builds use an out-of-the-box,
release-pinned provider; source/dev Ubuntu may use a separately installed provider. Based
on a survey of OSS chat-app MCP hosts, macOS control servers,
browser-automation stacks, and the local `cua` / `axstream` code on this
machine.

## TL;DR architecture

```text
Electron main process
├── CUA host  ──spawns──▶  cua-driver (bundled on macOS, Windows x64 and packaged Ubuntu x64)
│     platform permission boundary               │ private Unix socket / Windows named pipe
├── WebContentsView pool (embedded browser, persist: partitions per bot)
│     driven via webContents.debugger (CDP) — zero-install browser use
└── server/ harness (drivers spawn agent CLIs with --mcp-config)
      ├── computer-proxy-local.ts  ──▶ forwards MCP tool calls to driver socket
      └── computer-proxy.ts (existing) ──▶ remote/cloud Boat computer
```

- **Plugins = MCP servers over stdio.** The Plugins panel toggles which MCP
  servers get injected into each bot's `--mcp-config`. Same pattern as Claude
  Desktop / Cherry Studio / LibreChat.
- **Local desktop use = `cua-driver`**. macOS packages the Rust Mach-O in app
  Resources; Windows x64 packages `cua-driver.exe`, its background helper and the
  matching UniFFI SDK outside ASAR; Ubuntu x64 packages the certified 0.63.3 ELF
  plus its cursor-theme sidecar outside ASAR. Each remains paired with the
  application release. The Linux support applies to the Ubuntu 24.04 GNOME/Xorg
  beta and guarded GNOME/Wayland beta;
  remote/cloud Boat computers and the isolated Local VM remain separate providers.
  NOT Swift — the Swift file everyone remembers
  (`examples/embedded-host-macos/ExampleAgentHarness.swift`) is a 165-line
  reference host showing the embedding pattern, not the driver.
- **Browser use = the app's own Chromium first.** Electron *is* Chromium;
  embed pages in `WebContentsView` and drive them via the built-in
  `webContents.debugger` CDP transport. No Chrome dependency, no 281MB
  Playwright download, and the user watches the bot browse inside the chat.

Windows supports **This computer** through the app-owned embedded
CUA host. It uses a private named pipe and does not adopt a separately running
Cua driver. The Windows packager checks the SHA-256 of newly downloaded upstream
ZIPs and checks executable versions against the SDK before staging. Cached,
native-package and `CUA_DRIVER_PATH` executables receive the version check,
without that ZIP checksum check. See
[`scripts/prepare-cua-win.mjs`](../scripts/prepare-cua-win.mjs) and the Windows
`extraResources` in [`electron-builder.yml`](../electron-builder.yml). The
Windows CUA host smoke job in [CI](../.github/workflows/ci.yml) exercises the
staged host and read-only lending. Preview-only screen capture is a separate
capability and is currently unavailable on Windows.

## Local desktop use: CUA only — Electron owns the driver lifecycle

**Decision (Milind, 2026-08-12): CUA is the ONLY local desktop-control provider.
No cliclick, no robotjs/nut.js, no Python computer-server, no fallbacks.**
All local desktop-control and input actions go through the validated
`cua-driver` binary. Linux screen preview uses the supported Xorg or
user-initiated XDG portal capture path and is not a control provider. This rule
does not replace remote/cloud boats or the isolated Local VM provider. Local
alternatives evaluated and rejected:

The Ubuntu GNOME beta uses the same official CUA provider with the Phase 5
supply-chain contract tracked in [#113](https://github.com/milind-soni/OpenMausBot/issues/113): pinned archive
and inner hashes, exact archive allowlist, outside-ASAR resources, full notices/SBOM, no runtime download/update,
and fail-closed packaged discovery. Electron still owns a private embedded daemon/socket, and the harness only
receives the validated MCP proxy contract. Xorg is tracked in [#79](https://github.com/milind-soni/OpenMausBot/issues/79);
GNOME/Wayland additionally requires WinRects v8 plus the exact Cua health-report contract tracked in
[#109](https://github.com/milind-soni/OpenMausBot/issues/109).

| Option | Verdict |
| --- | --- |
| cua `computer-server` (Python/FastAPI) | ✗ 200MB+ frozen Python, second TCC prompt under wrong identity |
| axstream / cliclick / robotjs-class | ✗ rejected — CUA-only policy |
| **cua-driver binary, embedded mode** | ✓ THE provider: one contract, 20+ tools, its own stdio MCP proxy + socket daemon + TS SDK (`@trycua/cua-driver`), agent-cursor overlay, permission tooling |

### The rules (from `cua/libs/cua-driver/rust/Skills/cua-driver/EMBEDDING.md` — read it end to end)

1. **Spawn from the Electron main process, never from the server/gateway
   layer.** macOS TCC attributes a spawned child to its "responsible process".
   Spawned from Electron main → the grant is OpenMausBot's, users see ONE
   prompt named OpenMausBot, and the bundled driver inherits it. Spawned from
   a Node gateway/daemon → the identity silently becomes the gateway's and
   `check_permissions` cannot detect the misattribution. The harness must ask
   Electron main for the driver socket path over IPC, not spawn the driver.
2. Use `EmbeddedCuaDriverHost` from `@trycua/cua-driver`
   (`libs/cua-driver/typescript/src/embedded.ts`, Electron helpers in
   `src/electron.ts`: `requestMacOSPermissions`, `hasRequiredMacOSPermissions`,
   `openMacOSScreenRecordingSettings`). Working reference:
   `typescript/test/electron-main-fixture.mjs`.
3. Env: `CUA_DRIVER_EMBEDDED=1` (exact value) + `CUA_DRIVER_HOST_BUNDLE_ID`.
   Permission mode `standard`.
4. Lifecycle: defer `before-quit` until `await embedded.stop()`; after a TCC
   grant change, destroy clients → `restart()` → reconnect (macOS caches TCC
   per process).

### macOS packaging target

- Ship the binary at `OpenMausBot.app/Contents/Resources/cua-driver`,
  **outside the ASAR**, executable bit preserved (electron-builder
  `extraResources`).
- **Re-sign it with our Team ID** before signing + notarizing the app (the
  installed copy is signed by trycua `YCK386LBJ7`). Biggest new build step.
- Info.plist: `NSAccessibilityUsageDescription`,
  `NSScreenCaptureUsageDescription` (mirror `/Applications/CuaDriver.app`'s
  strings).
- Onboarding: check → explain in-app → deep-link Settings panes
  (`x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility`
  and `?Privacy_ScreenCapture`). Expect macOS 15's ~monthly screen-recording
  re-prompt; the `persistent-content-capture` entitlement is Apple-gated and
  not realistically available to us.
- Computer use needs macOS 15 or later: the pinned 0.63.3 SDK declares
  `minos 13.0` in `otool -l`, but links ScreenCaptureKit strongly and names
  `SCScreenshotManager` (macOS 14) and `SCRecordingOutput` (macOS 15), so dyld
  cannot load it below 15. `macDriverUnsupported` in
  `electron/capabilities.cjs` is that floor: `startCua` stops there, and the app
  itself still opens on macOS 12. When bumping `@trycua/cua-driver`, re-check
  `otool -L | grep ScreenCaptureKit` for `(weak)` and the `nm -u` class list;
  `minos` alone cannot see this.

### MCP exposure: the official `cua-driver mcp` proxy (no custom proxy)

Do NOT hand-roll a socket proxy. The driver ships its own stdio MCP proxy:

```
cua-driver mcp                              # standalone (attaches to running daemon)
cua-driver mcp --embedded --socket <path>   # embedded (host-owned daemon)
```

It speaks line-delimited JSON-RPC 2.0 on stdin/stdout, executes nothing
itself, and forwards to the host-owned daemon. Verified round-trip against the
installed `CuaDriver.app` binary:
`tools/call get_screen_size` → `{"width":1512,"height":982,"scale_factor":1}`.

So the harness just adds one entry to a bot's `--mcp-config`:

```jsonc
{ "mcpServers": { "computer": {
    "command": "<cua-driver binary>",
    "args": ["mcp", "--embedded", "--socket", "<socketPath>"],
    "env": { "CUA_DRIVER_EMBEDDED": "1", "CUA_DRIVER_HOST_BUNDLE_ID": "com.opengrokbot.app" }
} } }
```

Electron main keeps that descriptor in `<userData>/cua-connection.json` (see
`electron/cua.mjs`), but no server reads it from there: the app hands it to the
one server it launched over that child's private utility-process port
(`electron/local-computer-grant.mjs` → `server/desktop-computer.ts`), and sends
it again on every change. Only that server injects the block, so a second
OpenMausBot server on the same computer (a copy run from source, a demo) never
finds this computer. Before a bot's first action on the person's own computer
in a request, unless the person picked this computer as the place, the person
is asked once in plain words (`server/your-computer-consent.ts`), at every
approval level. The driver's own non-idempotent-action safety and
the `ax → ax_fg → cgevent → cgevent_fg → cgevent_hid` delivery ladder
(background pid-addressed input first — does not steal the user's cursor) are
handled inside the binary; the host adds nothing.

Driver tool surface (per `cua-driver list-tools`): start_session, click,
double_click, right_click, drag, scroll, type_text, press_key, hotkey,
move_cursor, get_window_state, get_desktop_state, get_accessibility_tree,
list_windows, list_apps, launch_app, bring_to_front, check_permissions,
get_screen_size, zoom, screenshot. AX element paths are preferred over pixel
coordinates and work on backgrounded/hidden windows.

### Policy: CUA is the only computer-use path

No axstream, no cliclick, no robotjs/nut.js, no Python computer-server. If a
capability is missing (e.g. OCR-anchored clicking), it is added to cua-driver
upstream or requested as a driver tool — never bolted on beside it. This keeps
one TCC identity, one binary to sign/notarize, and one behavior contract.

[Saved steps](superpowers/specs/2026-10-27-saved-steps-design.md) repeats a
bot's earlier run on this computer by re-issuing the driver's own recorded tool
calls through the same gated bridge (`server/local-computer-proxy.ts`), each
target looked up fresh by app, window title and accessibility label, never by
pixel: it adds no input route, binary or permission identity beside cua-driver.
It replays only at Full access where the person picked this computer as the
place, so a replay never skips the one-time question above.

### Watching this computer: frames and pointers

The person sees the bot's work on their own computer through the same live
frames boats send, so Simple mode's Computer card, the panel's thumbnail and
the full view draw it the same way. The server asks Electron main for a frame
over the private utility-process port (`server/pc-screen.ts` →
`electron/pc-screen-main.mjs`, `desktopCapturer`, JPEG, at most 1280 wide,
Windows and macOS only; Linux keeps its portal preview) and broadcasts it as
`{kind:"screen", place:"local"}`. It captures every second while a Computer
card waits on the person or the bot works on after them and the window is
visible, every 6s during any other turn that holds this computer, never twice
within 500ms, and never while the person holds the control lease or before the
one-time question above was answered: capture starts only in the claim that
follows it. A turn that used this computer ends with one `kind:"screen"`
message, as a boat's does.

Pointers ride the same stream as `{kind:"pointer", who:"you"|"bot", x, y}`,
fractions of the captured display. The person's cursor is sampled every 100ms
and sent only when it moved; the bot's is the point of each gated tool call
that carries one (`x`/`y` or `to_x`/`to_y`, in the driver's physical desktop
pixels), recorded where the gate lets the call through. Pointer frames go only
to the owner's viewers that asked for screens and skip the replay buffer.

The bot's pointer frame may also carry, all optional so an older viewer draws
the plain pointer: `click: true` when the call was `click`, `double_click` or
`right_click` (the viewer ripples where it lands); `say`, the bot's words for
the step, up to 200 characters, shown in a bubble beside its pointer for 4s
(longer for longer words); `speaking`, true while those words are read aloud
(the bubble stays open with sound bars); and `marks`, up to six strokes in
fractions of the frame (`circle` and `box` take `x, y, width, height`,
`underline` and `arrow` take `x, y, toX, toY`), drawn over the picture by the
viewer, never into the frame, and faded after about 3.7s.

`click` comes from the gate query's `press=1`, which the local computer proxy
adds for the click tools. Words and marks come from `show_on_screen`, a tool
the proxy lists beside the driver's and answers itself: it touches nothing on
the screen, but it passes the gate like any call, so a person holding control
refuses it, and its `say`, `x`/`y` and `marks` (driver pixels, `to_x`/`to_y`
for lines) travel in the gate query and are mapped onto the captured display
(`callNote` and `markFraction` in `server/pc-screen.ts`). A note with no point
is shown where the bot's pointer last was, or at its first mark.

Not wired yet: `speaking`. Nothing on the server sends it; the place to set it
is wherever the bot's words are read aloud (a live call), sending a pointer
frame with `speaking: true` when playback starts and `speaking: false` when it
ends.

Frames never leave the machine: they are sent only to this server's own
viewers and stored only in its database. The newest frame per turn is kept as
that turn's screen message; local frames older than 7 days have their pixels
deleted (checked a minute after start, then daily). The one-time question says
so in one line.

## Browser use: three tiers

1. **Default, zero setup: embedded browser.** `WebContentsView` inside the
   chat UI, `persist:bot-<id>` session partitions (logins survive restarts,
   per-bot isolation), normalized Chrome UA. Drive via `webContents.debugger`
   (built-in CDP: `Input.*`, `Runtime.*`, `Page.*`,
   `Accessibility.getFullAXTree` for playwright-mcp-style snapshot refs) +
   `capturePage()` for vision. User can grab the mouse mid-task for logins /
   CAPTCHAs, then hand back. Known limit: Google OAuth blocks embedded
   webviews — route Google-account flows to tier 2/3.
2. **Opt-in "use my real Chrome": extension bridge.** Chrome 136+ killed
   `--remote-debugging-port` on the default profile (do NOT build the old
   CDP-relaunch flow). The surviving path is playwright-mcp `--extension`
   mode (or Browser MCP) + the Web Store "Playwright Extension" — drives the
   user's logged-in tabs via `chrome.debugger`. Requires an extension install,
   so opt-in only.
3. **Opt-in power tier: bundled `@playwright/mcp`** launching system Chrome
   (`--browser chrome`, its default — no download when Chrome exists),
   persistent profile dir so logins stick. Optionally chrome-devtools-mcp for
   perf/Lighthouse/network tasks.

Skip browser-use (Python; wants to own the agent loop; even their own desktop
app doesn't embed it).

## Rollout order

1. `computer-proxy-local.ts` + spawn `cua-driver mcp` directly from Electron
   main in dev (unsigned dev builds inherit the terminal/Electron grant).
2. Permission onboarding UI (Plugins panel → "Computer" plugin card: status,
   grant buttons, deep links).
3. Embedded browser pane + a minimal CDP toolset (navigate / snapshot /
   click-ref / type / screenshot) exposed as the "Browser" plugin.
4. Packaging: extraResources + re-sign + notarize; wire
   `EmbeddedCuaDriverHost` for production.
5. Later: extension bridge, playwright-mcp tier. (Macro record/replay shipped
   as [saved steps](superpowers/specs/2026-10-27-saved-steps-design.md).)
