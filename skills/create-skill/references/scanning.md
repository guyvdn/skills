# Security scanning

- [Scanning a skill yourself](#scanning-a-skill-yourself)
- [Real: fix these](#real-fix-these)
- [Noise: the matcher is substring-based](#noise-the-matcher-is-substring-based)
- [Running a skill scan in CI](#running-a-skill-scan-in-ci)

## Scanning a skill yourself

Skill repos are increasingly scanned before review, for example with
[SkillSpector](https://github.com/NVIDIA/SkillSpector). Run the scan yourself before opening a
PR so findings are not discovered in review:

```bash
uv tool install --python 3.13 skillspector==2.14.0
skillspector scan ./skills/my-skill --no-llm
```

It is on PyPI and releases often, so pin the version and bump it deliberately; its README
recommends Python 3.12 or 3.13. As checked against v2.5.1 (re-check on a newer version):
`--format json` gives a machine-readable report and takes one value per run, and the exit
codes are `0` for score ≤ 50, `1` for score > 50, `2` for a scanner error. The exit code is
too coarse to act on (a real MEDIUM at 35 exits 0), so read the score.

Aim for a score of 0, but know whether a finding is real before acting on it: in practice
most findings from the non-LLM matcher are false positives — in one sweep of a few dozen
skills, three out of four — and "usually noise" is exactly how a real one gets waved
through. The score is also cumulative, so a large bundle (many files, binary assets) scores
higher on false positives alone.

Without `--no-llm`, the LLM stage filters much of that noise, but it sends the skill's
contents to the configured model provider: a deliberate choice for a private skill, not a
default.

## Real: fix these

- **Unpinned fetch-and-run** commands ([shell-and-scripts.md](shell-and-scripts.md)).
- **Outbound calls without a reason.** A `curl` to anything but an expected endpoint needs a
  justification a reviewer can check.
- **Agent-initiated edits to skills.** "Update the skill when you learn something" is a fine
  practice, but it *is* an agent editing agent instructions. Say that the edits go through
  git and review.
- **Executables without `allowed-tools`.** Declare what the bundled scripts need. The rule
  is applied inconsistently, so its absence on a skill that ships executables is not a pass.

## Noise: the matcher is substring-based

| You write | It may report |
|---|---|
| A word ending in `ls` next to a mention of the skills folder | Skill enumeration |
| "access token" in an auth skill | Credential access |
| "auto-deploy", "auto-merge", `delete-branch: true` | Excessive agency |
| Tone guidance such as "don't lecture", "skip the preamble" | Anti-refusal |
| Any binary asset (`.pptx`, `.docx`, `.png`) | Phantom findings at absurd line numbers |

Two consequences:

- **Documenting a hazard raises the score.** A warning about path traversal reads to the
  matcher like the hazard itself.
- **Do not reword accurate documentation to appease the matcher.** A medium score on a
  precise skill beats vague docs that score 0. Explain the false positive in the PR
  description instead.

The dividing line: **fix a finding when the scanner has a point about the artefact; keep the
wording when it only has a point about the prose.** Showing an unpinned command in a code
span to warn against it is the first kind: the example itself is copy-pasteable. Describe it
in words instead.

## Running a skill scan in CI

What held up when a scan was added to a PR-review pipeline:

- **Advisory, not a gate.** Feed the report to the reviewer (a person, or an agent review
  with the repo in context) as evidence, and let the reviewer confirm or dismiss each
  finding. With most findings false, a blocking gate teaches people to click past it and
  pressures authors into vaguer docs. If a gate is wanted, make it a required
  acknowledgement, not a hard failure.
- **Find skills by walking up from each changed file to the nearest folder with a
  `SKILL.md`.** That works for any layout and also catches a PR that changes only a skill's
  `scripts/`. Deleted skills drop out because no surviving ancestor has a `SKILL.md`.
- **Diff-scoped scans never see skills that were already merged.** Run a one-off baseline
  sweep of every skill with the same command CI uses, and record the triage.
- **No suppression the PR controls.** A baseline or ignore file read from the PR head lets a
  PR silence its own findings. Before adding any scanner, list every suppression mechanism in
  its docs (config files, ignore files, baselines, inline "allow" comments) and close each
  one.
- **Treat the scanner's output as PR-controlled text.** It quotes the scanned files, so do not
  echo it raw into logs or workflow commands; read the JSON report.
- **Only colour confirmed findings.** If dismissed findings keep the scanner's red and amber,
  a fully cleared scan looks like a wall of alarms, and readers learn to ignore the colour.
- **Pair it with a secret scan of the added lines**, such as gitleaks with inline-allow
  comments disabled, which masks the matched value before it reaches any log or prompt.
