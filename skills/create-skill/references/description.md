# Writing the description

The description is the only part of a skill the agent reads before deciding to load it, and
it sits in the context of **every** session next to every other skill's. Write it as a
trigger for the agent, not as a summary for a human.

```
✅ Analyses CSV files and charts tabular data. Use when asked to analyse a CSV, chart a
   table or summarise a spreadsheet — even if the user does not say "CSV".

❌ This skill handles CSV analysis.          (no trigger: when should it load?)
❌ I can help you analyse CSV files.          (first person)
❌ Helps with data.                            (vague)
```

## Rules

- **Third person.** The description is injected into the system prompt, so "I can help…"
  and "You can use this…" read as the wrong voice. "Processes X. Use when…" is the form
  Anthropic's guidance shows.
- **Lead with the main use case.** Claude Code cuts each entry in the skill listing at
  1,536 characters (`description` and `when_to_use` together; setting
  `skillListingMaxDescChars`). Whatever is past the cap is never seen.
- **Know the second limit: the listing budget.** The whole listing gets a share of the
  context window (about 1 %). With many skills installed, Claude Code drops whole
  descriptions, starting with the skills invoked least, so a rarely used skill can lose its
  trigger entirely however well it is worded. Remedies are settings, not wording:
  `skillListingBudgetFraction`, or `skillOverrides` set to `"name-only"` for low-priority
  skills to free room for the rest.
- **Name the user's intents and symptoms, not the implementation.** "My fan never stops",
  "the build hangs on restore", the exact error text a user would paste. Symptoms are what
  people type; the skill's internal method is not.
- **Include the non-obvious triggers.** The phrasings where the connection is not literal are
  the ones the agent misses.
- **Say where it does not apply** when a neighbouring skill or general question shares its
  keywords: "Not for X — use Y."
- **Match breadth to cost.** A broad description on a skill that only matters occasionally
  fires on loosely related questions and spends context. For narrow, operational skills
  (system tweaks, one-off fixes) use explicit-only phrasing: *"Use this skill only when the
  user explicitly asks to …"*. For a skill with side effects, use
  `disable-model-invocation: true` instead ([frontmatter.md](frontmatter.md)).
- **Widen it when the skill grows.** A skill that started as one runbook and gained
  deployment, backup and monitoring sections will miss those tasks if the description still
  only names the first one. Re-read the description whenever you add a section.
- **Keep secrets and specifics out.** In a published skill the description is the most-read
  text; say where private values live ("in the private CLAUDE.md") rather than the values.

## When it does not trigger, or triggers too often

1. Collect the real prompts that should have loaded it, and the ones that loaded it wrongly.
2. Check what the agent actually sees: is the description cut at the cap (move the missing
   trigger forward), or dropped from the listing altogether (a budget problem, fixed in
   settings)? `/doctor` and `claude --debug` show skill-loading problems.
3. Check for a sibling skill with an overlapping description; sharpen both, or merge them.
4. Re-test with the trigger evals in [testing.md](testing.md); do not tune to one phrasing.
