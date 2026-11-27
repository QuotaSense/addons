// QuotaSense for Orca: the worker. Every 30 s it reads the glance (`quotasense glance --json`, else a read-only GET of
// http://127.0.0.1:8765/glance.json), sets the status bar item from its `line` and posts the feed to the open panels.
// It keeps the last good glance when the app stops answering. Display only: no writes, no secrets, no other network.
import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { loadGlance, POLL_MS, statusView, type FeedDeps, type Glance } from './feed.ts'

export const STATUS_ID = 'quotasense'
export const REFRESH_ID = 'quotasense.refresh'
export type Update = { glance: Glance | null; note: string }
type WorkerOrca = Pick<OrcaWorkerApi, 'panels' | 'host' | 'commands' | 'log'>
type Timers = { setInterval: (fn: () => void, ms: number) => unknown; clearInterval: (h: unknown) => void }

// Orca's worker keeps PATH but a desktop launch may not have ~/.local/bin on it (where the installer puts quotasense).
const CLIS = ['quotasense', join(homedir(), '.local', 'bin', 'quotasense')]

function execOut(file: string): Promise<string> {
  return new Promise((done, fail) =>
    execFile(file, ['glance', '--json'], { timeout: 20_000, maxBuffer: 1 << 20, windowsHide: true }, (err, out) =>
      err ? fail(err) : done(String(out))))
}

export function realDeps(): FeedDeps {
  return {
    run: async () => {
      let last: unknown = null
      for (const cli of CLIS) {
        try {
          return await execOut(cli)
        } catch (e) {
          last = e
        }
      }
      throw last
    },
    fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' })
  }
}

/** The worker's loop, with its feed and timers passed in so tests drive it. Returns tick (one read) and stop. */
export function start(orca: WorkerOrca, deps: FeedDeps = realDeps(), timers: Timers = { setInterval, clearInterval }) {
  let state: Update = { glance: null, note: 'Reading QuotaSense' }
  let busy: Promise<Update> | null = null

  const show = async (): Promise<void> => {
    try {
      orca.panels.post('glance.update', state)
    } catch (e) {
      orca.log('panel post failed: ' + String(e))
    }
    if (!orca.host.has('statusBar.update')) return // browser clients and older Orca have no status bar
    try {
      await orca.host.call('statusBar.update', { id: STATUS_ID, ...statusView(state.glance, state.note) })
    } catch (e) {
      orca.log('status bar update failed: ' + String(e))
    }
  }

  const tick = (): Promise<Update> =>
    (busy ??= (async () => {
      const res = await loadGlance(deps)
      state = res
        ? { glance: res.glance, note: '' }
        : { glance: state.glance, note: state.glance ? 'QuotaSense not answering, last reading shown' : 'QuotaSense not running' }
      await show()
      return state
    })().finally(() => { busy = null }))

  orca.panels.handle('glance.get', async () => (state.glance ? state : tick()))
  orca.commands.register(REFRESH_ID, async () => { await tick() })
  const timer = timers.setInterval(() => void tick(), POLL_MS)
  ;(timer as { unref?: () => void } | null)?.unref?.()
  void tick()
  return { tick, stop: () => timers.clearInterval(timer) }
}

let running: ReturnType<typeof start> | null = null

export default function activate(orca: OrcaWorkerApi) {
  running = start(orca)
}

export function deactivate() {
  running?.stop()
  running = null
}
