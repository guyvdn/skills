---
name: create-skill
description: 'Creates, reviews and restructures Agent Skills (a SKILL.md folder for Claude Code, GitHub Copilot or any agent that reads the Agent Skills format). Use when asked to create, write, add, scaffold, review, split, shorten or publish a skill, when a SKILL.md has grown too long, when a skill does not trigger (or triggers when it should not), or when shell commands in a skill behave differently from the same commands typed by hand. Covers directory layout, frontmatter, writing the description, the index-plus-references structure, shell traps specific to skills, vendoring and public-repo hygiene, security scanning, and testing by loading. Not for running automated eval benchmarks or description-optimisation loops (use skill-creator for those).'
---

# Create a skill

A skill is a folder with a `SKILL.md` that an agent loads when its **description** matches the
task. Its only job is to give the agent what it would otherwise lack: conventions, exact
commands, and the traps it would walk into. Anything the agent already does correctly is
noise that costs context on every use.

## Where skills live

| Location | Read by |
|---|---|
| `.claude/skills/NAME/` in a repo | Claude Code; GitHub Copilot (CLI, cloud agent, VS Code). The default for a project shared by both. |
| `.github/skills/NAME/` in a repo | GitHub Copilot on every surface, including Copilot code review; **not** Claude Code. |
| `.agents/skills/NAME/` in a repo | GitHub Copilot and other agents using `.agents/`; **not** Claude Code. |
| `~/.claude/skills/NAME/` | Claude Code, personal. Copilot does not document it. |
| `~/.copilot/skills/NAME/`, `~/.agents/skills/NAME/` | GitHub Copilot, personal; not the cloud agent unless shipped in a dotfiles repo. |
| `skills/NAME/` in a skills repo | Published; installed per folder, e.g. `npx skills@1.11.0 add OWNER/REPO`. |

A personal skill with the same name as a project or published one collides with it: remove
or rename the old copy when installing a new version.

The folder name **must equal** the `name` field: VS Code silently skips a skill whose name
does not match or contains dots, colons or slashes. Only the skill's own folder travels when
it is installed or vendored, so everything it needs lives inside it.

A skill for both Claude Code and Copilot keeps to the shared format: the frontmatter both
read, plain relative links, and no Claude Code-only load-time features. What differs is in
[references/frontmatter.md](references/frontmatter.md#claude-code-and-copilot).

```
<name>/
├── SKILL.md       # required: frontmatter + index
├── references/    # topic files, read on demand
├── scripts/       # tested executables the agent runs instead of re-deriving logic
├── assets/        # static files: images, data, starter templates
└── evals/         # optional: trigger and output test cases
```

## The rules that matter most

1. **Start from real expertise.** Write the skill after doing the task with an agent, from
   the corrections you had to give it, or from runbooks, incident notes, review comments and
   git history. A skill generated from general knowledge repeats what the model knows; the
   agent is already capable, so add only the context it lacks.
2. **The description is the trigger.** It is all the agent sees before deciding to load the
   skill, and every skill's description competes for the same listing in every session. →
   [references/description.md](references/description.md)
3. **`SKILL.md` is an index, under ~150 lines.** It holds what every use needs plus an
   *"about to… → read X"* table. Topic detail goes in `references/`, one level deep, each
   file named for when to open it. Prefer reference files over sub-skills: a sub-skill adds
   another description to every session's listing. →
   [references/structure.md](references/structure.md)
4. **Shell snippets in a skill are not plain shell.** Argument placeholders are substituted
   when the skill loads, each Bash call is a fresh shell, and a `!` before a backtick span
   runs at load time. Each fails silently with a plausible wrong answer. →
   [references/shell-and-scripts.md](references/shell-and-scripts.md)
5. **Test by loading, not by reading.** Invoke the skill with a realistic request, read the
   *rendered* body, and run its commands verbatim in a fresh shell. →
   [references/testing.md](references/testing.md)

## Workflow

1. Name the gap: what does the agent get wrong or have to be told every time?
2. Check for an existing skill that covers it; extend that instead of adding a near-duplicate
   whose description fights the first one for the trigger. Write three test scenarios and
   run them without the skill first, so you know what it has to fix.
3. Create `<location>/<name>/SKILL.md` with frontmatter
   ([references/frontmatter.md](references/frontmatter.md)) and a description that names the
   user's intents and symptoms.
4. Write the body: only what the agent lacks, prescriptive where order or flags matter,
   gotchas stated as facts with the reason.
5. Move topic detail into `references/` and link each file from an index table.
6. Bundle a script when the agent keeps reinventing the same logic, or when a step must be
   exact.
7. Run the checklist below, then test by loading.
8. If published: add it to the repo's README / catalogue and follow
   [references/publishing.md](references/publishing.md).

## About to… → read

| About to… | Read |
|---|---|
| Fill in frontmatter, restrict who can invoke the skill, pre-approve tools | [references/frontmatter.md](references/frontmatter.md) |
| Write or fix the description; the skill does not trigger, or triggers too often | [references/description.md](references/description.md) |
| Lay out the body, write gotchas, split a long `SKILL.md`, choose instruction patterns | [references/structure.md](references/structure.md) |
| Put a shell command in a skill, or bundle a script | [references/shell-and-scripts.md](references/shell-and-scripts.md) |
| Link to anything outside the skill, publish it, keep a public skill free of private detail | [references/publishing.md](references/publishing.md) |
| Scan a skill for security issues, triage findings, or add a skill scan to CI | [references/scanning.md](references/scanning.md) |
| Validate, test triggering, or measure whether the skill helps | [references/testing.md](references/testing.md) |

## Checklist

- [ ] Folder name = `name`: lowercase, digits and single hyphens, ≤ 64 chars, no leading or
      trailing hyphen; for claude.ai or the Skills API also no `anthropic` or `claude` in it
- [ ] `description` is in the third person, says **what** and **when**, puts the main use
      case first, and stays within 1,024 chars
- [ ] `description` is single-quoted YAML, with any apostrophe inside doubled (`''`), and has
      no XML tags or `<…>` placeholders
- [ ] `SKILL.md` under ~150 lines; every reference file linked from it with *when* to read it
- [ ] Reference files one level deep; a table of contents at the top of any over 100 lines
- [ ] Forward slashes in paths to the skill's own files; one term per concept throughout
- [ ] No dated instructions ("before March, use…"); the current way first, old ways in a
      clearly marked legacy section
- [ ] MCP tools named in full, in the form the target agent uses (Claude Code:
      `mcp__server__tool`)
- [ ] No link points outside the skill folder by relative path
- [ ] Every `npx` / `uvx` / `pip install` / `uv tool install` in a documented command carries
      an exact version pin, from a publisher you checked
- [ ] No shell snippet uses a positional argument placeholder (dollar-0, dollar-1,
      dollar-ARGUMENTS) or a `!` directly before a backtick span, unless that substitution is
      the point
- [ ] No shell snippet relies on a variable or function set in an earlier code block
- [ ] Placeholders in copy-paste commands are not `<…>` (input redirection in a shell)
- [ ] Published skills: no personal names, hosts, tenants, customers or internal URLs
- [ ] Scripts run non-interactively and have `--help`
- [ ] Loaded the skill, read the rendered body, and ran its commands in a fresh shell

## Minimal example

```markdown
---
name: greet-user
description: 'Greets a user by name. Use when asked to greet, welcome or say hello to someone.'
---

Respond with: "Hello, NAME! Welcome aboard." Replace NAME with the name the user gave.
```
