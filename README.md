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

## Tasks from your phone

Turn on the inbox in a project with `/zarok-inbox`. Then create a folder named **Claude** in the Zarok app and put a task into it. While a Claude Code session with this project is open, the task starts there within a minute:

- you see a notice, and Claude works on the task, keeping the work log;
- when it is done, the task is ticked in Zarok and its result is in the history;
- if Claude needs you, the question goes into the task's note and under "Waiting for you".

The inbox needs the Zarok connector in Claude Code, signed in to the same Zarok account as your phone. It looks at the folder Claude only, a week back and a week ahead. Claude Code's own permission rules still apply to every step. Run `/zarok-inbox` again to turn it off.

## License

MIT
