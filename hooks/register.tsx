import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Inbox, Log, LogTask } from '../types'

// The work log the zarok-worklog skill keeps in the project: Claude/tasks.json.
// The pane shows it beside the conversation and rereads it after Claude touches
// the Claude folder, and once a minute in case the person edits it by hand.
//
// The inbox, turned on per project with /zarok-inbox: once a minute the mod looks
// into the person's Zarok folder named "Claude" (through the Zarok connector), and
// each new open task there becomes a prompt in this session, run once it is idle.
const PANE = 'zarok-log'
const FILE = 'Claude/tasks.json'
const FOLDER = 'claude'
const SERVERS = ['claude.ai zarok', 'zarok', 'plugin:zarok:zarok']
const EMPTY: Log = { found: false, agent: 'Claude', zarok: false, updated: '', tasks: [] }
const OFF: Inbox = { on: false, folder: '', checked: '', taken: 0, problem: '' }
const log = atom({ plugin: 'zarok-log', key: 'log' } as const, EMPTY, { shape: 'log-1' })
const inbox = atom({ plugin: 'zarok-log', key: 'inbox' } as const, OFF, { shape: 'inbox-1' })

function clean(raw: unknown): Log {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const list = Array.isArray(o.tasks) ? o.tasks : []
  const tasks: LogTask[] = list.slice(-200).map(t => {
    const x = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>
    return {
      id: String(x.id ?? ''),
      title: String(x.title ?? '').slice(0, 120),
      status: String(x.status ?? 'todo'),
      finished: x.finished ? String(x.finished) : undefined,
      waiting_for: x.waiting_for ? String(x.waiting_for).slice(0, 200) : null,
      report: x.report ? String(x.report) : null,
    }
  })
  return { found: true, agent: String(o.agent ?? 'Claude'), zarok: o.zarok === true, updated: String(o.updated ?? ''), tasks }
}

async function reload($: EngineInterface): Promise<Log | undefined> {
  let next: Log = EMPTY
  try {
    if (await $.fs.exists(FILE)) next = clean(JSON.parse(await $.fs.read(FILE)))
  } catch {
    return // half-written file: keep what is shown until the next write
  }
  await update($, log, () => next)
  return next
}

function day(offset: number): string {
  const d = new Date(Date.now() + offset * 86400000)
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

function data(r: { content?: unknown; structuredContent?: unknown; isError?: boolean }): Record<string, unknown> {
  if (r.isError) throw Error('tool error')
  if (r.structuredContent && typeof r.structuredContent === 'object') return r.structuredContent as Record<string, unknown>
  const first = Array.isArray(r.content) ? (r.content[0] as { text?: string } | undefined) : undefined
  return JSON.parse(first?.text ?? '{}') as Record<string, unknown>
}

async function zarok($: EngineInterface, tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const known = (await $.store.get('server')) as string | undefined
  for (const server of known ? [known, ...SERVERS.filter(s => s !== known)] : SERVERS) {
    try {
      const out = data(await $.mcp.call(server, tool, args))
      if (server !== known) await $.store.set('server', server)
      return out
    } catch {
      // try the next name the Zarok connector may have here
    }
  }
  throw Error('Zarok is not connected in Claude Code')
}

async function poll($: EngineInterface): Promise<void> {
  const root = await $.session.root()
  if ((await $.store.get('inbox:' + root)) !== true) return
  try {
    const folders = ((await zarok($, 'zarok_get_folders', {})).folders ?? []) as { id: string; name: string }[]
    const folder = folders.find(f => f.name.trim().toLowerCase() === FOLDER)
    if (!folder) {
      await update($, inbox, i => ({ ...i, on: true, checked: new Date().toISOString(), problem: 'Create a folder named Claude in Zarok' }))
      return
    }
    const found = await zarok($, 'zarok_find_tasks', { from: day(-7), to: day(7), folder_id: folder.id, status: 'open' })
    const tasks = (found.matches ?? []) as { date: string; key: string; title: string; time?: string }[]
    const seen = ((await $.store.get('seen:' + root)) as string[] | undefined) ?? []
    const fresh = tasks.filter(t => !seen.includes(t.date + '|' + t.key))
    for (const t of fresh) {
      seen.push(t.date + '|' + t.key)
      $.ui.toast('Zarok: new task for Claude: ' + t.title)
      await $.prompt.submit({
        text:
          'New task from the Zarok folder "Claude" (the person added it in the Zarok app): "' + t.title + '", ' + t.date + (t.time ? ' ' + t.time : '') + ', key ' + t.key + '. ' +
          'Do it in this project as far as you can, keeping the work log as the zarok-worklog skill says. ' +
          'When it is finished, mark it done in Zarok with zarok_apply_changes (complete_task, date ' + t.date + ', key ' + t.key + ') and a reason that is the one-line result. ' +
          'If you need the person, do not mark it done: add your question to its note with update_task and list it under "Waiting for you". ' +
          'If the task is unclear or risky (deleting data, sending messages, spending money), ask instead of acting.',
      })
    }
    await $.store.set('seen:' + root, seen.slice(-500))
    await update($, inbox, i => ({ on: true, folder: folder.name, checked: new Date().toISOString(), taken: i.taken + fresh.length, problem: '' }))
  } catch (err) {
    await update($, inbox, i => ({ ...i, on: true, checked: new Date().toISOString(), problem: err instanceof Error ? err.message : 'Zarok did not answer' }))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'zarok-log', description: 'Show the Claude work log of this project in a pane' })
    await $.command.register({ name: 'zarok-inbox', description: 'Take tasks from the Zarok folder "Claude" in this project (on or off)' })
    const found = await reload($)
    const root = await $.session.root()
    const isOn = (await $.store.get('inbox:' + root)) === true
    await update($, inbox, () => ({ ...OFF, on: isOn }))
    if (found?.found || isOn) void $.ui.open({ id: PANE, title: 'Work log' })
    $.clock.every(60000, () => {
      void reload($)
      void poll($)
    })
    return next(e)
  })

  on('command.run', { command: 'zarok-log' }, async $ => {
    const found = await reload($)
    await $.ui.open({ id: PANE, title: 'Work log' })
    return { text: found?.found ? 'Work log pane opened.' : 'No work log in this project yet. Ask Claude to keep a work log.' }
  })

  on('command.run', { command: 'zarok-inbox' }, async $ => {
    const root = await $.session.root()
    const isOn = (await $.store.get('inbox:' + root)) !== true
    await $.store.set('inbox:' + root, isOn)
    if (isOn) {
      await $.store.set('seen:' + root, [])
      await update($, inbox, () => ({ ...OFF, on: true }))
      await $.ui.open({ id: PANE, title: 'Work log' })
      void poll($)
      return { text: 'Zarok inbox is on for this project. Tasks you put into the Zarok folder "Claude" start here within a minute while this session is open.' }
    }
    await update($, inbox, () => OFF)
    return { text: 'Zarok inbox is off for this project.' }
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (JSON.stringify(e).includes('Claude')) {
      const found = await reload($).catch(() => undefined)
      if (found?.found) void $.ui.open({ id: PANE, title: 'Work log' })
    }
    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const l = await read($, log)
    const i = await read($, inbox)
    const line = i.on
      ? i.problem
        ? 'Zarok inbox: ' + i.problem
        : 'Zarok inbox on · folder Claude' + (i.taken ? ' · ' + i.taken + ' taken' : '') + (i.checked ? ' · checked ' + i.checked.slice(11, 16) : '')
      : 'Zarok inbox off · /zarok-inbox takes tasks from your phone'
    const box = <Text dimColor={!i.problem} color={i.problem ? 'yellow' : undefined}>{line}</Text>
    if (!l.found) {
      return (
        <Box flexDirection="column">
          {box}
          <Text dimColor>No work log yet. Ask Claude: "keep a work log".</Text>
        </Box>
      )
    }
    const now = l.tasks.filter(t => t.status === 'doing' || t.status === 'todo')
    const waiting = l.tasks.filter(t => t.status === 'waiting')
    const done = l.tasks.filter(t => t.status === 'done').slice(-8).reverse()
    const total = l.tasks.filter(t => t.status !== 'dropped').length
    return (
      <Box flexDirection="column">
        <Text bold>{l.agent} · {l.tasks.filter(t => t.status === 'done').length} of {total} done</Text>
        {l.zarok && <Text dimColor>Tasks also go to the Zarok day plan</Text>}
        {box}
        <Text> </Text>
        <Text bold>Now</Text>
        {now.length === 0 && <Text dimColor>Nothing in progress</Text>}
        {now.map(t => <Text>{t.status === 'doing' ? '▶ ' : '○ '}{t.title}</Text>)}
        <Text> </Text>
        <Text bold>Waiting for you</Text>
        {waiting.length === 0 && <Text dimColor>Nothing</Text>}
        {waiting.map(t => <Text color="yellow">! {t.title}{t.waiting_for ? ': ' + t.waiting_for : ''}</Text>)}
        <Text> </Text>
        <Text bold>Done</Text>
        {done.length === 0 && <Text dimColor>Nothing yet</Text>}
        {done.map(t => <Text dimColor>✓ {t.title}</Text>)}
        {l.updated && <Text dimColor>Updated {l.updated.replace('T', ' ').slice(0, 16)}</Text>}
      </Box>
    )
  })
}
