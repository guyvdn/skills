# The Claude Code hook

Claude Code hook, in `~/.claude/settings.json`, under both `SessionStart` and `CwdChanged`:

```json
{ "hooks": [ { "type": "command", "command": "bash \"SKILL_DIR/scripts/gh-identity.sh\"", "timeout": 10 } ] }
```

`SKILL_DIR` is this skill's folder, written with forward slashes. The script needs `jq` (Git for
Windows does not ship it) and `gh` on the hook's `PATH`.

Edit the `MAP` array at the top of the script. It finds the repo's git common dir, so a worktree
outside the folder still matches, and writes `export GH_TOKEN=...` to `CLAUDE_ENV_FILE`. Claude
Code empties that file on every CwdChanged, so leaving the folder drops the token.

**Except after a reset.** A `cd` outside the session's working directories fires CwdChanged for
the new folder, and then Claude Code resets the shell to the project directory ("Shell cwd was
reset to ...") *without* a second CwdChanged. A hook that matches `new_cwd` therefore leaks the
client token into every later command in a personal project (a `git push` there fails with
`Permission ... denied to CLIENT_ACCOUNT`), or leaves a client project without its token. The script
predicts the reset: when `new_cwd` is outside `$CLAUDE_PROJECT_DIR`, it matches the project
directory instead. Seen with Claude Code 2.1.339; re-check the reasons below on a newer
version before relying on them. Don't fix it with a PreToolUse or PostToolUse
hook: a hook process costs 300–400 ms per command on Windows, the handler `if` filter did not
filter in that version, and PostToolUse ran before the CwdChanged write it should undo.

Why `GH_TOKEN` and not `GH_CONFIG_DIR` here: the PowerShell tool skips any env-file value
containing `/` or `\`. It also ignores the whole file if one line isn't a plain assignment. A
token has neither problem, so it reaches Bash and PowerShell alike.

## Verify the hook

For the hook, pipe a payload into the script, from this skill's folder:
`jq -nc --arg c 'D:\CLIENT_FOLDER\REPO' '{cwd:$c}' | CLAUDE_ENV_FILE=out.txt bash scripts/gh-identity.sh`.
`out.txt` should hold one `export GH_TOKEN=` line. Repeat with a path outside the folder: the file
should stay empty. For the end-to-end check, run a headless session in a client repo and have it run
`gh api user` from both the Bash and the PowerShell tool. For the reset, have a headless session in a
personal repo run `cd CLIENT_REPO_PATH && pwd` and then, as a separate command,
`echo ${GH_TOKEN:+SET}`: it must print nothing. The mirror case, a session in a client repo that
`cd`s to a personal repo, must still print `SET`.
