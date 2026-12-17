# Body structure

- [Progressive disclosure](#progressive-disclosure)
- [What goes in `SKILL.md`](#what-goes-in-skillmd)
- [What earns a place](#what-earns-a-place)
- [Writing rules](#writing-rules)
- [Calibrate specificity to fragility](#calibrate-specificity-to-fragility)
- [Instruction patterns](#instruction-patterns)
- [Splitting a long `SKILL.md`](#splitting-a-long-skillmd)
- [Updating a skill from experience](#updating-a-skill-from-experience)

## Progressive disclosure

| Tier | Loaded | Budget |
|---|---|---|
| `name` + `description` | Every session, for every skill | ~100 tokens; see [description.md](description.md) |
| `SKILL.md` body | When the skill activates | Under ~150 lines |
| `references/`, `scripts/`, `assets/` | When the body tells the agent to | One topic per file |

The Agent Skills spec and Anthropic's guidance allow a body up to 500 lines (under ~5,000
tokens). Treat that as a ceiling, not a target: a long `SKILL.md` gets skimmed, and a trap
recorded on line 400 gets re-derived by the next agent because nobody read that far. An
index that fits on a screen is read whole. Claude Code also loads the body once and does not
re-read it on later turns; after the conversation is compacted it re-attaches only the first
5,000 tokens or so of each loaded skill. What matters most goes at the top.

- **References one level deep.** `SKILL.md` links to every reference file directly; a
  reference does not send the agent on to a third file. Agents often preview nested files
  (for example the first 100 lines) and miss what is further down.
- **A table of contents at the top of any reference file over 100 lines**, for the same
  reason: a partial read still shows what the file covers.
- **Organise references by domain or task**, so one task loads one file.
- **Say whether to run or to read.** "Run `scripts/analyze.py`" and "See
  `scripts/analyze.py` for the algorithm" lead to different actions.

## What goes in `SKILL.md`

- One paragraph on what the skill is for and what it is not for.
- Anything **every** use needs: placeholders, where private values live, a rule that, if
  missed, causes damage.
- An *"about to… → read X.md"* table. Name each reference for the moment it is needed, not
  for its content: "If the API returns a non-200, read `references/api-errors.md`."
- A short checklist or workflow, if the task has a fixed order.

Useful headings, when they apply: *When to use*, *Prerequisites*, *Workflow*, *Gotchas*,
*Troubleshooting*, *Where to look*. Skip any that would only restate general knowledge.

## What earns a place

Only what the agent would not do correctly on its own:

- Project conventions: naming, tools, which API or endpoint.
- Exact command sequences where order or flags matter.
- **Gotchas**: non-obvious facts that cause mistakes, stated as fact plus reason:

  ```markdown
  - The `users` table soft-deletes — always add `WHERE deleted_at IS NULL`.
  - `user_id` in the DB = `uid` in auth = `accountId` in billing.
  - `/health` returns 200 while the DB is down; use `/ready`.
  ```

- Output templates the agent should pattern-match.
- What was tried and does **not** work, when it looks like the obvious fix — otherwise the
  next agent tries it again.

## Writing rules

- **One term per concept.** If it is an "endpoint" in one section, it is not a "route" or a
  "URL" in the next; the agent may treat them as different things.
- **Forward slashes in paths to the skill's own files**, even in a Windows-only skill
  (`scripts/helper.py`). Backslashes break on other platforms and in bash. A PowerShell or
  cmd command that targets a Windows path is a different matter: write it as that shell
  expects.
- **No dated instructions** ("if before August, use the old API"): they go stale silently.
  Describe the current way; put a superseded way in a clearly marked *Legacy* section if
  agents still meet it.
- **Name MCP tools in full**, in the form the target agent uses; a bare tool name can fail
  with "tool not found" when several servers are connected. Anthropic's guidance writes
  `ServerName:tool_name`; in Claude Code the callable name, also used in `allowed-tools`, is
  `mcp__server__tool`.
- **Concrete examples over abstract description**: an input and the expected output.
- **When a rule keeps being ignored**, make it stronger and give the reason ("MUST filter
  test accounts: they skew the totals"), and move it nearer the top.

## Calibrate specificity to fragility

Be prescriptive where a step is fragile or order-sensitive ("Run exactly … Do not add
flags."). Give freedom and explain the *why* where the task is flexible ("Check for
injection, missing auth checks and leaky errors. Order does not matter.").

## Instruction patterns

- **Defaults, not menus.** Recommend one approach; mention the alternative in one line and
  when to switch to it.
- **Procedures over declarations.** Teach how to approach a class of problems, not the
  answer to one instance.
- **Checklists** for multi-step workflows, so the agent can track progress.
- **Validation loops:** make the change, run the validator, fix and re-run, proceed only
  when it passes.
- **Plan → validate → execute** for batch or destructive work: write the plan to a file,
  validate it against the source of truth, then apply it. Support `--dry-run`.

## Splitting a long `SKILL.md`

1. Pick topic boundaries by *when* each part is needed (rebuild, deploy, monitor), not by
   document order.
2. **Move** each section verbatim into `references/<topic>.md`. Do not copy and then
   paraphrase: the copy drifts and the original's detail is lost.
3. Rewrite internal cross-references to point at the new file.
4. Leave `SKILL.md` as the map: description, when to use, the index table, the few rules every
   use needs.
5. Check coverage against git before committing: every line removed from `SKILL.md` must
   appear in a reference file (`git diff --stat` plus a line-by-line check of the deleted
   hunks).
6. Re-read the description: a split is often when you notice it only covers the first topic.

## Updating a skill from experience

When a session discovers a trap, record it in the skill in the same change as the fix, with
the date and the reason. Agent-written edits to skills are only safe because they are
git-tracked and reviewed; keep them that way.
