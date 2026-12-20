#!/usr/bin/env bash
# Agent skills in .claude/skills: list, check, add, update, licenses.
#
# Three kinds of skill live there:
#   third-party  installed with the `skills` CLI, pinned by commit and hash in skills-lock.json
#   vendored     copied by hand, with SOURCE.md (origin, commit, license) and LICENSE
#   own          written for this repository
# Third-party skills are copies, committed with the repository, so every session (local or
# cloud) has the same skills without a network call. Review the diff after add or update:
# skills run with the agent's permissions.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
SKILLS_CLI="skills@1.11.0"
dir=.claude/skills
lock=skills-lock.json
licenses=.claude/skill-licenses
export DO_NOT_TRACK=1 DISABLE_TELEMETRY=1

# "name<TAB>source<TAB>commit" for each skill in the lock file
locked() {
  [ -f "$lock" ] || return 0
  node -e '
    const l = require(process.argv[1]).skills ?? {};
    for (const [n, s] of Object.entries(l)) console.log([n, s.source, s.commit].join("\t"));
  ' "$root/$lock"
}

# The frontmatter value of a key in a SKILL.md (first line only)
front() { awk -v k="$2" 'NR==1&&$0!="---"{exit} NR>1&&$0=="---"{exit} index($0,k": ")==1{sub(k": *",""); gsub(/^["'\'']|["'\'']$/,""); print; exit}' "$1"; }

kind() {
  if locked | cut -f1 | grep -qx "$1"; then echo third-party
  elif [ -f "$dir/$1/SOURCE.md" ]; then echo vendored
  else echo own; fi
}

license_file() { echo "$licenses/${1//\//__}.txt"; }

cmd_list() {
  for d in "$dir"/*/; do
    n=$(basename "$d")
    case $(kind "$n") in
      third-party) printf '%-36s third-party  %s\n' "$n" "$(locked | awk -F'\t' -v n="$n" '$1==n{print $2" @ "substr($3,1,12)}')" ;;
      vendored)    printf '%-36s vendored     %s\n' "$n" "$(grep -oE 'https://github.com/[^ ),]+' "$d/SOURCE.md" | head -1)" ;;
      own)         printf '%-36s own\n' "$n" ;;
    esac
  done
}

cmd_check() {
  local fail=0 n f src
  err() { echo "skills: $*" >&2; fail=1; }
  for d in "$dir"/*/; do
    n=$(basename "$d"); f="$d/SKILL.md"
    [ -f "$f" ] || { err "$n: no SKILL.md"; continue; }
    [ "$(front "$f" name)" = "$n" ] || err "$n: frontmatter name is not '$n'"
    [ -n "$(front "$f" description)" ] || grep -q '^description:' "$f" || err "$n: no description"
    if [ "$(kind "$n")" = vendored ]; then
      [ -f "$d/LICENSE" ] || err "$n: vendored without LICENSE"
    fi
  done
  while IFS=$'\t' read -r n src _; do
    [ -d "$dir/$n" ] || err "$n: in $lock but not in $dir"
    [ -f "$(license_file "$src")" ] || [ -n "$(front "$dir/$n/SKILL.md" license 2>/dev/null)" ] \
      || err "$n: no license for $src (run: scripts/skills.sh licenses)"
  done < <(locked)
  [ "$fail" = 0 ] && echo "skills: $(find "$dir" -mindepth 2 -maxdepth 2 -name SKILL.md | wc -l | tr -d ' ') skills ok"
  return "$fail"
}

# Fetch the license of each third-party source at its locked commit
cmd_licenses() {
  mkdir -p "$licenses"
  locked | cut -f2,3 | sort -u | while IFS=$'\t' read -r src commit; do
    out=$(license_file "$src")
    for name in LICENSE LICENSE.md license.md license LICENSE.txt; do
      if curl -fsSL "https://raw.githubusercontent.com/$src/$commit/$name" -o "$out.tmp" 2>/dev/null; then
        { echo "Source: https://github.com/$src at $commit ($name)"; echo; cat "$out.tmp"; } > "$out"
        rm -f "$out.tmp"; echo "skills: license of $src -> $out"; continue 2
      fi
    done
    rm -f "$out.tmp"
    echo "skills: $src has no license file; its skills must declare 'license:' in SKILL.md" >&2
  done
}

cmd_add() {
  [ $# -eq 2 ] || { echo "usage: scripts/skills.sh add <owner/repo> <skill>" >&2; exit 2; }
  npx -y "$SKILLS_CLI" add "$1" --skill "$2" --agent claude-code --project --yes --copy
  cmd_licenses
  echo "skills: added $2. Review it before committing: git diff --stat; git status $dir"
}

cmd_update() {
  npx -y "$SKILLS_CLI" update --project --yes "$@"
  cmd_licenses
  echo "skills: updated. Review the changes before committing: git diff $dir $lock"
}

case "${1:-}" in
  list) cmd_list ;;
  check) cmd_check ;;
  licenses) cmd_licenses ;;
  add) shift; cmd_add "$@" ;;
  update) shift; cmd_update "$@" ;;
  *) echo "usage: scripts/skills.sh list|check|licenses|add <owner/repo> <skill>|update [skill...]" >&2; exit 2 ;;
esac
