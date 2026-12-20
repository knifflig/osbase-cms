#!/usr/bin/env node
// PreToolUse guard for coding agents in this repository. It denies, with the reason:
//   - building Supabase: migrations, schema files, db push/reset/diff/pull, psql, SQL-running MCP
//     tools. Supabase's schema belongs to the sister repository obsidian-supabase-cms.
//   - secrets entering the agent's context: .env files (not .env.example) and the Coder login.
// Everything else is allowed. Claude Code sends the tool call as JSON on stdin.
// Limits: it reads command text and tool paths, so a schema file written by a shell command
// (echo > x.sql) or a secret read through an indirect path gets through. It is a guard rail for
// agents that follow AGENTS.md, not a sandbox.

const OWNER =
  "Supabase's schema and migrations belong to obsidian-supabase-cms; this repository only reads Supabase (AGENTS.md).";
const SECRET =
  "secrets stay out of the agent's context: use .env.example for names, env.ts for validation (AGENTS.md).";

const bashRules = [
  [
    /\bsupabase(@[\w.-]+)?\s+(migration|db\s+(push|reset|diff|pull|query|dump|lint)|link|secrets|functions\s+deploy|seed|branches)\b/,
    OWNER,
  ],
  [/\b(psql|pg_dump|pg_restore)\b/, OWNER],
  [/\$\{?DB_URL\b/, OWNER],
  [/(^|[\s'"=/<>|;&(])\.env(\.(?!example\b)[\w.-]+)?(?![\w.-])/, SECRET],
  [/\.setup-state\/coder\b/, SECRET],
];

const mcpRules =
  /(apply_migration|execute_sql|deploy_edge_function|create_branch|merge_branch|reset_branch|rebase_branch)$/;

const isEnvFile = (p) => /(^|\/)\.env(\.(?!example$)[^/]+)?$/.test(p);
const isCoderLogin = (p) => /(^|\/)\.setup-state\/coder(\/|$)/.test(p);
const isSchemaFile = (p) => /(^|\/)supabase\/(migrations|schemas)\//.test(p) || /\.sql$/i.test(p);

function check({ tool_name: tool = "", tool_input: input = {} }) {
  if (tool === "Bash") {
    const cmd = String(input.command ?? "");
    for (const [re, why] of bashRules) if (re.test(cmd)) return why;
    return null;
  }
  if (tool.startsWith("mcp__") && mcpRules.test(tool)) return OWNER;

  const paths = [input.file_path, input.notebook_path, input.path, input.glob].filter(Boolean).map(String);
  for (const p of paths) {
    if (isEnvFile(p) || isCoderLogin(p) || (tool === "Grep" && /\.env\*?$/.test(p))) return SECRET;
    if (["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(tool) && isSchemaFile(p)) return OWNER;
  }
  return null;
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let call;
  try {
    call = JSON.parse(raw);
  } catch {
    process.exit(0); // not a tool call: nothing to guard
  }
  const reason = check(call);
  if (reason) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason: `Blocked by .claude/hooks/guard.mjs: ${reason}`,
        },
      }),
    );
  }
});
