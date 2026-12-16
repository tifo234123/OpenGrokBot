<div align="center">

# OpenGrok

**Your own team of AI bots, in a chat app. Free, open source, and running on your own computer.**

[**Website**](https://opengrok-alpha.vercel.app) &nbsp;·&nbsp; [Download](#download) &nbsp;·&nbsp; [Quick start](#quick-start) &nbsp;·&nbsp; [Docs](docs/) &nbsp;·&nbsp; [Build from source](#build-from-source)

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Electron](https://img.shields.io/badge/Electron-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-2B2E3A?logo=electron&logoColor=9FEAF9)
![License](https://img.shields.io/badge/license-Apache%202.0-38d591)
[![Release](https://img.shields.io/github/v/release/tifo234123/OpenGrokBot?label=release&color=1084fe&cacheSeconds=300)](https://github.com/tifo234123/OpenGrokBot/releases/latest)

<br>

<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-setup.exe">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20%20Download%20for%20Windows-x64-4cc2ff?style=for-the-badge&labelColor=070707" alt="Download OpenGrok for Windows (.exe)" height="40">
</a>
&nbsp;
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.dmg">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20%20Download%20for%20Mac-Apple%20silicon-1084fe?style=for-the-badge&labelColor=070707" alt="Download OpenGrok for Mac with Apple silicon (.dmg)" height="40">
</a>
&nbsp;
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-intel.dmg">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20%20Download%20for%20Mac-Intel-2a9d8f?style=for-the-badge&labelColor=070707" alt="Download OpenGrok for Intel Macs (.dmg)" height="40">
</a>
&nbsp;
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-amd64.deb">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20%20Download%20for%20Linux-.deb-e95420?style=for-the-badge&labelColor=070707" alt="Download OpenGrok for Ubuntu and Debian (.deb)" height="40">
</a>

<sub>[Latest release](https://github.com/tifo234123/OpenGrokBot/releases/latest) &nbsp;·&nbsp; [All releases](https://github.com/tifo234123/OpenGrokBot/releases) &nbsp;·&nbsp; $0, forever</sub>

<br>
<br>

<img src="docs/screenshots/hero.png" alt="OpenGrok: a chat app where every chat is a real AI agent" width="900">

</div>

---

## What is OpenGrok?

OpenGrok is a desktop chat app where every contact is an AI agent. Each bot in the sidebar has its own
personality, its own model, its own computer and its own connected apps. You talk to them like people,
watch them work, and approve the things that matter before they happen.

It costs nothing. There's no subscription and no account to make. The bots run on the agent tools you
already have (the `claude` and `codex` CLIs, or Grok Build, which ships inside the app), on your own
logins, on your own machine.

> **We are in the era of freedom.** Powerful AI teammates shouldn't be locked behind a monthly bill.
> OpenGrok is $0, Apache 2.0, and yours to run, read, change and share.

### Why it's built this way

- **Bring your own agents.** Bots run on the `claude` and `codex` CLIs installed on your machine, or on
  Grok Build. Your existing subscriptions keep working and nothing sits in the middle. You can point any
  engine at a custom CLI binary in **Settings → Engines**.
- **Local first.** One small harness server on `127.0.0.1` owns every agent process. Transcripts, keys
  and events stay on your disk, not in someone's cloud.
- **Agents with hands.** Each bot can use a cloud Linux desktop, an isolated local VM, or, once you opt
  in, your own computer. Hundreds of apps (Gmail, Slack, GitHub, Notion, Linear and more) connect through
  Composio.
- **You stay in charge.** Shell commands, file edits and risky actions show up as approval cards in the
  chat. Nothing happens until you press **Allow**.

---

## Download

| Platform | Download | How to install |
|---|---|---|
| **Windows 10/11** (x64) | [OpenGrok-setup.exe](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-setup.exe) | Run it. It installs per user, no admin rights needed. The installer isn't code-signed yet, so SmartScreen shows "Windows protected your PC": click **More info → Run anyway**. |
| **macOS** (Apple silicon, M1 and later) | [OpenGrok.dmg](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.dmg) | Open the disk image and drag OpenGrok to Applications. The first time, right-click the app and choose **Open**. |
| **macOS** (Intel) | [OpenGrok-intel.dmg](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-intel.dmg) | Same as above. |
| **Ubuntu / Debian** (x64) | [OpenGrok-amd64.deb](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-amd64.deb) | `sudo apt install ./OpenGrok-amd64.deb` |
| **Any Linux** (x64) | [OpenGrok.AppImage](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.AppImage) | `chmod +x OpenGrok.AppImage && ./OpenGrok.AppImage` |

The harness server is built into every download, so there's nothing else to set up.

<details>
<summary><b>macOS says the app "is damaged" or "can't be opened"</b></summary>

The Mac builds are ad-hoc signed, not notarized by Apple yet. macOS quarantines apps downloaded from the
internet, so clear the flag once:

```sh
xattr -cr /Applications/OpenGrok.app
```

Then open OpenGrok normally.
</details>

<details>
<summary><b>Windows: where does it install?</b></summary>

To `%LOCALAPPDATA%\Programs\OpenGrok`. Updates go back to the folder the installer recorded, so leave
the app where the installer put it. A copy moved by hand to another drive gets left behind by the next
update.
</details>

### Updates

OpenGrok checks this repository's [releases](https://github.com/tifo234123/OpenGrokBot/releases) and
updates itself in the background. You can also download a new version and install it over the old one;
your bots, chats and keys are kept.

---

## Quick start

1. **Install OpenGrok** from the table above and open it.
2. **Pick an engine.** OpenGrok finds the agent tools on your computer by itself:
   - [`claude`](https://claude.com/claude-code) (Claude Code), installed and logged in, or
   - [`codex`](https://github.com/openai/codex), installed and logged in, or
   - **Grok Build**, which ships with the app and signs in from inside it.

   Every engine it finds shows up in the model picker.
3. **Make your first bot.** Click **+**, give it a name, a picture and a job, and choose its model.
4. **Chat.** Ask it to do something. You'll see what it's doing as it works, and an approval card
   whenever it wants to run a command or change a file.
5. **Give it more reach** (optional): connect apps in the marketplace, give it a cloud computer, or let it
   use this computer.

---

## Features

<table>
<tr>
<td width="50%" valign="top">

### 🧠 A brain per bot

A model picker with a provider rail: Claude, Codex and Grok models side by side, defaults marked,
unavailable providers dimmed with the reason why. Switch a bot's model in the middle of a conversation.

<img src="docs/screenshots/model-picker.png" alt="Model picker with provider rail" width="100%">

</td>
<td width="50%" valign="top">

### 🖥️ Every bot gets a computer

Open the Computer panel and the bot's cloud desktop starts up on its own. Watch a live preview while it
works, take over in your browser, or point the bot at this computer instead.

<img src="docs/screenshots/computer-panel.png" alt="Computer panel with live screen preview" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🙋 Bots ask before they act

Shell commands, file edits and questions arrive as cards in the chat: **Allow**, **Deny**, or answer.
A permission broker turns every risky action into a decision you make, on cloud and local computers
alike.

<img src="docs/screenshots/approval-card.png" alt="Approval and question cards in chat" width="100%">

</td>
<td width="50%" valign="top">

### 🔌 Connected apps

A one-click marketplace for Gmail, Slack, GitHub, Notion, Linear and hundreds more. Sign in once with
OAuth and every bot can use them as tools.

<img src="docs/screenshots/marketplace.png" alt="Connected apps marketplace" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🗂 Bots behave like contacts

Right-click any bot to pin it, mark it unread, edit its profile, duplicate it, hide it or delete it.
It's a messaging app, and your agents are the people in it.

<img src="docs/screenshots/context-menu.png" alt="Bot context menu" width="100%">

</td>
<td width="50%" valign="top">

### 🔑 Keys once, everything lights up

Paste credentials in App Settings. They're stored locally and the whole fleet reloads instantly.
Secrets are write-only: the interface only ever sees "configured".

<img src="docs/screenshots/app-settings.png" alt="App settings with API keys" width="100%">

</td>
</tr>
</table>

### More in the box

- **Channels.** Keep Work, Personal and each project apart without copying your bots. Every channel has
  its own transcript, shared instructions, working folder and bot roster.
- **Fast routing.** Rooms set to **Auto** pick the right bot for each message in a few hundred
  milliseconds, and fall back to the room's lead when unsure. See [docs/decision-model.md](docs/decision-model.md).
- **Install a whole team from one Markdown file.** Bots, channels, playbooks and paused routines are
  created after a review screen. Connections stay off until you approve them, and packages never carry
  credentials, chats or memory.
- **Share a bot or a department.** Publish it to GitHub as a link, or save it to a folder. See
  [docs/team-sharing.md](docs/team-sharing.md).
- **Bots that talk back.** Have replies read aloud, or call a bot and talk. Voices from ElevenLabs, Fish
  Audio, Grok (xAI), built-in Mac voices, or a local Chatterbox server.
- **Phone and other computers.** Open your bots from your phone, or from another Windows, macOS or Linux
  computer over Tailscale. See [docs/desktop-companion.md](docs/desktop-companion.md).
- **Scripts and CI.** A headless CLI sets up a team from a file, runs a job, waits for it to finish and
  exports the results. See [docs/headless-cli.md](docs/headless-cli.md).
- **MCP server.** Drive your team from Claude Desktop, Cursor or any MCP client, inside safe limits (no
  approvals, deletions or credentials). See [docs/mcp-server.md](docs/mcp-server.md).

### What works where

| Capability | Windows x64 | macOS | Ubuntu 24.04 (Xorg) | Ubuntu 24.04 (Wayland) |
|---|---|---|---|---|
| Desktop app, built-in harness, local agent CLIs | ✅ | ✅ | Beta | Beta |
| Connected apps and cloud computers | ✅ | ✅ | Beta | Beta |
| Bot control of this computer | ✅ | ✅ | Beta, opt-in | Off (safety gate) |
| On-device dictation | — | ✅ | Planned | Planned |
| Dictation and voice calls through Fish Audio | ✅ | On-device instead | ✅ | ✅ |

---

## How it works

Two processes. The app has no network transports of its own: it sends typed commands over HTTP and folds
a single event stream into its state. The harness server owns every agent process and turns each
provider's native protocol into one shared event format, logged per thread.

```mermaid
flowchart LR
    subgraph app ["App: React + Tailwind"]
        UI[Chat UI · model picker · computer panel]
    end
    subgraph server ["Harness server (127.0.0.1)"]
        REG[Driver registry] --> BUS[Event bus → SSE]
        BROKER[Permission broker]
    end
    subgraph agents ["Agents on your computer"]
        CL[claude CLI]
        CX[codex CLI]
        GR[Grok Build SDK]
    end
    UI -- "HTTP commands" --> server
    BUS -- "one SSE stream" --> UI
    REG --> CL & CX & GR
    CL & CX & GR -- "permission requests" --> BROKER
    server --> CLOUD[("Cloud computers")]
    server --> APPS[("Gmail · Slack · GitHub · …")]
```

| Layer | Where | What it does |
|---|---|---|
| Drivers | `server/drivers/` | One per provider: Claude and Codex through their local CLIs, the ACP engines, and Grok Build. An unknown driver shows as unavailable instead of crashing the fleet. |
| Harness | `server/harness/` | The registry (configs → live bots) and the event bus every client reads. |
| API | `server/index.ts` | Bots, turns, approvals, models, computers, connectors and settings over HTTP + SSE. |
| Voice | `server/tts/` | Text-to-speech providers. Cloud keys stay in the harness. |
| App | `src/` | The chat interface: a server-backed store and one reducer. |
| Desktop | `electron/` | The Windows, macOS and Linux shells with the harness built in. |

---

## Build from source

**You need:** Windows, macOS or Ubuntu 24.04 x64 · [Node.js 24+](https://nodejs.org) · [pnpm 10](https://pnpm.io)
· at least one engine (`claude`, `codex`, or Grok Build from inside the app).

```sh
git clone https://github.com/tifo234123/OpenGrokBot.git
cd OpenGrokBot
pnpm install

pnpm dev:server    # harness server  → 127.0.0.1:8799
pnpm dev           # app in a browser → http://127.0.0.1:5199
pnpm dev:desktop   # desktop window (keep the two commands above running)
```

### Package the desktop app

```sh
pnpm package:win      # Windows: NSIS installer + zip      (run on Windows)
pnpm package:mac      # macOS: dmg + zip, arm64 and x64    (run on a Mac with Xcode tools)
pnpm package:linux    # Linux x64: .deb + .rpm + AppImage  (run on Ubuntu)
```

Installers land in `release/`.

### Checks

```sh
pnpm typecheck    # TypeScript, app + server
pnpm lint         # oxlint
pnpm test         # unit, electron and packaged-server tests
pnpm i18n:check   # all 19 translations are valid
```

### Releasing

The [**OpenGrokBot Release**](.github/workflows/opengrokbot-release.yml) workflow builds Windows, both
Macs and Linux from one commit on GitHub's own runners and publishes a release with stable file names
(`OpenGrok-setup.exe`, `OpenGrok.dmg`, `OpenGrok-intel.dmg`, `OpenGrok-amd64.deb`, `OpenGrok.AppImage`).
Start it from the **Actions** tab, or push a tag:

```sh
# bump "version" in package.json first
git tag v0.1.202 && git push origin v0.1.202
```

The website's Download buttons and the buttons at the top of this page always point at the latest release.

---

## Project layout

```
src/          the chat app (React, Tailwind, 19 languages in src/locales)
server/       harness server: drivers, event bus, approvals, voice, CLI
electron/     desktop shells for Windows, macOS and Linux
companion/    sidecar that lets your phone and other computers reach your bots
shared/       code shared by the app, server and desktop
packages/     phone protocol and other workspace packages
docs/         guides: self-hosting, computer use, MCP, CLI, Linux, …
scripts/      build, packaging and verification scripts
```

## Privacy

Your chats, bots, keys and files stay on your computer. OpenGrok has no account system of its own. The
only traffic leaves for the services you choose: the model providers behind your engines, apps you
connect, and cloud computers you start.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, run
`pnpm typecheck && pnpm lint` before opening a PR, and keep changes focused.
Security problems: see [SECURITY.md](SECURITY.md).

## License and credits

OpenGrok is licensed under the [Apache License 2.0](LICENSE).

OpenGrok is built on [OpenMausBot](https://github.com/milind-soni/OpenMausBot) by Milind Soni and its
contributors, also Apache 2.0. Their copyright and the third-party notices are kept in [NOTICE](NOTICE)
and [`third_party/`](third_party/). OpenGrok is an independent project, not affiliated with or endorsed
by xAI, Oracle, or the OpenMausBot maintainers.
