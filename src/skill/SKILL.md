---
name: handoff
description: Saves the current project (files, conversation, instructions) in Documents/Claude-Handoff, ready for another Claude Code session, computer or person.
disable-model-invocation: true
allowed-tools: Bash(node "{{HUD}}/hudini-handoff.mjs" save *), Write
effort: low
---
The package is already saved; this is the result (first line = folder):

!`node "{{HUD}}/hudini-handoff.mjs" save ${CLAUDE_SESSION_ID}`

The plan limit may be close, so spend as little as possible: exactly one tool call, no reading, no checks, no agents.
Write `SUMMARY.md` in that folder, in the user's language, at most 200 words, from what you already know:
goal, done, still to do, next step, warnings (things tried that failed, decisions of the user). No passwords, keys or tokens.
Then answer with one line: the folder path. If the result above is an error, report it and stop.
