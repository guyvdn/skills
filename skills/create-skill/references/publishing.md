# Publishing, vendoring and scanning

## Links must survive being copied

A published skill does not stay where it was written. Installers (`npx skills add`) and
sync jobs that vendor skills into other repos copy **only the skill's folder**. Nothing else
from the source repo travels with it: not `docs/`, not `.github/`, not a sibling skill.

- **Inside the skill folder:** relative paths (`references/api-errors.md`,
  `scripts/extract.py`). They ship with the skill.
- **Anything else:** an absolute URL (`https://github.com/OWNER/REPO/blob/main/docs/FILE.md`).
  A repo-relative link resolves in the source repo and is dead everywhere the skill is
  installed.
- **"This repo" changes meaning once vendored** — in the consuming repo it reads as *that*
  repo. Name the source repo explicitly when you mean it.
- **A shared helper used by several skills** is copied into each, or published as its own
  installable tool; it cannot be a sibling folder.

## Public skills: no personal or customer detail

A skill in a public repo is read by strangers and indexed by search engines.

- No real user names, machine or host names, IPs, tenant or subscription ids, customer or
  project names, internal URLs or ticket numbers — in the body, the scripts, the examples or
  the commit message.
- Use placeholders (`<USER>`, `<SERVER_IP>` in prose; `OWNER/REPO` in commands) and state
  near the top where the real values live (e.g. a private `CLAUDE.md` or a local config
  file).
- When a learning came from a specific engagement, keep the lesson and drop the provenance:
  "a sync job copies only the skill folder", not which client's pipeline did it.

## Registering a published skill

If the repo has a README or catalogue that lists its skills, add the new one in the same
commit, with a description written for humans browsing it. Keep the install command and any
example prompts in step.

## Security scanning

Scan a skill before publishing it, and know which findings are real:
[scanning.md](scanning.md).
