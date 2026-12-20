---
name: write-docs
description: How obase-cms-starter writes and updates its developer documentation - README.md, docs/architecture.md, docs/development.md, docs/deploy.md and the agent rules in AGENTS.md - with Diátaxis, facts taken from the code, the humanizer pass, and a doc-writer agent checked by two reviewer agents. Use this skill whenever someone asks to write, update, restructure or review those docs, "document this", update the README, explain a decision, or after a change that makes a doc wrong (a new script, variable, command, flag, dependency or rule), even if they do not say "docs".
---

# Write the developer documentation

The readers are developers who start a site from this template, and the coding agents that work in it.
They know web development; they do not know this repository.

| File | Diátaxis type | Holds |
|---|---|---|
| `README.md` | entry point | What the template is, the stack in one list, quick start, links into `docs/`. Short. |
| `docs/development.md` | how-to + reference | Setup, commands, feature flags, skills and agents, library versions. |
| `docs/deploy.md` | how-to | Static and server deployment, the dev stack. |
| `docs/architecture.md` | explanation | Idea, boundary to obsidian-supabase-cms, decisions and why, layout, what is not built yet. |
| `AGENTS.md` | reference for agents | Rules, checks, agent setup. Terse. Leave the `nextjs-agent-rules` block untouched. |

Use the `writing-documentation` skill for the Diátaxis type of the section you write (its
`references/` file for that type), and keep each section to one type: a how-to does not explain why,
the explanation does not list commands; link instead.

## Rules

- **Facts from the code**, never from memory: `package.json` (scripts, versions), `scripts/*.sh`,
  `next.config.ts`, `env.ts`, `.env.example`, `flags.ts`, `.claude/settings.json`, `skills-lock.json`,
  `.github/workflows/checks.yml`. If code and a doc disagree, the code is right; fix the doc and say so.
- **Project-specific parts are marked.** The Coder dev stack, the `obsidian` workspace and the
  zehe-gbr hosts are this project's setup; a developer using the template will not have them. Keep them
  in their own sections ("Dev stack") and never make the general instructions depend on them.
- **No secrets, no personal data** in examples: placeholders like `<project-ref>`.
- **Lean.** Every sentence earns its place; tables for commands and settings; no repetition across
  files, link to the one place that says it.
- **Natural language**: run the `humanizer` skill over every changed section. Second person, plain,
  short sentences, international English, no marketing words.
- Commands are copy-pasteable and were run while writing.

## Process

For a small change (a line, a table row), edit directly and apply the humanizer.

For a new section or a restructure, the orchestrator (the main session) uses the agents in
`.claude/agents/`:

1. `doc-writer` writes or revises the given sections (give it the file, section, Diátaxis type and what
   changed in the code).
2. `doc-reviewer-lean` and `doc-reviewer-audience` review **in parallel**. Reviewers never edit; they
   answer per section with concrete edits or "clear".
3. `doc-writer` applies the findings. At most two review rounds; if the reviewers still disagree, the
   orchestrator decides and says why.

If an agent type is not available by name (agents load at session start), start a general-purpose
subagent and tell it to read `.claude/agents/<name>.md` first and follow it.

## Done when

- Every command in the changed sections was run and works.
- `scripts/checks.sh` passes (it checks no doc, but a doc change usually comes with code).
- Links between the files resolve.
- Both reviewers answered "clear", or the orchestrator recorded the decision.
