import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'zarok-log',
  component: 'Pane',
  requestId: 'zarok-log',
  props: { title: 'Work log', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const

const LOG = JSON.stringify({
  agent: 'Claude', zarok: true, updated: '2026-12-03T14:05:00+08:00',
  tasks: [
    { id: '1', title: 'Fix the login form', status: 'done' },
    { id: '2', title: 'Dark theme', status: 'doing' },
    { id: '3', title: 'Button colour', status: 'waiting', waiting_for: 'pick one of two options' },
  ],
})

test('the pane shows now, waiting for you and done from Claude/tasks.json', async ($, on) => {
  let opened = 0
  on('command.register', () => ({ value: { command: 'zarok-log' } }))
  on('ui.open', () => { opened++; return { value: { isPlaced: true } } })
  on('fs.exists', () => ({ value: true }))
  on('fs.read', () => ({ value: LOG }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(1)

  for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /1 of 3 done/ }))?.text).toBe('Claude · 1 of 3 done')
    expect(await ui.find({ type: 'Text', text: /Dark theme/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Button colour/ }))?.text).toBe('! Button colour: pick one of two options')
    expect(await ui.find({ type: 'Text', text: /Zarok day plan/ })).toBeDefined()
    await ui.unmount()
  }
})

test('without a work log the pane says how to start one and does not open by itself', async ($, on) => {
  let opened = 0
  on('command.register', () => ({ value: { command: 'zarok-log' } }))
  on('ui.open', () => { opened++; return { value: { isPlaced: true } } })
  on('fs.exists', () => ({ value: false }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('No work log yet. Ask Claude: "keep a work log".')
  await ui.unmount()
})
