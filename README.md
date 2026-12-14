# agent-kitchen

A live side panel for Claude Code that shows a session's subagents as a pixel-art restaurant.

- **Head chef:** the main session. The chef walks the floor, and a speech bubble names the tool in use.
- **Stoves:** one cook per subagent that is still working, with the task name, current tool and elapsed time. The shirt colour shows the model (haiku, sonnet, opus, fable).
- **Tables:** finished subagents. A plated dish with diners for one that completed, a burnt dish for one that failed, an empty plate for one that was stopped.
- **Always moving:** flames, steam, waiters, a cat, an aquarium and a wall clock keep going when no agent is running.

The panel fits itself to the pane: a narrow side pane gets a narrow, tall room, a wide pane gets the full room, and extra height adds more rows of stoves and tables.

## Install

At the prompt of a terminal session:

```
/plugin install agent-kitchen --marketplace 2sd2k/agent-kitchen
```

From a shell:

```
claude plugin install agent-kitchen --marketplace 2sd2k/agent-kitchen
```

Answer `y` to add the marketplace, then pick a scope (the user scope loads the mod in every session).

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `2sd2k/agent-kitchen`, then Add plugin.

This repository is private. It installs only for people who can read it on GitHub and whose computer already holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).

## Use

The panel opens by itself when a session starts. Type `/kitchen` to open it again.

It knows only about subagents started after it loaded, so a new session starts with free stoves and empty tables.

## Limits

- The animated picture is drawn on the desktop app and other surfaces that draw SVG. A terminal gets a plain text list instead.
- Elapsed times refresh when an agent does something, not every second.
- The pane reports its size in text cells, so the fit to the pane's height is an estimate measured on one Mac.

## Develop

```
claude plugin validate .
claude plugin test .
```

`hooks/register.tsx` holds the hooks and the fit to the pane, `hooks/scene.ts` draws what shows data, `hooks/decor.ts` the set dressing, and `hooks/pixels.ts` the drawing kit and room layouts.

## License

MIT. See `LICENSE`.
