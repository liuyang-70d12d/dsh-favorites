/**
 * Git sync for @local/favorites.
 *
 * The live data stays in the profile storage domain; this module replicates it
 * into a user-owned Git repository as one JSON file per article plus a
 * tombstones file. Every sync fetches the remote branch, merges it into the
 * live data (last-write-wins per record), exports the merged state, commits,
 * and pushes. Deletions travel as tombstones so a device that still holds the
 * article cannot resurrect it.
 *
 * It uses the system `git` and its configured credential helper; no token is
 * stored by the plugin. The repository is created by the user in advance.
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdir, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir, hostname } from 'node:os'

const execFileAsync = promisify(execFile)

const GIT_ENV = {
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'never',
}

const TOMBSTONE_TTL_MS = 365 * 24 * 60 * 60 * 1000
const CONFIG_VERSION = 1

/** @param {unknown} value */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @param {string} value */
function isoOrEmpty(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : ''
}

/** @param {string | undefined} left @param {string | undefined} right */
function laterIso(left, right) {
  const leftTime = Date.parse(left ?? '') || 0
  const rightTime = Date.parse(right ?? '') || 0
  return leftTime >= rightTime ? isoOrEmpty(left ?? '') : isoOrEmpty(right ?? '')
}

/** @param {Record<string, string>} tombstones */
function pruneTombstones(tombstones) {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS
  const pruned = {}
  for (const [id, iso] of Object.entries(tombstones)) {
    const time = Date.parse(iso)
    if (Number.isFinite(time) && time >= cutoff) pruned[id] = iso
  }
  return pruned
}

/** @param {Record<string, string>} tombstones */
function sortedTombstones(tombstones) {
  const keys = Object.keys(tombstones).sort()
  const sorted = {}
  for (const key of keys) sorted[key] = tombstones[key]
  return sorted
}

/**
 * Normalize a user-supplied sync configuration.
 * @param {unknown} input
 */
function normalizeConfig(input) {
  const source = isRecord(input) ? input : {}
  const repo = typeof source.repo === 'string' ? source.repo.trim() : ''
  const rawBranch = typeof source.branch === 'string' ? source.branch.trim() : ''
  const branch = /^[A-Za-z0-9._/-]+$/.test(rawBranch) && rawBranch.length > 0 && rawBranch.length <= 120
    ? rawBranch
    : 'main'
  const interval = Number.isFinite(source.intervalMinutes)
    ? Math.min(Math.max(Math.round(source.intervalMinutes), 1), 1440)
    : 10
  return {
    version: CONFIG_VERSION,
    enabled: source.enabled === true,
    repo,
    branch,
    intervalMinutes: interval,
  }
}

/**
 * Create the sync manager for one Host plugin activation.
 * @param {{
 *   ctx: any,
 *   store: {
 *     all: () => Promise<any[]>,
 *     putRecord: (record: any) => Promise<void>,
 *     deleteRecord: (id: string) => Promise<boolean>,
 *     findByUrl: (url: string) => Promise<any | undefined>,
 *   },
 * }} options
 */
export function createSyncManager({ ctx, store }) {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const configPath = join(home, 'favorites-sync.json')
  const statePath = join(home, 'favorites-sync-state.json')
  const repoDir = join(home, 'favorites-git')

  let config = normalizeConfig({})
  /** @type {{ lastSyncAt: string | null, tombstones: Record<string, string>, lastError: string, lastResult: string }} */
  let state = { lastSyncAt: null, tombstones: {}, lastError: '', lastResult: '' }
  let running = null
  let interval = null
  let debounce = null
  let initial = null
  let applyingRemote = false

  const exists = async path => {
    try {
      await stat(path)
      return true
    } catch {
      return false
    }
  }

  const readJson = async (path, fallback) => {
    try {
      return JSON.parse(await readFile(path, 'utf8'))
    } catch {
      return fallback
    }
  }

  const writeJson = async (path, value) => {
    await mkdir(home, { recursive: true })
    await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  }

  /**
   * Run one git command, optionally treating failure as an empty result.
   * @param {string} cwd
   * @param {string[]} args
   * @param {boolean} [allowFailure]
   * @returns {Promise<string>}
   */
  const git = async (cwd, args, allowFailure = false) => {
    try {
      const { stdout } = await execFileAsync('git', args, {
        cwd,
        env: { ...process.env, ...GIT_ENV },
        timeout: 120_000,
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
      })
      return stdout
    } catch (error) {
      if (allowFailure) return ''
      const stderr = typeof error?.stderr === 'string' ? error.stderr.trim() : ''
      const stdout = typeof error?.stdout === 'string' ? error.stdout.trim() : ''
      throw new Error(`git ${args.slice(0, 3).join(' ')} 失败：${stderr || stdout || error?.message || '未知错误'}`)
    }
  }

  const saveState = async () => {
    await writeJson(statePath, {
      version: 1,
      lastSyncAt: state.lastSyncAt,
      tombstones: sortedTombstones(state.tombstones),
    })
  }

  const snapshot = () => ({
    enabled: config.enabled,
    repo: config.repo,
    branch: config.branch,
    intervalMinutes: config.intervalMinutes,
    configured: config.repo !== '',
    syncing: running !== null,
    lastSyncAt: state.lastSyncAt,
    lastError: state.lastError,
    lastResult: state.lastResult,
  })

  /** @param {string} id */
  const rememberDeleted = async id => {
    if (applyingRemote) return
    const now = new Date().toISOString()
    state.tombstones[id] = laterIso(state.tombstones[id], now)
    await saveState()
    schedule()
  }

  /** Ensure the working clone exists and is positioned on the remote branch tip. */
  const ensureRepo = async () => {
    if (config.repo === '') throw new Error('尚未配置 Git 仓库地址。')
    await mkdir(home, { recursive: true })
    if (!(await exists(join(repoDir, '.git')))) {
      if (await exists(repoDir)) {
        throw new Error(`同步目录 ${repoDir} 已存在但不是 Git 仓库，请移走或删除后重试。`)
      }
      await git(home, ['clone', '--origin', 'origin', config.repo, repoDir])
    }
    await git(repoDir, ['remote', 'set-url', 'origin', config.repo])
    await git(repoDir, ['checkout', '-f', '-B', config.branch], true)
    await git(repoDir, ['fetch', 'origin', config.branch], true)
    const remoteTip = (await git(repoDir, ['rev-parse', '--verify', `origin/${config.branch}`], true)).trim()
    if (remoteTip !== '') {
      await git(repoDir, ['reset', '--hard', `origin/${config.branch}`])
    }
  }

  /** Read the checked-out remote tree. */
  const readRemote = async () => {
    const articles = []
    const directory = join(repoDir, 'articles')
    for (const name of await readdir(directory).catch(() => [])) {
      if (!name.endsWith('.json')) continue
      try {
        const record = JSON.parse(await readFile(join(directory, name), 'utf8'))
        if (isRecord(record) && typeof record.id === 'string' && typeof record.url === 'string') {
          articles.push(record)
        }
      } catch {
        // A malformed file is skipped; it stays in the repository for inspection.
      }
    }
    const tombstoneFile = await readJson(join(repoDir, 'tombstones.json'), {})
    const tombstones = isRecord(tombstoneFile.tombstones) ? tombstoneFile.tombstones : {}
    return { articles, tombstones }
  }

  /**
   * Merge the remote tree into the live store by record timestamp, with
   * tombstones deciding deletions. Newer local edits win.
   * @param {{ articles: any[], tombstones: Record<string, string> }} remote
   */
  const mergeRemote = async remote => {
    applyingRemote = true
    try {
      const localItems = await store.all()
      const byId = new Map(localItems.map(item => [item.id, item]))
      const byUrl = new Map(localItems.map(item => [item.url, item]))

      for (const [id, iso] of Object.entries(remote.tombstones)) {
        const deletedAt = isoOrEmpty(iso)
        if (deletedAt === '') continue
        const deletedTime = Date.parse(deletedAt)
        const local = byId.get(id)
        if (local === undefined) {
          state.tombstones[id] = laterIso(state.tombstones[id], deletedAt)
          continue
        }
        const localTime = Date.parse(local.updatedAt) || 0
        if (deletedTime > localTime) {
          await store.deleteRecord(id)
          byId.delete(id)
          byUrl.delete(local.url)
          state.tombstones[id] = laterIso(state.tombstones[id], deletedAt)
        } else if (Date.parse(state.tombstones[id] ?? '') <= localTime) {
          delete state.tombstones[id]
        }
      }

      for (const record of remote.articles) {
        const updatedAt = isoOrEmpty(record.updatedAt) || isoOrEmpty(record.savedAt)
        if (updatedAt === '') continue
        const updatedTime = Date.parse(updatedAt)
        const tombstoneTime = Date.parse(state.tombstones[record.id] ?? '') || 0
        if (tombstoneTime >= updatedTime) continue

        const existing = byId.get(record.id)
        if (existing !== undefined) {
          if (updatedTime <= (Date.parse(existing.updatedAt) || 0)) continue
          const merged = { ...record, updatedAt }
          await store.putRecord(merged)
          byId.set(merged.id, merged)
          byUrl.set(merged.url, merged)
          if (state.tombstones[merged.id] !== undefined) delete state.tombstones[merged.id]
          continue
        }

        const sameUrl = byUrl.get(record.url)
        if (sameUrl !== undefined) {
          if (updatedTime > (Date.parse(sameUrl.updatedAt) || 0)) {
            const merged = { ...record, id: sameUrl.id, updatedAt }
            await store.putRecord(merged)
            byId.set(merged.id, merged)
            byUrl.set(merged.url, merged)
            // The remote record loses its id to the local one; tombstone it so
            // other devices do not re-import the duplicate.
            state.tombstones[record.id] = laterIso(state.tombstones[record.id], new Date().toISOString())
          }
          continue
        }

        const merged = { ...record, updatedAt }
        await store.putRecord(merged)
        byId.set(merged.id, merged)
        byUrl.set(merged.url, merged)
        if (state.tombstones[merged.id] !== undefined) delete state.tombstones[merged.id]
      }

      state.tombstones = pruneTombstones(state.tombstones)
      await saveState()
    } finally {
      applyingRemote = false
    }
  }

  /** Write the live store into the Git working tree. */
  const exportLocal = async () => {
    const items = await store.all()
    const directory = join(repoDir, 'articles')
    await mkdir(directory, { recursive: true })
    const keep = new Set()
    for (const item of items) {
      const name = `${item.id}.json`
      keep.add(name)
      await writeFile(join(directory, name), `${JSON.stringify(item, null, 2)}\n`, 'utf8')
    }
    for (const name of await readdir(directory).catch(() => [])) {
      if (name.endsWith('.json') && !keep.has(name)) await unlink(join(directory, name))
    }
    await writeFile(
      join(repoDir, 'tombstones.json'),
      `${JSON.stringify({ tombstones: sortedTombstones(state.tombstones) }, null, 2)}\n`,
      'utf8',
    )
  }

  /** Commit the working tree and push when there is anything new. */
  const publish = async () => {
    await git(repoDir, ['add', '-A'])
    const status = (await git(repoDir, ['status', '--porcelain'])).trim()
    if (status !== '') {
      await git(repoDir, [
        '-c', 'user.name=DSH Favorites',
        '-c', 'user.email=favorites@localhost',
        'commit', '-m', `sync: ${new Date().toISOString()} from ${hostname()}`,
      ])
    }
    const ahead = Number.parseInt(
      (await git(repoDir, ['rev-list', '--count', `origin/${config.branch}..HEAD`], true)).trim() || '0',
      10,
    )
    if (!Number.isFinite(ahead) || ahead > 0 || !(await exists(join(repoDir, '.git', 'refs', 'remotes', 'origin', config.branch)))) {
      await git(repoDir, ['push', '-u', 'origin', config.branch])
      return 'pushed'
    }
    return 'up-to-date'
  }

  const runSync = async () => {
    state.lastError = ''
    await ensureRepo()
    await mergeRemote(await readRemote())
    await exportLocal()
    const result = await publish()
    state.lastResult = result
    state.lastSyncAt = new Date().toISOString()
    await saveState()
    return snapshot()
  }

  /**
   * Run a sync now, coalescing concurrent callers.
   * @returns {Promise<ReturnType<typeof snapshot>>}
   */
  const syncNow = async () => {
    if (config.repo === '') throw new Error('尚未配置 Git 仓库地址。')
    if (running !== null) return running
    running = (async () => {
      try {
        let lastError
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const result = await runSync()
            return { ...result, syncing: false }
          } catch (error) {
            lastError = error
            const message = error instanceof Error ? error.message : String(error)
            if (!/rejected|non-fast-forward|fetch first/i.test(message)) break
          }
        }
        throw lastError
      } catch (error) {
        state.lastError = error instanceof Error ? error.message : String(error)
        throw error
      } finally {
        running = null
      }
    })()
    return running
  }

  const clearTimers = () => {
    if (interval !== null) clearInterval(interval)
    if (debounce !== null) clearTimeout(debounce)
    if (initial !== null) clearTimeout(initial)
    interval = null
    debounce = null
    initial = null
  }

  const schedule = () => {
    if (!config.enabled || config.repo === '' || applyingRemote) return
    if (debounce !== null) clearTimeout(debounce)
    debounce = setTimeout(() => {
      debounce = null
      void syncNow().catch(() => {})
    }, 4000)
  }

  const restart = () => {
    clearTimers()
    if (!config.enabled || config.repo === '') return
    initial = setTimeout(() => {
      initial = null
      void syncNow().catch(() => {})
    }, 3000)
    interval = setInterval(() => {
      void syncNow().catch(() => {})
    }, config.intervalMinutes * 60_000)
  }

  /**
   * Load the saved configuration and start the automatic schedule.
   * @returns {Promise<void>}
   */
  const start = async () => {
    config = normalizeConfig(await readJson(configPath, {}))
    const saved = await readJson(statePath, {})
    if (isRecord(saved)) {
      state.lastSyncAt = isoOrEmpty(saved.lastSyncAt) || null
      state.tombstones = isRecord(saved.tombstones)
        ? Object.fromEntries(
          Object.entries(saved.tombstones)
            .filter(([, iso]) => isoOrEmpty(iso) !== '')
            .map(([id, iso]) => [id, iso]),
        )
        : {}
    }
    store.onLocalChange = () => {
      if (applyingRemote) return
      schedule()
    }
    store.onLocalDelete = id => {
      void rememberDeleted(id)
    }
    restart()
  }

  /**
   * Replace the saved configuration and re-arm the schedule.
   * @param {unknown} input
   * @returns {Promise<ReturnType<typeof snapshot>>}
   */
  const saveConfig = async input => {
    const next = normalizeConfig(input)
    if (next.enabled && next.repo === '') {
      throw new Error('启用 Git 同步前需要填写仓库地址。')
    }
    if (next.repo !== config.repo && (await exists(repoDir))) {
      await rm(repoDir, { recursive: true, force: true })
    }
    config = next
    state.lastError = ''
    await writeJson(configPath, config)
    restart()
    return snapshot()
  }

  /**
   * Read the current status without touching the network.
   * @returns {ReturnType<typeof snapshot>}
   */
  const status = () => snapshot()

  const stop = () => clearTimers()

  return { start, stop, status, saveConfig, syncNow }
}
