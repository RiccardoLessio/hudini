# Hudini

**The little magician in your Claude Code terminal.**

**English** · [Français](docs/README.fr.md) · [Español](docs/README.es.md) · [Italiano](docs/README.it.md)

A status line for [Claude Code](https://code.claude.com/docs) that shows context, weekly usage and activity at a glance, with a small animated mascot that acts out what Claude is doing. No dependencies, no network access, four languages.

![Hudini](docs/img/hero.gif)

> Unofficial community project, not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.

## The mascot

The mascot changes pose by itself, following the tool Claude is using at that moment.

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/img/pose-idle.gif" width="96" alt="idle"><br>**Idle.** Waiting for your next message; follows the mouse with its eyes | <img src="docs/img/pose-think.gif" width="96" alt="think"><br>**Thinking.** Claude is reasoning, no tool is running | <img src="docs/img/pose-write.gif" width="96" alt="write"><br>**Writing** a file | <img src="docs/img/pose-read.gif" width="96" alt="read"><br>**Reading** files, searching the code, loading a skill |
| <img src="docs/img/pose-command.gif" width="96" alt="command"><br>**Running a command** in the shell | <img src="docs/img/pose-search.gif" width="96" alt="search"><br>**Searching the web** or downloading a page | <img src="docs/img/pose-browser.gif" width="96" alt="browser"><br>**Using a browser** (Playwright, Chrome, Puppeteer...) | <img src="docs/img/pose-server.gif" width="96" alt="server"><br>**Working on a server** (ssh, scp, rsync) |
| <img src="docs/img/pose-test.gif" width="96" alt="test"><br>**Testing** (pytest, npm test, tsc...) | <img src="docs/img/pose-github.gif" width="96" alt="github"><br>**Git and GitHub** (commit, push, pull, gh) | <img src="docs/img/pose-mail.gif" width="96" alt="mail"><br>**Mail and messages** (Gmail, Slack, Telegram...) | <img src="docs/img/pose-data.gif" width="96" alt="data"><br>**Querying a database** |
| <img src="docs/img/pose-calendar.gif" width="96" alt="calendar"><br>**Calendar** | <img src="docs/img/pose-agents.gif" width="96" alt="agents"><br>**Directing agents** | <img src="docs/img/pose-background.gif" width="96" alt="background"><br>**Background jobs** orbit its head: gear = script, small clone = agent, globe = web | <img src="docs/img/pose-background-done.gif" width="96" alt="background-done"><br>**A background job ends:** its icon pops |
| <img src="docs/img/pose-waiting.gif" width="96" alt="waiting"><br>**It is your turn:** Claude asked you a question | <img src="docs/img/pose-error.gif" width="96" alt="error"><br>**Trouble:** three errors in a row | <img src="docs/img/pose-slow.gif" width="96" alt="slow"><br>**Slow action:** running for more than 60 seconds | <img src="docs/img/pose-done.gif" width="96" alt="done"><br>**Done:** Claude has just finished |
| <img src="docs/img/pose-sleep.gif" width="96" alt="sleep"><br>**Asleep:** idle for more than 4 minutes | <img src="docs/img/pose-context-60.gif" width="96" alt="context-60"><br>**Context from 50%:** yellow halo | <img src="docs/img/pose-context-78.gif" width="96" alt="context-78"><br>**Context from 70%:** orange halo, worried | <img src="docs/img/pose-context-95.gif" width="96" alt="context-95"><br>**Context from 85%:** red halo, dizzy. Time for `/compact` or a new chat |

The halo always shows how full the context is: green, yellow, orange, red. It also turns red after three errors in a row, and blinks white when Claude is waiting for you.

Where the animated mascot is not available, a text face takes its place and changes expression with the context: `(^_^)` below 25%, `(•_•)` below 70%, `(°o°)` below 85%, `(×_×)` beyond.

## The panel

| Where | What it shows |
| --- | --- |
| **Top border** | Model, effort level, fast mode; on the right, how long the chat has been open |
| **CONTEXT** | Tokens in use out of the real window. The tick on the bar is the point where Claude Code compacts by itself. Below: free tokens (or the compaction point) and how long the prompt cache lasts |
| **WEEK** | Weekly plan usage and reset time. Pink = this chat, cyan = the other chats on this computer, the rest = other devices. The tick is the end-of-week estimate at the current pace |
| **Activity** | Folder and git branch, end-of-week estimate, tools and agents used, skills used, lines added and removed (the last ones go when room is short) |
| **CPU and RAM** | The whole bar is the computer; its red end is this chat, with every program it started. The mascot does the measuring: without it only the totals show (nothing on macOS) |
| **Under the mascot** | Other open chats: ☼ working, ■ idle |
| **Bottom border** | A warning when a limit is close, the 5-hour window (if your plan has one), your plan |

Below 88 columns or 28 rows the panel becomes a few plain lines.

The "chat" and "this PC" shares are **estimates**. Claude Code only reports the total percentage, so the HUD splits it by weighing the tokens in your local transcripts. The initial weights come from an unofficial measurement by [Atlas ADE](https://atlas-ade.dev/docs/plan-usage-burn-data/) (MIT), then the HUD calibrates itself on your own meter. Until it has seen 5 points of growth, the figures on plans other than Ultra are upper bounds.

## Handoff

When the plan is about to run out, Hudini can pack the project so that another Claude Code session, on another computer or with another person, can carry on.

At **97% of the week** or **90% of the 5 hours** a window opens and asks. **Nothing is saved unless you say yes**, and it asks once per chat and per limit period.

| Choice | What happens | Tokens |
| --- | --- | --- |
| **Save only** | A script saves everything | none, so it also works at 100% |
| **Save with summary** | The same, then a short summary written by Haiku, when the files are already safe | a few thousand |
| **Not now** | Nothing. You can still type `/handoff` | none |

`/handoff` does the same at any time: the script saves, then Claude adds the summary itself, in a single step. Claude cannot start it on its own.

The package goes to `Documents/Claude-Handoff/<date>_<project>_<chat>/`:

| File | Content |
| --- | --- |
| `HANDOFF.md` | Start here: how to resume, requests, last replies, list of files, Git state, skills and MCP servers needed |
| `SUMMARY.md` | Goal, done, to do, next step (if you asked for it) |
| `CONVERSATION.md` | The whole conversation, without tool output |
| `files/`, `other-files/` | Files changed or consulted, inside and outside the project folder. The whole project, when it has no Git remote or has commits not pushed |
| `changes.patch` | Uncommitted Git changes |

On the other side Hudini is not needed: open Claude Code in that folder and write "Read HANDOFF.md and carry on".

Limits: 20 MB per file, 200 MB and 500 files in all. Files that look like passwords or keys stay out, and recognised keys are removed from the texts, but **the check is not infallible: read the package before sharing it**. If your Documents folder is synchronised (OneDrive, iCloud), the package is too.

To change the thresholds, set `handoffWeek` and `handoffFive` in `~/.claude/hud/config.json`; `"handoff": false` turns the question off. The window uses PowerShell on Windows, `osascript` on macOS and `zenity` on Linux (macOS and Linux not tested yet).

## Install

You need Claude Code signed in with a subscription (without one the weekly part stays empty) and [Node.js](https://nodejs.org) 20 or later.

```
git clone <repository address> hudini
cd hudini
node install.mjs --lang en
```

Then open a new Claude Code chat. The installer copies the files to `~/.claude/hud`, builds the mascot from source with the compiler included in Windows, backs up `settings.json` and adds the status line. If you already have one, it stops and changes nothing unless you add `--force`.

| Option | Effect |
| --- | --- |
| `--lang en\|fr\|es\|it` | Language. Without it, the system language |
| `--show-name` | Shows your first name next to the plan (off by default, so screenshots stay anonymous) |
| `--no-mascot` | Text face only |
| `--no-handoff` | No question at the limits and no `/handoff` skill; `--handoff` turns them back on |
| `--force` | Replaces an existing status line |

To change language or hide your name later, edit `lang` and `showName` in `~/.claude/hud/config.json`. To uninstall, remove `statusLine` from `~/.claude/settings.json` and delete `~/.claude/hud` and `~/.claude/skills/handoff`.

## Compatibility

| System | Panel | Mascot |
| --- | --- | --- |
| Windows, classic console (conhost) | yes | animated |
| Windows Terminal, VS Code | yes | text face |
| macOS, Linux | should work, not tested yet | text face |

The mascot is a transparent window placed over the classic console, which newer terminals do not expose. To see it, open the classic console with `conhost.exe powershell` and start `claude` there.

## Privacy

- Nothing leaves your computer: the code makes no network requests.
- It reads local Claude Code files: chat transcripts, open sessions, and `.claude.json`, from which it takes only the plan name (and your first name, if you ask for it). It never opens the credentials file.
- The mascot reads the left edge of the console text to find its place, and the mouse position to follow it with its eyes. It stores neither.
- It writes only small counters to the `hudini` folder inside the temporary folder. They contain chat ids, token counts, skill names, the plan name and, only with `--show-name`, your first name. Never message text or project names.
- Only if you say yes to the handoff, or type `/handoff`, it writes the conversation and the project files to your Documents folder. The optional summary goes through Claude Code itself, like any other message.
- The panel shows the folder name and git branch: check them before sharing a screenshot.

## How it works

| File | Role |
| --- | --- |
| `src/hudini.mjs` | Draws the panel; Claude Code runs it at every update |
| `src/hudini-week.mjs` | Counts the weekly shares in the background, at most once a minute |
| `src/i18n.mjs` | All the texts. To add a language, copy a block and translate it |
| `src/hudini-handoff.mjs`, `src/ask.ps1`, `src/skill/` | The handoff: script, question window, `/handoff` skill |
| `src/mascot/` | The mascot in C#: drawing, activity detection, transparent window |
| `tools/` | Demo with invented data and generator of the pictures on this page |

The HUD relies on internal Claude Code files that are not a public interface, so an update may break some parts. Tested with Claude Code 2.1.355 on Windows 10.

Try it without installing, and run the tests:

```
node tools/demo.mjs en
node --test test/hud.test.mjs test/handoff.test.mjs
test\mascot-test.cmd
```

## License

[MIT](LICENSE). Contributions and new languages are welcome.
