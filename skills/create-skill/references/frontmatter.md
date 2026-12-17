# Frontmatter

```markdown
---
name: my-skill
description: 'Does X for Y. Use when [the user intents, symptoms and phrasings that should load it].'
---
```

The `---` line must be the first line of the file.

Wrap `description` in **single quotes**: descriptions are full of colons, commas and `#`,
which break or silently truncate unquoted YAML. Inside single quotes an apostrophe is
written twice (`doesn''t`); a lone one ends the string and the skill fails to load or loads
with a clipped description.

## Fields from the Agent Skills format

Every agent that reads skills understands these.

| Field | Required | Rules |
|---|---|---|
| `name` | Yes | 1–64 chars; lowercase letters, digits, hyphens; no leading, trailing or consecutive hyphens; equals the folder name |
| `description` | Yes | 1–1,024 chars; what it does **and** when to use it |
| `license` | No | Licence name, or path to a bundled licence file |
| `compatibility` | No | Up to 500 chars: OS, tools, versions the skill assumes |
| `allowed-tools` | No | Tools pre-approved while the skill is active (experimental in the spec) |
| `metadata` | No | Map of string keys to **string** values: `version: "1.0"`, not `version: 1.0` |

**Anthropic platforms add two rules** (Anthropic's authoring guidance; claude.ai uploads and
the Skills API): no XML tags in `name` or `description`, and no `anthropic` or `claude` in
`name`. Claude Code does not enforce the reserved words, so a Claude Code-only skill may use
them; a skill meant for claude.ai or the API may not.

**Naming.** Pick a name that says what the skill does, and use one pattern across a
collection: gerund (`processing-pdfs`), noun phrase (`pdf-processing`) or verb
(`process-pdfs`). Avoid vague names (`helper`, `utils`) and generic ones (`documents`). If
you prefix skills (`team-…`), prefix all of them.

**Angle brackets.** Claude Code shows `<` and `>` in a description as `&lt;` / `&gt;`. Write a
placeholder as `[branch]`, or move it to `argument-hint`.

## Claude Code additions

Claude Code honours all of these; Copilot honours some (see the next section). Check the
current list at <https://code.claude.com/docs/en/skills> before relying on one — it grows.

**Portability:** claude.ai skill uploads, the Skills API and the `package_skill.py` packager
accept **only** the six spec fields above and reject any other key. A skill meant for those
too keeps to the six. Claude Code-only body features, such as load-time command injection,
also do nothing there.

| Field | Use it when |
|---|---|
| `when_to_use` | Extra trigger phrases or example requests. Appended to `description` in the listing and counted in the same 1,536-character cap. |
| `paths` | The skill only matters for certain files: glob patterns (`src/api/**/*.ts`) that activate it when the agent works with matching files. A sharper trigger than any wording. |
| `shell` | The skill's load-time commands need a specific shell. `shell: powershell` runs them through the PowerShell tool; `shell: bash` fails the whole load on Windows without Git Bash. |
| `disable-model-invocation: true` | The skill has side effects or must run at a chosen moment (deploy, release, send). Only the user can start it with `/name`, and its description leaves the per-turn listing, which also saves context. |
| `user-invocable: false` | Background knowledge the agent should load by itself but that makes no sense as a `/command`. |
| `allowed-tools` | The skill runs bundled scripts or fixed commands; pre-approving them (e.g. `Bash(gh *)`) avoids a prompt per call. Declare it whenever you ship executables: a skill bundling scripts with no declared tools is flagged by scanners, fairly. |
| `argument-hint` / `arguments` | The skill takes arguments as a slash command. `arguments: [issue, branch]` makes the named placeholder for each name expand to that position — see the substitution trap in [shell-and-scripts.md](shell-and-scripts.md). |
| `context: fork` (+ `agent`) | The skill does a self-contained job whose working output should not land in the main conversation. |

## Claude Code and Copilot

From GitHub's and VS Code's skill docs (December 2026):

| Feature | Claude Code | GitHub Copilot |
|---|---|---|
| `name`, `description` (64 / 1,024 chars) | Yes | Yes; VS Code skips an invalid name without an error |
| `license`, `allowed-tools` | Yes | Yes. Tool names differ (`Bash(gh *)` in Claude Code, `shell` in Copilot), and in the Copilot CLI leaving a tool out does not guarantee a prompt |
| `argument-hint`, `user-invocable`, `disable-model-invocation`, `context: fork` | Yes | VS Code: yes (`context: fork` experimental, behind a setting). CLI and cloud agent: not documented |
| `when_to_use`, `paths`, `shell`, `arguments`, `agent` | Yes | Not documented; treat as ignored |
| Argument placeholders, load-time `!` commands | Substituted / run | Not documented: Copilot passes the text after `/name` as context, so a placeholder stays literal and an injection line is just text |
| `${CLAUDE_SKILL_DIR}` | Resolves | Literal text; use paths relative to `SKILL.md` |
| Unreferenced files in the folder | Loaded when the body points to them | GitHub says all files are made available; VS Code says a file is loaded only when the instructions reference it. Link every file from `SKILL.md` |

So for a skill both should use: keep the logic in the body and in scripts, take input from
the conversation rather than from placeholders, use Claude Code-only fields only where
Copilot ignoring them is harmless, and test in both ([testing.md](testing.md)).

GitHub also warns that skills installed from elsewhere (`gh skill install`) are not verified
and may contain prompt injection: read one before installing it.

## Who can invoke it

| Frontmatter | User can `/invoke` | Agent can invoke | Description in every turn's listing |
|---|---|---|---|
| default | yes | yes | yes |
| `disable-model-invocation: true` | yes | no | no |
| `user-invocable: false` | no | yes | yes |

A skill that should only run on an explicit request, but must still be found by the agent,
keeps the default and says so in the description instead ("Use this skill only when the user
explicitly asks to …"). See [description.md](description.md).
