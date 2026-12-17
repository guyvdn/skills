---
name: github-multi-account
description: 'Sets up and repairs one Windows machine working as several GitHub accounts (personal, employer, client), so each folder of repos commits, pushes and runs gh as its own account. Use when commits, pushes, PRs or gh calls in a client folder come out as the wrong account, a client-org repo returns "Not Found" or "Permission denied to", or when wiring a per-folder identity into terminals, T3 Code providers or Claude Code sessions. Covers includeIf, an isolated gh config dir per account, a SessionStart/CwdChanged hook writing GH_TOKEN, and the traps: gh auth switch is global, a second-dir login clobbers the keyring slot, gh auth token -u loses to a token variable.'
metadata:
  version: "1.0.0"
---

# One machine, several GitHub accounts

Two separate tools pick the account, and they do it differently:

- **git** (commit author, push credentials) can be scoped per folder in global git config.
- **`gh`** (PRs, issues, API) has **one active account for the whole machine**. A folder setting
  only reaches it through an environment variable, and every kind of shell gets its environment
  differently. So `gh` is the half that goes wrong.

A wrong `gh` account rarely shows up as an auth error. A repo in the client's org returns a plain
`Not Found`, which reads like a missing repo.

Placeholders below: `CLIENT_FOLDER` is the folder holding the client's repos, `CLIENT` a short
name for it, `CLIENT_ACCOUNT` and `PERSONAL_ACCOUNT` the two GitHub logins, `ID` the client
account's numeric GitHub id, `USER_NAME` your Windows user name. Paths under `scripts/` are
relative to this skill's folder: run them by full path, or from that folder.

## Check first: which half is wrong

Run inside a repo of the folder:

```bash
git config user.email; git config credential.https://github.com.username
printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep username
gh api user --jq .login
```

The first two lines are git and the last is `gh`. If git is right and `gh` is wrong, skip step 1.

## 1. git: includeIf per folder

In `~/.gitconfig`, with the credential helper set to `gh auth git-credential`:

```ini
[includeIf "gitdir/i:D:/CLIENT_FOLDER/"]
	path = ~/.gitconfig-CLIENT
```

`~/.gitconfig-CLIENT`:

```ini
[user]
	email = ID+CLIENT_ACCOUNT@users.noreply.github.com
[credential "https://github.com"]
	username = CLIENT_ACCOUNT
```

`gh auth git-credential` hands out the token for that username, so the account must also be logged
in to the **default** `gh` config as a non-active account. Run `gh auth login`, then
`gh auth switch -u PERSONAL_ACCOUNT` to switch back. Linked worktrees match too, because their gitdir lives under the
main repo's `.git`. **Never set `user.email` repo-locally** in a repo other people clone.

## 2. gh: an isolated config dir per account

Create `~/.gh-CLIENT` holding only the client account, stored in its own `hosts.yml`:

```bash
# Seed from the keyring token git already uses: no browser login needed
T=$(printf 'protocol=https\nhost=github.com\nusername=CLIENT_ACCOUNT\n\n' | git credential fill | sed -n 's/^password=//p')
printf '%s' "$T" | GH_CONFIG_DIR='C:\Users\USER_NAME\.gh-CLIENT' gh auth login \
  --hostname github.com --git-protocol https --insecure-storage --with-token
gh auth switch -u PERSONAL_ACCOUNT    # REQUIRED: the login above clobbered the shared slot
gh api user --jq .login               # must print PERSONAL_ACCOUNT again
```

Run the block as one shell call: `T` does not survive into a separate one.

Without a keyring token, run an interactive `gh auth login --insecure-storage` with
`GH_CONFIG_DIR` set instead (add `--scopes project` if the account uses Projects v2), then do the
same `switch` and check.

## 3. Get the dir into every kind of shell

Each one needs its own mechanism, and none covers the others:

| Where `gh` runs | Mechanism |
|---|---|
| Your interactive pwsh | `CLIENT_FOLDER\.envrc.ps1` with `$env:GH_CONFIG_DIR = "$env:USERPROFILE\.gh-CLIENT"`, loaded by a direnv-style walker in the pwsh profile that sources the nearest `.envrc.ps1` on every location change and unloads it on leaving. The walker is your own profile code, out of scope for this skill |
| A T3 Code provider dedicated to the client (e.g. Copilot, see `t3-code-copilot`) | Add `GH_CONFIG_DIR` to the provider instance's `environment` list in `~/.t3/userdata/settings.json`. Agent shells do **not** load your pwsh profile |
| Claude Code sessions (any host) | [`scripts/gh-identity.sh`](scripts/gh-identity.sh), wired as a SessionStart **and** CwdChanged hook ([references/claude-code-hook.md](references/claude-code-hook.md)) |

**Do not** put `GH_TOKEN` in a Copilot provider's environment. It overrides Copilot's own login.
Use `GH_CONFIG_DIR` there.

## About to… → read

| About to… | Read |
|---|---|
| Wire the Claude Code hook, debug a client token leaking into a personal project, or test the hook | [references/claude-code-hook.md](references/claude-code-hook.md) |

## Verify

```bash
gh api user --jq .login                                   # outside: PERSONAL_ACCOUNT
GH_CONFIG_DIR='C:\Users\USER_NAME\.gh-CLIENT' gh api user --jq .login   # CLIENT_ACCOUNT
```

To test the hook itself, see [references/claude-code-hook.md](references/claude-code-hook.md#verify-the-hook).

## Traps

- **`gh auth switch` is machine-wide.** It flips every running session and tool. Never use it to
  "be" the client account for a task.
- **A login into a separate `GH_CONFIG_DIR` still overwrites the default keyring slot** (seen on
  gh 2.74.1, `--with-token --insecure-storage`). Afterwards the default dir's `gh auth status` says
  `PERSONAL_ACCOUNT` while it actually sends the client's token. Always `switch` back and check with
  `gh api user`, not with `gh auth status`.
- **So does a `gh auth switch` with `GH_CONFIG_DIR` set**, even to the dir's only account (2026-12-08:
  a Copilot session in the client folder ran `gh auth switch -u CLIENT_ACCOUNT` because its instructions
  said so, and git fetch for a personal-account repo in T3 Code started returning "Repository not
  found"). Tell every agent working in the client folder (Copilot instructions, `CLAUDE.md`) that
  plain `gh` is already the client account, and that it must never run `gh auth switch`, `login`,
  `logout` or `refresh`.
- **`--insecure-storage` is what isolates the dir.** Without it the token goes to the shared keyring
  and the dir is isolated in name only. For the same reason, **never run `gh auth refresh`** against
  the dir: it moves the token back to the keyring. Re-run the full `login` to change scopes.
- **`gh auth token -u ACCOUNT` only honours `-u` with no token variable set.** With
  `GH_TOKEN`/`GITHUB_TOKEN` unset it returns that account's token (gh 2.74.1); with one set, the
  variable takes precedence over any stored login (`gh help environment`). In a shell an identity hook may have touched, read the token from
  the isolated dir (`GH_CONFIG_DIR=... gh auth token`) or from `git credential fill` with a
  `username=` line.
- **Never print a token while testing this, not even through an error message.** Compare hashes
  or `gh api user --jq .login` instead. In PowerShell, don't name a helper `h`: `h` is an alias of
  `Get-History`, aliases beat functions, and `H (gh auth token)` printed the raw token in the
  resulting error (2026-12-11; the token had to be revoked).
- **Env-file values with slashes never reach PowerShell.** See
  [references/claude-code-hook.md](references/claude-code-hook.md).
- `gh auth git-credential` honours `GH_TOKEN` too. That is harmless inside the folder, because it is
  the same account the includeIf picks.
