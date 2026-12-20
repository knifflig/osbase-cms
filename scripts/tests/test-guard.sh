#!/usr/bin/env bash
# Tests .claude/hooks/guard.mjs with tool calls as Claude Code sends them: which are denied, which pass.
# shellcheck disable=SC2016 # the commands under test are literal strings
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

failed=0
call() { node .claude/hooks/guard.mjs <<< "$1"; }
bash_call() { node -e 'process.stdout.write(JSON.stringify({tool_name:"Bash",tool_input:{command:process.argv[1]}}))' "$1"; }
tool_call() { node -e 'process.stdout.write(JSON.stringify({tool_name:process.argv[1],tool_input:{[process.argv[2]]:process.argv[3]}}))' "$1" "$2" "$3"; }
expect() { # expect deny|allow <label> <json>
  out=$(call "$3")
  if [ "$1" = deny ] && grep -q '"permissionDecision":"deny"' <<< "$out"; then echo "ok - denies $2"
  elif [ "$1" = allow ] && [ -z "$out" ]; then echo "ok - allows $2"
  else echo "not ok - expected $1: $2 (got: ${out:-nothing})"; failed=1; fi
}

expect deny "supabase db push" "$(bash_call 'npx supabase db push')"
expect deny "supabase migration new" "$(bash_call 'supabase migration new add_notes')"
expect deny "a version-suffixed supabase CLI" "$(bash_call 'npx supabase@latest migration new x')"
expect deny "supabase db reset after cd" "$(bash_call 'cd x && supabase db reset --linked')"
expect deny "psql" "$(bash_call 'psql "$DB_URL" -c "select 1"')"
expect deny "the DB_URL variable" "$(bash_call 'echo ${DB_URL}')"
expect deny "cat .env.local" "$(bash_call 'cat .env.local')"
expect deny "grep in .env" "$(bash_call 'grep KEY .env')"
expect deny "source .env.production" "$(bash_call 'set -a; . ./.env.production')"
expect deny "the Coder login" "$(bash_call 'ls .setup-state/coder/')"
expect deny "Read .env.local" "$(tool_call Read file_path /repo/.env.local)"
expect deny "Read .env" "$(tool_call Read file_path .env)"
expect deny "Grep in .env*" "$(tool_call Grep glob '.env*')"
expect deny "Read the Coder session" "$(tool_call Read file_path /repo/.setup-state/coder/session)"
expect deny "Write a migration" "$(tool_call Write file_path /repo/supabase/migrations/1_x.sql)"
expect deny "Edit a .sql file" "$(tool_call Edit file_path /repo/sql/views.sql)"
expect deny "an MCP apply_migration" '{"tool_name":"mcp__supabase__apply_migration","tool_input":{}}'
expect deny "an MCP execute_sql" '{"tool_name":"mcp__x__supabase_execute_sql","tool_input":{}}'

expect allow "npm run build" "$(bash_call 'npm run build')"
expect allow "supabase gen types" "$(bash_call 'npx supabase gen types typescript --db-url x')"
expect allow "cat .env.example" "$(bash_call 'cat .env.example')"
expect allow "a file named environment.ts" "$(bash_call 'cat lib/environment.ts')"
expect allow "env.ts" "$(tool_call Read file_path /repo/env.ts)"
expect allow "Read .env.example" "$(tool_call Read file_path /repo/.env.example)"
expect allow "Write a component" "$(tool_call Write file_path /repo/components/nav.tsx)"
expect allow "an MCP list_tables" '{"tool_name":"mcp__x__supabase_list_tables","tool_input":{}}'
expect allow "input that is not JSON" 'not json'

if [ "$failed" != 0 ]; then echo "guard tests FAILED"; exit 1; fi
echo "guard tests passed"
