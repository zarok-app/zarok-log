export type LogTask = { id: string; title: string; status: string; finished?: string; waiting_for?: string | null; report?: string | null }
export type Log = { found: boolean; agent: string; zarok: boolean; updated: string; tasks: LogTask[] }
export type Today = { found: boolean; date: string; items: { title: string; time: string; done: boolean }[] }
export type Inbox = { on: boolean; folder: string; checked: string; taken: number; problem: string }

declare module 'claude-code' {
  interface PluginState {
    'zarok-log': { log: Shaped<Log>; inbox: Shaped<Inbox>; today: Shaped<Today> }
  }
}
