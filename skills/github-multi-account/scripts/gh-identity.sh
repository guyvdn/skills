#!/usr/bin/env bash
# SessionStart + CwdChanged hook: pin the gh identity for client folders.
#
# gh uses one global active account, so in a client folder it would act as the personal
# account. This hook writes the client account's settings to $CLAUDE_ENV_FILE, which
# Claude Code applies to the shell commands it runs later in the session. Claude Code
# empties that file on every CwdChanged, so leaving the folder drops the variables.
#
# Writes only GH_TOKEN, read from the client's isolated gh config dir. A token has no
# slashes, so the PowerShell tool gets it as well as Bash. GH_CONFIG_DIR would not work:
# PowerShell skips any value containing / or \, and one line it cannot parse as a plain
# assignment makes it drop every variable in the file.
#
# A repo counts as the client's when its git common dir is under the prefix. That also
# catches worktrees outside the folder, such as T3 Code's ~/.t3/worktrees.
#
# The shell reset. After a `cd` outside the session's working directories, Claude Code fires
# CwdChanged for the new folder, then resets the shell to the project directory ("Shell cwd
# was reset to ...") with NO second CwdChanged. Matching new_cwd would leak the client token
# into every later command in a personal project, or leave a client project without it. So
# when new_cwd is outside $CLAUDE_PROJECT_DIR, the folder that counts is $CLAUDE_PROJECT_DIR.
# (An additional working directory is not a reset target but is treated as one: harmless
# unless it belongs to a different client than the project.) Re-checking on PreToolUse or
# PostToolUse instead costs a process start on every command, and PostToolUse can run before
# the CwdChanged write it should correct.
set -u

# prefix (lowercase, forward slashes)  ->  gh config dir
MAP=(
  "d:/client/|C:\\Users\\you\\.gh-client"
)

[ -n "${CLAUDE_ENV_FILE:-}" ] || exit 0
# jq on Windows ends its output with CRLF: strip the CR.
cwd=$(jq -r '.new_cwd // .cwd // empty' | tr -d '\r')
[ -n "$cwd" ] || exit 0

# Normalise "D:\X\y" or "/d/X/y" to "d:/x/y/".
norm() {
  local p
  p=$(printf '%s' "$1" | tr '\\' '/' | tr '[:upper:]' '[:lower:]')
  case "$p" in /[a-z]/*) p="${p:1:1}:${p:2}" ;; esac
  printf '%s/' "${p%/}"
}

if [ -n "${CLAUDE_PROJECT_DIR:-}" ]; then
  case "$(norm "$cwd")" in "$(norm "$CLAUDE_PROJECT_DIR")"*) ;; *) cwd=$CLAUDE_PROJECT_DIR ;; esac
fi

# Match on the repo's git common dir if any, else the folder itself.
p=$(norm "$(git -C "$cwd" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || printf '%s' "$cwd")")

for entry in "${MAP[@]}"; do
  prefix=${entry%%|*}
  dir=${entry#*|}
  case "$p" in
    "$prefix"*)
      token=$(GH_CONFIG_DIR="$dir" gh auth token 2>/dev/null) || exit 0
      [ -n "$token" ] || exit 0
      printf 'export GH_TOKEN=%s\n' "$token" >> "$CLAUDE_ENV_FILE"
      exit 0
      ;;
  esac
done
exit 0
