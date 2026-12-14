# Agent Kitchen

Watch a session as a pixel-art restaurant. The chef follows the main turn, cooks work at the stoves and finished jobs move to tables. Failed jobs burn their dishes and stopped jobs leave an empty plate.

| Host | Where to watch | Activity source |
| --- | --- | --- |
| Claude Code | Native pane, terminal list and optional shared viewer | Claude Code mod API |
| Codex | Local browser tab | Codex command hooks |
| Cursor | Same browser tab with a session picker | Cursor Agent command hooks |

All three hosts use one renderer. **All agents** combines their cooks. Filter with the Claude (orange), Codex (green) and Cursor (blue) buttons, or pin a single session from the menu. Labels identify the source even without color.

## Claude Code

Run `/plugin install agent-kitchen --marketplace 2sd2k/agent-kitchen` in Claude Code. In the desktop app, add `2sd2k/agent-kitchen` under **Plugins → Add marketplace** and install the plugin.

Start a session or use `/kitchen` to reopen the pane. The desktop pane shows the animation. Terminal sessions show a text list. The pane updates elapsed times as agents work.

## Share Claude with the local viewer

1. Start the viewer with `node bridge/kitchen.mts serve` in the checkout and open [Agent Kitchen](http://127.0.0.1:47831).
2. Load Agent Kitchen 0.3.0 or later in Claude Code on the same machine. For a single CLI session you can use `claude --plugin-dir /absolute/path/to/agent-kitchen`.
3. Run `/kitchen all` in Claude Code. Your local Claude pane now includes other connected sessions. The browser shows the Claude session alongside Codex and Cursor. Connect each Claude session separately.

| Claude command | Result |
| --- | --- |
| `/kitchen` | Open the pane without changing the connection |
| `/kitchen all` | Share this Claude session and display all connected rooms |
| `/kitchen claude`, `/kitchen codex`, `/kitchen cursor` | Share this Claude session and show the selected platform in its pane |
| `/kitchen local` | Stop sharing this session, remove it from the viewer and return to its local cooks |

Claude sync starts off. While connected, the plugin sends display snapshots about every 1.5 seconds via the host HTTP API. It uses a random room label and synthetic cook identifiers. It sends roles, model and tool names, times and statuses. Local task descriptions, prompts, arguments, responses, transcripts, real session IDs and API keys stay out of those snapshots. Each pane receives display data from the other selected rooms. Any process on the machine with access to the local port can view this data.

If the viewer is offline, the Claude pane falls back to its own cooks and retries every five seconds. A room disappears after 20 seconds without an update. A remote Claude host or network policy that cannot reach the loopback service will leave the pane in local mode. The viewer never starts an agent or sends actions back to the hosts.

## Codex and Cursor

Use a local macOS or Linux checkout with Node.js 24.14 or newer. No npm install or build is needed.

1. Start the viewer in a terminal and leave it running.

   ```sh
   git clone https://github.com/2sd2k/agent-kitchen.git
   cd agent-kitchen
   node bridge/kitchen.mts serve
   ```

2. Open [Agent Kitchen](http://127.0.0.1:47831) in a browser. It starts empty.
3. In another terminal, go to the project you want to watch. Run the matching command below. Replace the path with the absolute path to your checkout.

   ```sh
   node /path/to/agent-kitchen/bridge/kitchen.mts init codex
   node /path/to/agent-kitchen/bridge/kitchen.mts init cursor
   ```

   Each command creates one project file, `.codex/hooks.json` or `.cursor/hooks.json`. Existing files are left alone. If a file already exists, run `config` in place of `init` and append the printed entries to the respective event arrays under `hooks`. Keep the other handlers. The generated commands include machine-specific absolute paths. Keep them out of source control.

4. Open the trusted project in the host. In Codex CLI use `/hooks` to review the new definitions and trust them if appropriate. Reload Cursor after changing hooks. Start a new turn that delegates work. Choose All agents, filter by platform or pick a session to follow.

For hook formats and approval settings see [Codex hooks](https://developers.openai.com/codex/hooks/) and [Cursor hooks](https://cursor.com/docs/agent/hooks).

## What the viewer sees

- The viewer binds to IPv4 loopback on port 47831. Other local processes can reach it. Use it on a trusted local machine. Closing the viewer process clears its in-memory history. Stop the process with Ctrl+C. Remove only the Agent Kitchen entries from your host config to disconnect permanently.
- Command hooks send role and model labels, tool names, event status and hashed identifiers. They discard prompt text, tool inputs and outputs, transcript paths and file contents. Cursor task text is hashed locally to match a completion when its agent ID is missing. Identical concurrent tasks without completion IDs are matched in start order.
- Codex starts a cook on SubagentStart and serves a dish on SubagentStop. A stop without a failure status indicates the run ended and does not certify success. Cursor reports completion, error or abort. Tool calls without a worker identifier appear on the chef. The watcher does not read transcripts or backfill events.
- The viewer keeps up to 24 rooms, with up to 128 active cooks and 40 recent orders in each Codex or Cursor room. Each Claude snapshot includes up to 168 recent entries. Codex and Cursor hooks skip oversized inputs and events missed while the viewer is offline. Remote cloud workers cannot reach the local viewer.

## Develop

Use Claude Code’s local mod types and a TypeScript compiler for the plugin checks. The Node bridge has its own type check when Node declarations are available. Tests run on synthetic events.

```sh
tsc -p . --noUnusedLocals
claude plugin test .
claude plugin validate .
tsc -p bridge
node --test bridge/kitchen.test.mts
```

The Claude adapter lives in `hooks/register.tsx`. The optional snapshot transport lives in `hooks/sync.ts`. Pure team, layout and drawing code lives alongside it. The separate `bridge/` directory contains the command-hook event translation, room state, server and viewer. Keep Node and browser APIs out of the Claude hooks module.

MIT. See [LICENSE](LICENSE).
