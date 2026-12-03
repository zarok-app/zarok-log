import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Log, LogTask } from '../types'

// The work log the zarok-worklog skill keeps in the project: Claude/tasks.json.
// The pane shows it beside the conversation and rereads it after Claude touches
// the Claude folder, and once a minute in case the person edits it by hand.
const PANE = 'zarok-log'
const FILE = 'Claude/tasks.json'
const EMPTY: Log = { found: false, agent: 'Claude', zarok: false, updated: '', tasks: [] }
const log = atom({ plugin: 'zarok-log', key: 'log' } as const, EMPTY, { shape: 'log-1' })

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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'zarok-log', description: 'Show the Claude work log of this project in a pane' })
    const found = await reload($)
    if (found?.found) void $.ui.open({ id: PANE, title: 'Work log' })
    $.clock.every(60000, () => { void reload($) })
    return next(e)
  })

  on('command.run', { command: 'zarok-log' }, async $ => {
    const found = await reload($)
    await $.ui.open({ id: PANE, title: 'Work log' })
    return { text: found?.found ? 'Work log pane opened.' : 'No work log in this project yet. Ask Claude to keep a work log.' }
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
    if (!l.found) return <Text dimColor>No work log yet. Ask Claude: "keep a work log".</Text>
    const now = l.tasks.filter(t => t.status === 'doing' || t.status === 'todo')
    const waiting = l.tasks.filter(t => t.status === 'waiting')
    const done = l.tasks.filter(t => t.status === 'done').slice(-8).reverse()
    const total = l.tasks.filter(t => t.status !== 'dropped').length
    return (
      <Box flexDirection="column">
        <Text bold>{l.agent} · {l.tasks.filter(t => t.status === 'done').length} of {total} done</Text>
        {l.zarok && <Text dimColor>Tasks also go to the Zarok day plan</Text>}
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
