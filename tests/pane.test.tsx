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
  on('clock.every', () => ({ value: {} }))
  on('session.root', () => ({ value: '/' }))
  on('store.get', () => ({ value: undefined }))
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
  on('clock.every', () => ({ value: {} }))
  on('session.root', () => ({ value: '/' }))
  on('store.get', () => ({ value: undefined }))
  on('ui.open', () => { opened++; return { value: { isPlaced: true } } })
  on('fs.exists', () => ({ value: false }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toBe(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /No work log/ }))?.text).toBe('No work log yet. Ask Claude: "keep a work log".')
  expect(await ui.find({ type: 'Text', text: /inbox off/ })).toBeDefined()
  await ui.unmount()
})

test('the inbox turns a new task in the Zarok folder Claude into a prompt, once', async ($, on) => {
  const store = new Map<string, unknown>()
  const prompts: string[] = []
  on('command.register', () => ({ value: { command: 'x' } }))
  on('clock.every', () => ({ value: {} }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('fs.exists', () => ({ value: false }))
  on('session.root', () => ({ value: '/proj' }))
  on('store.get', (_, e) => ({ value: store.get((e as { key: string }).key) }))
  on('store.set', (_, e) => { const x = e as { key: string; value: unknown }; store.set(x.key, x.value); return { value: undefined } })
  on('mcp.call', (_, e) => {
    const x = e as { server: string; tool: string }
    if (x.server !== 'claude.ai zarok') return { value: { isError: true, content: [] } }
    if (x.tool === 'zarok_get_folders') return { value: { content: [], structuredContent: { folders: [{ id: 'f1', name: 'Claude' }] } } }
    return { value: { content: [], structuredContent: { matches: [{ date: '2026-12-03', key: 'k1', title: 'Fix the footer', time: '10:00' }] } } }
  })
  on('prompt.submit', (_, e) => { prompts.push((e as { text: string }).text); return { text: (e as { text: string }).text } })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({ text: '' }))

  await $.session.start({ cwd: '/proj', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'zarok-inbox', args: '' })
  await new Promise(r => setTimeout(r, 50))
  expect(prompts.length).toBe(1)
  expect(prompts[0]).toContain('Fix the footer')
  expect(prompts[0]).toContain('complete_task, date 2026-12-03, key k1')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Zarok inbox on/ })).toBeDefined()
  await ui.unmount()
})

test('the pane draws today from Zarok in terminal style: meter, rules and check marks', async ($, on) => {
  on('command.register', () => ({ value: { command: 'zarok-log' } }))
  on('clock.every', () => ({ value: {} }))
  on('session.root', () => ({ value: '/' }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('fs.exists', () => ({ value: false }))
  on('mcp.call', (_, e) => {
    const x = e as { server: string; tool: string }
    if (x.server !== 'claude.ai zarok' || x.tool !== 'zarok_ui_days') return { value: { isError: true, content: [] } }
    return { value: { content: [], structuredContent: { days: [{ items: [{ title: 'Morning run', time: '07:30', done: true }, { title: 'Project call', time: '10:30', done: false }] }] } } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await new Promise(r => setTimeout(r, 50))
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /1\/2$/ }))?.text).toContain('█')
  expect(await ui.find({ type: 'Text', text: /── TODAY ─/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Morning run/ }))?.text).toBe(' ✓ 07:30 Morning run')
  expect((await ui.find({ type: 'Text', text: /Project call/ }))?.text).toBe(' ○ 10:30 Project call')
  await ui.unmount()
})
