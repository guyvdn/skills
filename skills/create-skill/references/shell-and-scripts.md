# Shell commands and scripts in a skill

- [Three traps that fail silently](#three-traps-that-fail-silently): load-time argument
  substitution, a fresh shell per call, load-time command injection
- [Copy-paste hygiene](#copy-paste-hygiene)
- [When to bundle a script](#when-to-bundle-a-script), and
  [designing one for an agent](#designing-a-script-for-an-agent)

## Three traps that fail silently

Each one produces a command that *runs* and returns something plausible from the wrong
place. Nothing errors, so they survive review and surface later as a confidently wrong
answer.

> This file spells the placeholders out as "dollar-1" and so on. Written literally, they
> would be substituted when a skill containing them loads — the bug being described.

### 1. Argument placeholders are substituted at load time

A `SKILL.md` is templated like a slash command. Before the agent sees it, Claude Code
replaces dollar-ARGUMENTS with the caller's argument text, dollar-0, dollar-1 … with
individual words of it, and dollar-NAME with the matching entry when the frontmatter
declares `arguments`. A helper that takes a positional parameter is therefore rewritten by
whatever the user typed.

A real case: a skill defined a helper that fetched `contents/` + dollar-1 through `gh api`.
Invoked with *"What is the payments service?"*, it loaded as `contents/is` — the second word
of the question — and every fetch in the skill requested a path built from the prompt.

- Do not use positional parameters in a skill's shell snippets. Spell arguments out, or
  use **named** variables (`$SYS`, `$DIR`) that are not declared in `arguments`; those pass
  through untouched.
- When a literal dollar sign must stand before a digit, `ARGUMENTS` or a declared name (a
  price, a regex group), escape it with one backslash; a doubled backslash does not escape.
- Use substitution only on purpose, in a skill meant to be run as `/name [args]` in Claude
  Code. Copilot does not document any substitution, so the same skill there sees the
  placeholder as literal text: a skill for both takes its input from the conversation.

### 2. Each Bash call is a fresh shell

The working directory may persist between tool calls; environment variables and functions
do not. A variable set in one code block is empty in the next, so a path built from it
collapses:

```bash
# Block 1
REPO=owner/name
# Block 2 — separate call: REPO is empty, the URL is malformed, the command still runs
gh api repos/$REPO/contents/file.md
```

Make each command self-contained, or keep a variable and all its uses in **one** block and
say in the text that the block must run as one call.

### 3. A `!` directly before a backtick span runs at load time

In Claude Code, an exclamation mark followed by a backtick-quoted command, at the start of a
line or after whitespace, is *dynamic context injection*: the command runs when the skill
loads and its output replaces it. Use it deliberately to feed live data in (a PR diff, the
current branch). A code fence whose language tag is `!` (three backticks then `!`) is the
block form and runs the same way.

- An injected command that fails aborts the whole skill load; append `|| true` when a
  non-zero exit is acceptable.
- Which shell runs it depends on the `shell` frontmatter field
  ([frontmatter.md](frontmatter.md)); `shell: bash` fails on Windows without Git Bash.
- Organisations can switch injection off (`disableSkillShellExecution`); the command is
  then replaced by a notice, so a skill should still work, or say what to run, without it.
- When documenting shell history expansion, an interactive-CLI `!` prefix, or the syntax
  itself, keep the `!` out of those positions or the skill executes the example.

## Copy-paste hygiene

- **Pin every fetch-and-run.** `npx eslint@10.17.0`, `uvx ruff@0.8.0`, `pip install pkg==1.2.3`. An
  unpinned `npx`/`uvx` runs whatever was published last — a real supply-chain hole and the
  defect security scanners most often find for good reason. When warning against the
  unpinned form, describe it in words: an unpinned command in a code span is copy-pasteable
  and is itself a finding.
- **Check the publisher before pinning.** A pin protects against a changed release, not
  against the wrong package: a common tool name on npm or PyPI may belong to someone other
  than the project you mean. Follow the link from the project's own docs.
- **No `<…>` placeholders in commands meant to be pasted.** In a shell `<` is input
  redirection. Use a concrete stand-in (`my-skill`) or an upper-case word (`OWNER/REPO`).
- **Say which shell.** A PowerShell snippet in a block tagged `bash`, or the reverse, fails
  on the first `$`.
- **Reference bundled files by a path that works from any directory.** In Claude Code,
  `${CLAUDE_SKILL_DIR}/scripts/x.sh` resolves to the skill's folder wherever it is installed;
  other agents resolve paths relative to the skill root.

## When to bundle a script

Reference an existing tool directly (pinned) when one command does the job. Bundle a tested
script in `scripts/` when the agent keeps reinventing the same logic across runs, when the
steps must be exact, or when the output needs parsing. List each script in `SKILL.md` with
one line on what it does and when to run it.

### Designing a script for an agent

- **Non-interactive.** No prompts; take input from flags, environment variables or stdin.
  `Read-Host`, `input()` or a pager hang an agent's shell until it times out.
- **`--help`** that documents every flag — it is how the agent learns the interface.
- **Solve, don't punt.** Handle the expected failures in the script (missing file, empty
  result) instead of exiting and leaving the agent to work it out.
- **Errors say what went wrong, what was expected and what to try** — e.g. "Field
  `signature_date` not found. Available fields: …".
- **No magic numbers.** A timeout or retry count gets a comment saying why that value.
- **State the dependencies** in `SKILL.md` with the install command; do not assume a package
  is present. Some runtimes (the Claude API) have no network access at all.
- **Structured output** (JSON, CSV) on stdout; diagnostics on stderr.
- **Idempotent** — agents retry. "Create if missing" beats "create and fail on duplicate".
- **`--dry-run`** for anything destructive.
- **Bounded output** — summarise by default; offer `--offset` / `--limit` for detail.
- **Inline dependencies** so there is no install step: PEP 723 for Python
  (`# /// script` / `# dependencies = [...]`, run with `uv run`), and the equivalents for Deno,
  Bun or Ruby.
- If the repo lints or tests the skills' code, make the script pass that too.
