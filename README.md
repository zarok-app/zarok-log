# Zarok work log pane for Claude Code

A pane beside the conversation in Claude Code that shows the project's work log: what Claude is doing now, what waits for you and what is done. It reads `Claude/tasks.json`, the log that the `zarok-worklog` skill from the [Zarok plugin](https://github.com/zarok-app/zarok-plugin) keeps in your project, and refreshes when Claude updates it.

Works in Claude Code in the terminal, in the Code tab of the Claude desktop app and in VS Code.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install zarok-log --marketplace zarok-app/zarok-log
```

From a shell:

```
claude plugin install zarok-log --marketplace zarok-app/zarok-log
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `zarok-app/zarok-log`, then Add plugin.

## Use

Ask Claude in a project: "keep a work log". The pane opens by itself when the project has a log. Open it any time with `/zarok-log`.

The pane only reads files in your project. It sends nothing anywhere.

## License

MIT
