<div align="center">

<a href="https://opengrok-alpha.vercel.app">
  <img src="docs/screenshots/opengrok/website-hero.jpg" alt="OpenGrok: a team of AI bots in one chat app" width="100%">
</a>

# OpenGrok

### A team of AI bots in one chat app. $0, open source, on your own computer.

**🌐 [opengrok-alpha.vercel.app](https://opengrok-alpha.vercel.app)** &nbsp;·&nbsp; [Download](#-download) &nbsp;·&nbsp; [Get started](#-get-started) &nbsp;·&nbsp; [Features](#-what-it-does) &nbsp;·&nbsp; [Build from source](#-build-from-source)

[![Release](https://img.shields.io/github/v/release/tifo234123/OpenGrokBot?label=release&color=1084fe&cacheSeconds=300)](https://github.com/tifo234123/OpenGrokBot/releases/latest)
![Platforms](https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-2B2E3A?logo=electron&logoColor=9FEAF9)
![Price](https://img.shields.io/badge/price-%240%20forever-38d591)
![License](https://img.shields.io/badge/license-Apache%202.0-blue)
[![Website](https://img.shields.io/badge/website-opengrok-ffffff?logo=vercel&logoColor=black)](https://opengrok-alpha.vercel.app)

<br>

<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-setup.exe"><img src="https://img.shields.io/badge/%E2%AC%87%20Windows-x64-4cc2ff?style=for-the-badge&labelColor=070707" alt="Download for Windows" height="38"></a>
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.dmg"><img src="https://img.shields.io/badge/%E2%AC%87%20Mac-Apple%20silicon-1084fe?style=for-the-badge&labelColor=070707" alt="Download for Mac (Apple silicon)" height="38"></a>
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-intel.dmg"><img src="https://img.shields.io/badge/%E2%AC%87%20Mac-Intel-2a9d8f?style=for-the-badge&labelColor=070707" alt="Download for Mac (Intel)" height="38"></a>
<a href="https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-amd64.deb"><img src="https://img.shields.io/badge/%E2%AC%87%20Linux-.deb-e95420?style=for-the-badge&labelColor=070707" alt="Download for Linux (.deb)" height="38"></a>

</div>

---

## 👋 Meet OpenGrok

OpenGrok is a desktop chat app where every contact is an AI bot. Each bot has its own name, job, model
and computer. You message them like you'd message a coworker, watch them work, and say yes or no before
they do anything that matters.

<img src="docs/screenshots/opengrok/app-chat.jpg" alt="The OpenGrok app: a sidebar of bots and a chat with Writer" width="100%">

<sub>Real screenshot: five bots in the sidebar, and Writer answering on Claude Sonnet.</sub>

The bots run on AI tools you already have, through your own logins: **Claude Code**, **Codex**, or
**Grok Build** (built in). OpenGrok doesn't add an account, a subscription or a server in the middle.

---

## 📺 $0. Forever.

<table>
<tr>
<td width="55%" valign="middle">

> ### "We are in the era of freedom. No more exploiting from the rich."

Good AI teammates shouldn't be locked behind monthly bills and per-seat pricing. OpenGrok costs nothing
and the whole thing is open source under Apache 2.0, so you can run it, read it, change it and share it.

| | |
|---|---|
| **Price** | $0, free forever |
| **Bots** | As many as you want |
| **Your data** | Stays on your computer |
| **Your keys** | Stay on your computer |

</td>
<td width="45%" valign="middle">

<img src="docs/screenshots/opengrok/website-pricing.jpg" alt="The OpenGrok pricing screen: $0 forever" width="100%">

</td>
</tr>
</table>

---

## ⬇ Download

| Your computer | File | Install |
|---|---|---|
| **Windows 10 / 11** (x64) | [**OpenGrok-setup.exe**](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-setup.exe) | Double-click it. Installs for your user, no admin needed. |
| **Mac** with Apple silicon (M1 and newer) | [**OpenGrok.dmg**](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.dmg) | Open it and drag OpenGrok into Applications. |
| **Mac** with Intel | [**OpenGrok-intel.dmg**](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-intel.dmg) | Same as above. |
| **Ubuntu / Debian** (x64) | [**OpenGrok-amd64.deb**](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok-amd64.deb) | `sudo apt install ./OpenGrok-amd64.deb` |
| **Any Linux** (x64) | [**OpenGrok.AppImage**](https://github.com/tifo234123/OpenGrokBot/releases/latest/download/OpenGrok.AppImage) | `chmod +x OpenGrok.AppImage && ./OpenGrok.AppImage` |

You can also download from the website, which picks the right file for your computer:
**[opengrok-alpha.vercel.app/#download](https://opengrok-alpha.vercel.app/#download)**. Every version is on the
[releases page](https://github.com/tifo234123/OpenGrokBot/releases).

> [!NOTE]
> The installers aren't code-signed yet, so your computer will warn you the first time:
> - **Windows:** "Windows protected your PC" → click **More info**, then **Run anyway**.
> - **Mac:** right-click OpenGrok in Applications and choose **Open**. If it says the app is damaged, run
>   `xattr -cr /Applications/OpenGrok.app` in Terminal once.

OpenGrok updates itself from this repo's releases. Your bots, chats and settings carry over.

---

## 🚀 Get started

<img src="docs/screenshots/opengrok/app-welcome.jpg" alt="The OpenGrok welcome screen" width="100%">

1. **Open OpenGrok.** The bot server is built in, so there's nothing else to start.
2. **Connect an AI engine you already use.** OpenGrok finds these by itself:
   - [Claude Code](https://claude.com/claude-code) (`claude`), signed in
   - [Codex](https://github.com/openai/codex) (`codex`), signed in
   - **Grok Build**, which comes with the app; sign in from inside OpenGrok
3. **Make a bot.** Press **+**, give it a name and a job, and pick its model.
4. **Message it.** Hand it a task. You'll see what it's doing while it works.
5. **Give it more reach when you want to:** connected apps, a cloud computer, or this computer.

---

## ✨ What it does

<table>
<tr>
<td width="50%" valign="top">

### 🙋 Bots ask before they act

Before a bot uses your computer, runs a command or changes a file, you get a card in the chat. Nothing
happens until you press yes.

<img src="docs/screenshots/opengrok/app-computer-use.jpg" alt="A bot asking to use this PC's apps and screen" width="100%">

</td>
<td width="50%" valign="top">

### ❓ Bots ask when they're unsure

Instead of guessing, a bot asks a question with clear options, and you can always type your own answer.

<img src="docs/screenshots/opengrok/app-questions.jpg" alt="A bot asking which fix to apply, with options" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### ✉️ Real work, ready to send

Bots hand back finished things: drafted emails, documents, spreadsheets and images. You review them and
send them with one click.

<img src="docs/screenshots/opengrok/app-email-draft.jpg" alt="A Gmail draft written by a bot, ready to send" width="100%">

</td>
<td width="50%" valign="top">

### 📦 Bots build small apps for you

Ask for a sales board, a staff rota or a budget, and the bot makes a working app you can open any time
and share.

<img src="docs/screenshots/opengrok/app-published-apps.jpg" alt="Apps the bots have published" width="100%">

</td>
</tr>
<tr>
<td colspan="2" valign="top">

### 📱 All your devices, one team

Open your bots from your phone, or from your other computers over your own private network. Everything
still runs at home.

<img src="docs/screenshots/opengrok/app-devices.jpg" alt="Devices settings: phones and computers connected to OpenGrok" width="100%">

</td>
</tr>
</table>

### And also

- **A brain per bot.** Pick Claude, Codex or Grok models for each bot and switch any time, even mid-chat.
- **Every bot gets a computer.** A cloud desktop, a local virtual machine, or (if you allow it) this computer.
- **Hundreds of connected apps.** Gmail, Slack, GitHub, Notion, Linear and more. Sign in once and every
  bot can use them.
- **Group chats.** Put several bots (and people) in one room. With **Auto**, the right bot picks up each message.
- **Routines.** Bots check your inbox and calendar on a schedule and tell you what they can take on.
- **Bots that talk.** Have replies read out loud, or call a bot and talk to it.
- **Install a whole team at once** from one Markdown file, after you review exactly what it adds.
- **Memory you can read.** Bots keep notes in plain files you can open, edit or undo.
- **19 languages.**

---

## 🌐 The website

Everything about OpenGrok lives at **[opengrok-alpha.vercel.app](https://opengrok-alpha.vercel.app)**: the
product tour, the 48-second film, ready-made teams, pricing, and the download page.

<table>
<tr>
<td width="50%"><a href="https://opengrok-alpha.vercel.app/#features"><img src="docs/screenshots/opengrok/website-features.jpg" alt="Website: everything a teammate needs" width="100%"></a></td>
<td width="50%"><a href="https://opengrok-alpha.vercel.app/#jobs"><img src="docs/screenshots/opengrok/website-teams.jpg" alt="Website: start with a team that knows the job" width="100%"></a></td>
</tr>
<tr>
<td colspan="2"><a href="https://opengrok-alpha.vercel.app/#download"><img src="docs/screenshots/opengrok/website-download.jpg" alt="Website: the download page" width="100%"></a></td>
</tr>
</table>

---

## 🔒 Your data stays yours

- Chats, bots, memory, files and keys are stored on **your computer**.
- OpenGrok has **no account system and no cloud of its own**.
- The only traffic that leaves goes to services **you** turn on: the AI engines you sign in to, apps you
  connect, and cloud computers you start.
- Keys are write-only in the app. Once saved, the interface only ever shows "configured".

---

## 🧩 How it works

OpenGrok is two parts: the chat app you see, and a small bot server on `127.0.0.1` that runs every bot.

```mermaid
flowchart LR
    subgraph app ["OpenGrok app"]
        UI[Chats · bots · approvals]
    end
    subgraph server ["Bot server (127.0.0.1)"]
        REG[Bot runner] --> BUS[Live updates]
        BROKER[Approvals]
    end
    subgraph engines ["AI engines you already have"]
        CL[Claude Code]
        CX[Codex]
        GR[Grok Build]
    end
    UI -- "commands" --> server
    BUS -- "live updates" --> UI
    REG --> CL & CX & GR
    CL & CX & GR -- "ask first" --> BROKER
    server --> APPS[("Gmail · Slack · GitHub · …")]
    server --> PCS[("Cloud computers")]
```

| Part | Folder | What it does |
|---|---|---|
| Chat app | `src/` | Everything you see: sidebar, chats, approval cards, settings. React + Tailwind. |
| Bot server | `server/` | Runs every bot, keeps the history, asks you for approval, talks to apps and voices. |
| Desktop app | `electron/` | The Windows, macOS and Linux apps, with the bot server built in. |
| Companion | `companion/` | Lets your phone and other computers reach your bots. |
| Shared code | `shared/`, `packages/` | Code used by more than one part. |
| Docs | `docs/` | Guides for self-hosting, computer use, the CLI, the MCP server and more. |

---

## 🛠 Build from source

**You need:** Windows, macOS or Ubuntu 24.04 · [Node.js 24+](https://nodejs.org) · [pnpm 10](https://pnpm.io)

```sh
git clone https://github.com/tifo234123/OpenGrokBot.git
cd OpenGrokBot
pnpm install

pnpm dev:server    # bot server  → http://127.0.0.1:8799
pnpm dev           # chat app    → http://127.0.0.1:5199
pnpm dev:desktop   # desktop window (keep the two above running)
```

**Make the installers:**

```sh
pnpm package:win      # Windows: installer + zip              (on Windows)
pnpm package:mac      # Mac: .dmg + zip, Apple silicon + Intel (on a Mac)
pnpm package:linux    # Linux: .deb + .rpm + AppImage          (on Ubuntu)
```

They end up in `release/`.

**Check your changes:**

```sh
pnpm typecheck && pnpm lint && pnpm test
```

### Releasing a new version

1. Bump `"version"` in `package.json`.
2. Push a tag: `git tag v0.1.202 && git push origin v0.1.202`
   (or start **OpenGrokBot Release** from the Actions tab).

The [release workflow](.github/workflows/opengrokbot-release.yml) builds Windows, both Macs and Linux on
GitHub's computers and publishes them with fixed file names, so the download buttons here and on the
website always get the newest version.

---

## 🤝 Contributing

Ideas, bug reports and pull requests are welcome.

- Found a bug or want something? [Open an issue](https://github.com/tifo234123/OpenGrokBot/issues).
- Sending code? Read [CONTRIBUTING.md](CONTRIBUTING.md), keep the change focused, and run
  `pnpm typecheck && pnpm lint` first.
- Security problem? See [SECURITY.md](SECURITY.md) and please report it privately.

---

## 📄 License

OpenGrok is free and open source under the [Apache License 2.0](LICENSE).

It's built on the Apache-2.0 [OpenMausBot](https://github.com/milind-soni/OpenMausBot) project by Milind
Soni and contributors. Their copyright and the third-party notices are kept in [NOTICE](NOTICE) and
[`third_party/`](third_party/). OpenGrok is an independent project and isn't affiliated with xAI, Oracle,
or the OpenMausBot maintainers.

<div align="center">
<br>
<b><a href="https://opengrok-alpha.vercel.app">opengrok-alpha.vercel.app</a></b>
<br>
<sub>Made for everyone. $0, forever.</sub>
</div>
