---
title: "Enigma: one brain for my AI agents"
description: A private repo that holds the rules, skills and settings of every AI agent I use, with a reason written down for every change.
tags: [AI Tooling, Agents, NixOS, Git]
category: backend
date: 2026-12-04
---

### Problem

I use more than one coding agent. Claude Code and OpenCode run on my laptop, and Hermes runs on my server. Each one has its own folder for instructions, and I was copying the same files between them by hand.

You can guess how that went. The copies drifted. OpenCode was reading some skills twice, once from each folder. I had about 28 `.bak` files, and not one of them could tell me why I had made it.

The server was worse. Hermes edits its own skills while it works, and eleven of the skills it came with had been changed without any record of what changed. One reinstall would have wiped all of it, and I wouldn't have known what was gone.

### Solution

One private git repo. The laptop tools read straight from it through folder links, so there's nothing left to copy. The server installs its files from the same repo through Nix. Hermes can still edit its own skills, and every evening it pushes them to a branch where I can read what it changed.

Agents can suggest a change to their own rules. It only counts once I've read it and committed it.

### The part that matters

The most useful file in there isn't a skill. It's a plain list of decisions. Every entry says three things: what changed, why, and how I'd notice if it broke.

The last one does the most work. "Add a rule" is easy to write and impossible to check a month later. "It broke if an agent opens the XML by hand again" is something I can actually look for.

### What I've learned

- **Instructions cost something.** One project's instruction file had grown to 235 lines, and the agent loaded it on every single turn. I cut it to 100 and moved the rest into skills that load when they're needed. Some of what I cut was already wrong.
- **A correction I give twice becomes a check.** A test or a hook gets followed. The fifth reminder in a text file doesn't.
- **Two copies never stay equal.** When I finally compared the server's skills with the laptop's, each side had rules the other was missing.
- **Keys never go in.** The settings only point to where a key lives.

### Role

It's mine, for my own setup. The agents do plenty of the editing, and I read what goes in.

### Stack

- **Storage:** a git repo and Markdown
- **Laptop:** folder links into the repo, on Windows
- **Server:** NixOS, with the repo as a flake input
- **Agents:** Claude Code, OpenCode, Hermes

### Status

In use since December 2026. The repo stays private because it knows too much about how I work, so this page is as much of it as you'll see.
