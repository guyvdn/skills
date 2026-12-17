# MCP servers for a T3 Copilot instance

Part of the [t3-code-copilot](../SKILL.md) skill.

- Copilot loads MCP servers itself; T3 is not involved. User servers live in
  **`COPILOT_HOME/mcp-config.json`**, so they are per home: a server added with a plain
  `copilot mcp add` lands in `~/.copilot` and the T3 instance never sees it. Add it with the same
  home: `$env:COPILOT_HOME = "$HOME\.copilot-work"; copilot mcp add --transport http NAME URL; Remove-Item Env:COPILOT_HOME`.
  Workspace servers (`.mcp.json` or `.github/mcp.json` in the repo) load in any home, once
  that home trusts the folder. `.vscode/mcp.json` is not read.
- Sign in to an OAuth server once from an interactive `copilot` run with that home
  (`/mcp auth NAME`), not from a T3 thread. Don't count on a sign-in made under another home.
- **The org's Copilot policy can block every third-party server** for that seat: *"Third-party MCP
  servers are disabled by your organization's Copilot policy"* or *"blocked by policy: 'NAME'
  (Could not verify server against any configured registry)"*. Nothing local fixes that. Either an
  org admin allows MCP or adds the server to its registry, or a skill calls the service's REST API
  instead (seen 2026-11-10).
