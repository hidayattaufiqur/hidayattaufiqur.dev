---
title: "Ariadne: D365FO metadata for coding agents"
description: A command-line tool that lets a coding agent read, change and check D365FO metadata, and say so when it doesn't know something.
tags: [D365FO, Go, SQLite, AI Tooling, CLI]
category: backend
order: 1
date: 2026-12-05
---

### Problem

I let coding agents help me with D365FO work, and for a long time they were confidently wrong. They would join two tables on a field that doesn't exist, or hook into a method that never runs. The code looks fine until you compile it, or worse, until someone posts a journal.

It's hard to blame them. A full D365FO installation on my laptop is around 318,000 metadata files. Nobody has that in their head, me included.

### The first attempt

In August I built [FnO Dev Copilot](/projects/fno-dev-copilot-case-study/), a small server that knew how D365FO tables relate to each other. I spent most of that project verifying the data: 39,380 relations, each one traced back to a source.

It answered its one question well. But relations are a small part of the job. Most of the time I need to know what's inside a class, what a form looks like, or who else touches a table, and it had nothing to say about any of that. It was also a snapshot, so it knew nothing about the code I'd written that morning.

So in September I started over, in Go, and read the real metadata instead. The relations I had so carefully verified are now only a hint that the new tool can import. It doesn't trust them, and nothing reads them yet.

### An answer you can check

The first version had one rule: every answer comes with proof. If it says a table has a field, it points at the file and the file's hash. If it hasn't looked everywhere, it says that too, because "not found" and "I stopped looking" are very different answers.

I thought I had that covered. Then in November I modelled the rule in Quint, a language for checking designs, and three of the seven laws I wrote down failed. When a file changed after indexing, the tool could still call it verified. It could also claim that an object didn't exist when its file had only moved on. I fixed both, and now there's a test that changes a file and asks every tool about it.

### Correct, and nobody used it

In December I went through 865 real tool calls from my own agents. They mostly used another tool, a VS Code extension, and it was easy to see why. Asking mine about `CustTable` returned 38 KB and still wasn't finished. A typical answer from the other one was 2 KB. All that proof was filling up the agent's memory before it could do any work.

So I rebuilt the output around what the agents had actually asked for. The proof is still there if you ask for it. On my own set of 24 questions, it now gets all 24 right. The extension gets 20. They are my questions, so take that with some salt.

That's also when it stopped being called `d365fo-mcp`. Ariadne is the one who gave Theseus the thread to get out of the labyrinth, and if you've ever followed a posting routine through D365FO, you get it.

### The question that cost me days

The feature I care about most came from a bad week. I needed a value filled in on `GeneralJournalEntry`. There was already code for it in the table's own methods, and it never ran, because the standard code writes that table in bulk and skips those methods. Finding a place where my code would run took days, and a lot of help from a senior developer.

`ariadne hook-points` answers that question now. It finds every place where the standard code writes a table, follows the callers up, and lists where you can hook in. It takes a few seconds.

### Role

I decide what it should do, write the specs, and review what comes back. Coding agents write most of the code. So yes, agents are building the tool that keeps agents honest, and they get checked like anyone else would, by tests that fail when an answer is wrong.

### Stack

- **Language:** Go, one binary
- **Index:** SQLite with full-text search, about 318,000 objects
- **Interface:** command line first, MCP for the agents that need it
- **References:** the D365FO compiler's own cross-reference database
- **Runs on:** Windows for everything, Linux for reading

### Key decisions

- **No embeddings.** The same question gives the same answer every time, and I can trace where it came from.
- **A command line before MCP.** An agent can chain a few lookups in one call, and the tool descriptions stay out of its memory.
- **Never touch Microsoft's code.** It writes to custom models only, and a change is written completely or not at all.
- **A clean check is not a compile.** It says so itself, and it can run the real compiler.

### Status

It's what my agents use for D365FO now. In December it learned to write: objects, labels and report layouts, and it can print a report without deploying it first. It isn't public yet.

FnO Dev Copilot is retired. Its verified relations still power the path finder in [FnO Navigator](https://fno.hidayattaufiqur.dev).
