# Testing a skill

1. [Write the scenarios first](#1-write-the-scenarios-first)
2. [Validate the format](#2-validate-the-format)
3. [Load it, and read what the agent reads](#3-load-it-and-read-what-the-agent-reads) — in
   Claude Code, the Copilot CLI and VS Code
4. [Trigger evals](#4-trigger-evals-does-the-description-fire-on-the-right-prompts)
5. [Output evals](#5-output-evals-does-the-skill-make-the-result-better)
6. [Watch a fresh agent use it](#6-watch-a-fresh-agent-use-it)
7. [Review before merging](#7-review-before-merging)

## 1. Write the scenarios first

Before writing much of the skill, run three realistic tasks **without** it and note where
the agent goes wrong. That is the baseline, and the list of what the skill has to fix.
Anything the agent already did right does not need writing down.

## 2. Validate the format

```bash
claude plugin validate .claude/skills
```

Finds `SKILL.md` files whose frontmatter does not parse (usually an unescaped apostrophe in
a single-quoted description). Needs Claude Code v2.1.233 or later. For the spec's own rules
(name matches folder, allowed characters, description length), the Agent Skills reference
validator is the Python package `skills-ref`, a reference implementation rather than a
supported tool:

```bash
uvx --from skills-ref==0.1.1 skills-ref validate ./skills/my-skill
```

An npm package of the same name exists but is not the official one. Check who publishes a
tool before you pin it: a pin protects against a changed version, not a wrong package.

## 3. Load it, and read what the agent reads

The traps in [shell-and-scripts.md](shell-and-scripts.md) are invisible in the file on disk:
substitution happens between the file and what the agent sees.

1. Check the skill is listed, in every agent that will use it:
   - **Claude Code:** `/skills`. Edits to skill folders are picked up within the session;
     `/reload-skills` if a new skill does not appear.
   - **Copilot CLI:** `/skills list`, `/skills get NAME` (shows which location it came
     from), `/skills reload` after adding one.
   - **VS Code:** start a new chat and look for it in the `/` menu, or under
     **Chat: Open Customizations → Skills**. A skill missing there with no error usually has
     a `name` that does not match its folder.

   Use a fresh session anyway for the test, so the context holds nothing the skill failed to
   say.
2. Invoke it with a realistic request, including arguments if it takes them.
3. Read the **rendered** body as loaded, not the source file.
4. Run each documented command verbatim, each in a fresh shell. Testing in the shell you
   happened to be working in passes while the skill is broken, because that shell already has
   the variables, the directory and the login the skill forgot to set up.

## 4. Trigger evals: does the description fire on the right prompts?

Write about 20 queries: 10 that should load the skill and 10 that should not.

- The useful should-trigger queries are the ones where the connection is not obvious: a
  symptom, a pasted error, the user's own vocabulary.
- The useful should-not-trigger queries are near-misses that share keywords but need
  something else, often a neighbouring skill.

Run each 3+ times and compute a trigger rate. Tune on ~60 % of the queries and check on the
rest, so the description is not fitted to particular phrasings.

## 5. Output evals: does the skill make the result better?

Store cases next to the skill:

```json
{
  "skill_name": "my-skill",
  "evals": [
    {
      "id": 1,
      "prompt": "realistic user message",
      "expected_output": "what success looks like",
      "files": ["evals/files/input.csv"],
      "assertions": ["The output includes X", "Both Y and Z are present"]
    }
  ]
}
```

Run each case **with and without** the skill; the difference is the skill's value. Grade
each assertion PASS/FAIL with the evidence. Feed failed assertions, human feedback and the
transcripts back in to propose changes, then re-run. A section whose removal changes no
result is a candidate for deletion.

## 6. Watch a fresh agent use it

Iterate with two sessions: one edits the skill, a **fresh** one does real tasks with it.
Watch the fresh one:

- Does it read the files in the order you expected, or follow a link you did not intend?
- Does it miss a reference it needed? Then the link or its "read when" is not clear enough.
- Does it re-read the same reference every time? Then that content belongs in `SKILL.md`.
- Is a bundled file never opened? Then it is dead weight or badly signposted.

Bring what you see back to the editing session, then run the scenarios again.

Test with every model that will use the skill. A smaller model may need more guidance; a
larger one may be slowed by explanation it does not need.

## 7. Review before merging

Have a reader who did not write the skill go through it — a colleague or a fresh agent
given only the skill folder. Ask them to do a task with it and report what they had to guess.
