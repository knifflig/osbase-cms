# Source

Installed from https://github.com/pbakaus/impeccable (Apache-2.0, see `LICENSE`) with
`npx impeccable@4.13.16 install -y --providers=claude --scope=project`: skill 4.13.16,
engine 0.1.51 (`scripts/VERSION`). Nothing in this folder is changed; `LICENSE` and this
file are added.

The installer also wrote the five `.claude/agents/impeccable-*.md` subagents and its hooks.
It puts the hooks into `.claude/settings.local.json`, which git ignores; they were moved into
`.claude/settings.json` so every session, cloud included, runs them.

`scripts/impeccable` is a launcher: on first use it downloads the engine binary for engine
0.1.51 from the GitHub releases of pbakaus/impeccable into `~/.impeccable/bin/`, checked
against `scripts/engine-checksums.txt`. `.claude/settings.json` sets `DO_NOT_TRACK=1` and
`IMPECCABLE_NO_UPDATE_CHECK=1`.

Update: run the install command with a newer version, move the hooks from
`.claude/settings.local.json` into `.claude/settings.json` again, delete the local file,
review `git diff .claude`, and change the versions here.
