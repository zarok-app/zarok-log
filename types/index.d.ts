export type LogTask = { id: string; title: string; status: string; finished?: string; waiting_for?: string | null; report?: string | null }
export type Log = { found: boolean; agent: string; zarok: boolean; updated: string; tasks: LogTask[] }

declare module 'claude-code' {
  interface PluginState {
    'zarok-log': { log: Shaped<Log> }
  }
}
