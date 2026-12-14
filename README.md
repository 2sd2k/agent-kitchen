# Agent Kitchen

Watch a session as a pixel-art restaurant. The chef follows the main turn, cooks work at the stoves and finished jobs move to tables. Failed jobs burn their dishes and stopped jobs leave an empty plate.

| Host | Where to watch | Activity source |
| --- | --- | --- |
| Claude Code | Native kitchen pane or terminal list | Claude Code mod API |
| Codex | Local browser tab | Codex command hooks |
| Cursor | Same browser tab with a session picker | Cursor Agent command hooks |

All three use one SVG renderer. The Claude pane keeps its state inside Claude. Codex and Cursor share a local viewer with a separate room for each host and conversation.

## Claude Code

Run `/plugin install agent-kitchen --marketplace 2sd2k/agent-kitchen` in Claude Code. In the desktop app, add `2sd2k/agent-kitchen` under **Plugins → Add marketplace** and install the plugin.

Start a session or use `/kitchen` to reopen the pane. The desktop pane shows the animation. Terminal sessions show a text list. The pane updates elapsed times as agents work.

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

4. Open the trusted project in the host. In Codex CLI use `/hooks` to review the new definitions and trust them if appropriate. Reload Cursor after changing hooks. Start a new turn that delegates work. Choose a room in the picker to pin it or follow the most recently active session.

For hook formats and approval settings see [Codex hooks](https://developers.openai.com/codex/hooks/) and [Cursor hooks](https://cursor.com/docs/agent/hooks).

## What the viewer sees

- The viewer binds to IPv4 loopback on port 47831. Other local processes can reach it. Use it on a trusted local machine. Closing the viewer process clears its in-memory history. Stop the process with Ctrl+C. Remove only the Agent Kitchen entries from your host config to disconnect permanently.
- Command hooks send role and model labels, tool names, event status and hashed identifiers. They discard prompt text, tool inputs and outputs, transcript paths and file contents. Cursor task text is hashed locally to match a completion when its agent ID is missing. Identical concurrent tasks without completion IDs are matched in start order.
- Codex starts a cook on SubagentStart and serves a dish on SubagentStop. A stop without a failure status indicates the run ended and does not certify success. Cursor reports completion, error or abort. Tool calls without a worker identifier appear on the chef. The watcher does not read transcripts or backfill events.
- The viewer keeps up to 24 rooms and shows counts for up to 128 active cooks and 40 recent orders per room. Hooks skip oversized inputs and events missed while the viewer is offline. Remote cloud workers cannot reach the local viewer.

## Develop

Use Claude Code’s local mod types and a TypeScript compiler for the plugin checks. The Node bridge has its own type check when Node declarations are available. Tests run on synthetic events.

```sh
tsc -p . --noUnusedLocals
claude plugin test .
claude plugin validate .
tsc -p bridge
node --test bridge/kitchen.test.mts
```

The Claude adapter lives in `hooks/register.tsx`. Pure team, layout and drawing code lives alongside it. The separate `bridge/` directory contains the command-hook event translation, room state, server and viewer. Keep Node and browser APIs out of the Claude hooks module.

MIT. See [LICENSE](LICENSE).
