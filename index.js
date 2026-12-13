/**
 * @local/favorites — keep the good articles you find in one local reading list.
 *
 * The Host half owns the data, the agent tools, and the Remote methods the
 * Web Client calls:
 *
 * - Data: a `favorites` storage domain (one record per article), so saved
 *   articles survive restarts and plugin reloads.
 * - Tools: `favorite_add`, `favorite_list`, `favorite_remove` for the model.
 * - Remote: `list`, `add`, `remove` under the `favorites` namespace, consumed
 *   by `client.js` through `ctx.remote.$mount`.
 *
 * Everything is taken from the running Harness through Cordis services, so
 * this file imports no package: a locally linked bundle cannot resolve the
 * installation's own modules.
 */

import { createSyncManager } from './sync.js'

export const name = 'favorites'

const PACKAGE = '@local/favorites'
const NAMESPACE = 'favorites'
const DOMAIN = 'favorites'
const TABLE = 'articles'

const LIST_LIMIT = 500
const MAX_TITLE = 200
const MAX_NOTE = 2000
const MAX_TAGS = 8
const MAX_TAG_LENGTH = 24

/** A user-facing failure with a stable code the Client and tools can report. */
class FavoriteError extends Error {
  /**
   * @param {string} code - stable failure code such as `favorites/invalid-url`.
   * @param {string} message - text shown to the user.
   */
  constructor(code, message) {
    super(message)
    this.name = 'FavoriteError'
    this.code = code
  }
}

/** @param {unknown} value @returns {value is Record<string, unknown>} */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @param {unknown} value @param {string} name @param {number} max @returns {string} */
function requireText(value, name, max) {
  if (typeof value !== 'string') throw new FavoriteError('favorites/invalid-input', `${name} 必须是文本。`)
  const text = value.trim()
  if (text.length === 0 || text.length > max) {
    throw new FavoriteError('favorites/invalid-input', `${name} 长度需在 1 到 ${max} 个字符之间。`)
  }
  return text
}

/** @param {unknown} value @param {string} name @param {number} max @returns {string} */
function optionalText(value, name, max) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new FavoriteError('favorites/invalid-input', `${name} 必须是文本。`)
  const text = value.trim()
  if (text.length > max) throw new FavoriteError('favorites/invalid-input', `${name} 不能超过 ${max} 个字符。`)
  return text
}

/** @param {unknown} value @returns {string} */
function normalizeUrl(value) {
  const url = requireText(value, 'url', 2048)
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new FavoriteError('favorites/invalid-url', '请填写以 http:// 或 https:// 开头的文章链接。')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new FavoriteError('favorites/invalid-url', '只支持 http:// 或 https:// 开头的文章链接。')
  }
  // Canonical form: drop the fragment and a trailing slash so the same article
  // shared with small URL differences stays one record.
  parsed.hash = ''
  if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, '')
  return parsed.href
}

/**
 * Normalize one tag list: trim, drop leading `#`, de-duplicate, cap length.
 * @param {unknown} value @returns {string[]}
 */
function normalizeTags(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new FavoriteError('favorites/invalid-input', 'tags 必须是文本数组。')
  const tags = []
  const seen = new Set()
  for (const entry of value) {
    if (typeof entry !== 'string') throw new FavoriteError('favorites/invalid-input', 'tags 必须是文本数组。')
    const tag = entry.trim().replace(/^#+/, '')
    if (tag === '') continue
    if (tag.length > MAX_TAG_LENGTH) {
      throw new FavoriteError('favorites/invalid-input', `单个标签不能超过 ${MAX_TAG_LENGTH} 个字符。`)
    }
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
  }
  if (tags.length > MAX_TAGS) {
    throw new FavoriteError('favorites/invalid-input', `一篇文章最多保存 ${MAX_TAGS} 个标签。`)
  }
  return tags
}

/**
 * Merge newly supplied tags into the stored ones, keeping order and the cap.
 * @param {string[]} current @param {string[]} added @returns {string[]}
 */
function mergeTags(current, added) {
  const merged = [...current]
  const seen = new Set(current.map(tag => tag.toLowerCase()))
  for (const tag of added) {
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(tag)
    if (merged.length >= MAX_TAGS) break
  }
  return merged.slice(0, MAX_TAGS)
}

/**
 * Derive a readable title from a URL when the caller supplies none.
 * @param {string} url @returns {string}
 */
function titleFromUrl(url) {
  try {
    const parsed = new URL(url)
    const segment = parsed.pathname.split('/').filter(Boolean).pop()
    if (segment !== undefined) {
      let decoded = segment
      try {
        decoded = decodeURIComponent(segment)
      } catch {
        // Keep the raw segment when it is not valid percent-encoding.
      }
      const text = decoded
        .replace(/\.(?:html?|php|aspx?|md)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim()
      if (text !== '') return text.slice(0, MAX_TITLE)
    }
    return parsed.hostname.slice(0, MAX_TITLE)
  } catch {
    return url.slice(0, MAX_TITLE)
  }
}

/**
 * The stored-record schema. The domain layer calls `parse` on every record at
 * open; invalid stored records reject the open instead of disappearing.
 */
const articleSchema = {
  parse(value) {
    if (!isRecord(value)) throw new TypeError('article record must be an object')
    const id = requireText(value.id, 'id', 128)
    const url = requireText(value.url, 'url', 2048)
    const title = requireText(value.title, 'title', MAX_TITLE)
    const note = optionalText(value.note, 'note', MAX_NOTE)
    const tags = normalizeTags(value.tags)
    const savedAt = requireText(value.savedAt, 'savedAt', 40)
    const updatedAt = typeof value.updatedAt === 'string' && value.updatedAt !== '' ? value.updatedAt : savedAt
    return { id, url, title, note, tags, savedAt, updatedAt }
  },
  safeParse(value) {
    try {
      return { success: true, data: this.parse(value) }
    } catch (error) {
      return { success: false, error }
    }
  },
}

const DOMAIN_SPEC = {
  name: DOMAIN,
  version: 1,
  layout: 'per-record',
  tables: {
    [TABLE]: { valueSchema: articleSchema },
  },
}

/** @returns {string} */
function newId() {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Open the favorites domain, retrying while an HMR reload's previous instance
 * still holds the name.
 * @param {any} ctx
 * @returns {Promise<any>}
 */
async function openDomain(ctx) {
  const facility = ctx.get('storageDomain')
  if (facility === undefined) {
    throw new FavoriteError(
      'favorites/storage-unavailable',
      '收藏夹存储服务未加载（缺少 storage-domain 插件），暂时无法保存收藏。',
    )
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await facility.open(DOMAIN_SPEC)
    } catch (error) {
      const code = isRecord(error) && typeof error.code === 'string' ? error.code : ''
      if (code === 'already-open' && attempt < 20) {
        await new Promise(resolve => setTimeout(resolve, 50))
        continue
      }
      throw error
    }
  }
}

/**
 * The single data surface shared by the tools and the Remote methods.
 * @param {any} ctx
 */
function createStore(ctx) {
  /** @type {Promise<any> | undefined} */
  let opening

  const ensure = () => {
    if (opening === undefined) {
      opening = openDomain(ctx).catch((error) => {
        opening = undefined
        throw error
      })
    }
    return opening
  }

  ctx.effect(() => async () => {
    try {
      const domain = await opening
      await domain?.close()
    } catch {
      // A domain that never opened has nothing to close.
    }
  }, 'favorites: storage domain')

  /** @returns {Promise<any>} */
  const articles = async () => (await ensure()).table(TABLE)

  const store = {
    /**
     * List saved articles, newest first.
     * @returns {Promise<{ items: any[], total: number }>}
     */
    async list() {
      const table = await articles()
      const items = []
      for (const [, record] of table.entries()) items.push(record)
      items.sort((left, right) => String(right.savedAt).localeCompare(String(left.savedAt)))
      return { items: items.slice(0, LIST_LIMIT), total: items.length }
    },

    /**
     * Every stored record, for sync export (no display cap).
     * @returns {Promise<any[]>}
     */
    async all() {
      const table = await articles()
      const items = []
      for (const [, record] of table.entries()) items.push(record)
      return items
    },

    /**
     * Write one already-validated record, bypassing local-change hooks.
     * Used when importing records from the sync repository.
     * @param {any} record
     * @returns {Promise<void>}
     */
    async putRecord(record) {
      const parsed = articleSchema.parse(record)
      const table = await articles()
      await table.put(parsed.id, parsed)
    },

    /**
     * Remove one record without recording a local tombstone.
     * Used when a sync tombstone says another device deleted it.
     * @param {string} id
     * @returns {Promise<boolean>}
     */
    async deleteRecord(id) {
      const table = await articles()
      return table.delete(id)
    },

    /**
     * Find one stored record by its URL.
     * @param {string} url
     * @returns {Promise<any | undefined>}
     */
    async findByUrl(url) {
      const table = await articles()
      for (const [, record] of table.entries()) {
        if (record.url === url) return record
      }
      return undefined
    },

    /**
     * Save an article; an already-saved URL updates its title, note, and tags.
     * @param {{ url?: unknown, title?: unknown, note?: unknown, tags?: unknown }} input
     * @returns {Promise<{ item: any, updated: boolean }>}
     */
    async add(input) {
      const url = normalizeUrl(isRecord(input) ? input.url : undefined)
      const requestedTitle = optionalText(isRecord(input) ? input.title : undefined, 'title', MAX_TITLE)
      const note = isRecord(input) ? optionalText(input.note, 'note', MAX_NOTE) : ''
      const tags = normalizeTags(isRecord(input) ? input.tags : undefined)
      const table = await articles()
      const now = new Date().toISOString()

      for (const [id, record] of table.entries()) {
        if (record.url !== url) continue
        const next = {
          ...record,
          title: requestedTitle !== '' ? requestedTitle : record.title,
          note: note !== '' ? note : record.note,
          tags: tags.length > 0 ? mergeTags(record.tags, tags) : record.tags,
        }
        const changed = next.title !== record.title
          || next.note !== record.note
          || next.tags.join('\u0000') !== record.tags.join('\u0000')
        if (!changed) return { item: record, updated: true, changed: false }
        next.updatedAt = now
        await table.put(id, next)
        store.onLocalChange?.()
        return { item: next, updated: true, changed: true }
      }

      const item = {
        id: newId(),
        url,
        title: requestedTitle !== '' ? requestedTitle : titleFromUrl(url),
        note,
        tags,
        savedAt: now,
        updatedAt: now,
      }
      await table.put(item.id, item)
      store.onLocalChange?.()
      return { item, updated: false, changed: true }
    },

    /**
     * Delete one stored article.
     * @param {string} id
     * @returns {Promise<{ removed: boolean }>}
     */
    async remove(id) {
      const key = requireText(id, 'id', 128)
      const table = await articles()
      const removed = await table.delete(key)
      if (removed) store.onLocalDelete?.(key)
      return { removed }
    },

    /**
     * Edit an existing article's title, note, and tags. Unlike `add`, a blank
     * note or tag list replaces the stored value, so a note can be cleared.
     * @param {string} id
     * @param {{ title?: unknown, note?: unknown, tags?: unknown }} input
     * @returns {Promise<{ item: any, updated: boolean, changed: boolean }>}
     */
    async update(id, input) {
      const key = requireText(id, 'id', 128)
      const table = await articles()
      const record = table.get(key)
      if (record === undefined) {
        throw new FavoriteError('favorites/not-found', '收藏夹中没有这条记录（可能已被删除）。')
      }
      const fields = isRecord(input) ? input : {}
      const title = fields.title === undefined ? '' : optionalText(fields.title, 'title', MAX_TITLE)
      const note = fields.note === undefined ? record.note : optionalText(fields.note, 'note', MAX_NOTE)
      const tags = fields.tags === undefined ? record.tags : normalizeTags(fields.tags)
      const next = {
        ...record,
        title: title !== '' ? title : record.title,
        note,
        tags,
      }
      const changed = next.title !== record.title
        || next.note !== record.note
        || next.tags.join('\u0000') !== record.tags.join('\u0000')
      if (!changed) return { item: record, updated: true, changed: false }
      next.updatedAt = new Date().toISOString()
      await table.put(key, next)
      store.onLocalChange?.()
      return { item: next, updated: true, changed: true }
    },
  }
  return store
}

/**
 * Run a store operation and turn its failure into a stable envelope.
 * @param {() => Promise<any>} operation
 */
async function attempt(operation) {
  try {
    return { ok: true, ...(await operation()) }
  } catch (error) {
    const code = error instanceof FavoriteError ? error.code : 'favorites/storage-error'
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, code, message }
  }
}

/** @param {any} item @param {number} [index] @returns {string} */
function describeItem(item, index) {
  const heading = index === undefined ? `《${item.title}》` : `${index}. 《${item.title}》`
  const lines = [heading, `   ${item.url}`]
  if (item.tags.length > 0) lines.push(`   标签：${item.tags.map(tag => `#${tag}`).join(' ')}`)
  if (item.note !== '') lines.push(`   备注：${item.note}`)
  return lines.join('\n')
}

/**
 * Human-readable sync status for the agent tool.
 * @param {any} state
 * @param {'status' | 'configure' | 'now'} action
 */
function describeSync(state, action) {
  const lines = []
  if (state.configured) {
    lines.push(`Git 同步${state.enabled ? '已启用' : '未启用'}：${state.repo}（分支 ${state.branch}）`)
  } else {
    lines.push('Git 同步尚未配置仓库地址。')
  }
  if (state.lastSyncAt) lines.push(`上次同步：${state.lastSyncAt}`)
  if (state.lastError) lines.push(`最近错误：${state.lastError}`)
  if (action === 'configure') lines.push('配置已保存。')
  if (action === 'now' && state.lastError === '') lines.push('同步完成。')
  return lines.join('\n')
}

/**
 * Register the model-facing tools. They share the same store as the panel.
 * @param {any} ctx
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createSyncManager>} sync
 */
function registerTools(ctx, store, sync) {
  ctx.inject(['tools'], (toolsCtx) => {
    toolsCtx.tools.register({
      name: 'favorite_add',
      description: '把一篇文章保存到用户的收藏夹（链接、标题、备注、标签）。当用户说“收藏这篇文章/这个链接”，或希望你记下看到的好文章时使用。同一个链接再次保存会更新标题、备注和标签。',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: '文章链接，必须是 http 或 https 地址。' },
          title: { type: 'string', description: '文章标题；省略时根据链接生成。' },
          note: { type: 'string', description: '为什么值得收藏，或一句话摘要。' },
          tags: { type: 'array', items: { type: 'string' }, description: '标签，例如 ["AI","设计"]。' },
        },
        required: ['url'],
      },
      output: {
        schema: {},
        render(_args, value) {
          if (value !== null && typeof value === 'object' && value.ok === true) {
            return [{ type: 'text', text: value.text }]
          }
          return [{ type: 'text', text: `收藏失败：${value?.message ?? '未知错误'}` }]
        },
      },
      async execute(args) {
        const result = await attempt(() => store.add(args))
        if (!result.ok) return result
        const { item, updated, changed } = result
        const status = !updated ? '已收藏' : changed ? '已更新收藏' : '已在收藏夹中'
        const lines = [
          `${status}：《${item.title}》`,
          item.url,
          `id：${item.id}`,
        ]
        if (item.tags.length > 0) lines.push(`标签：${item.tags.map(tag => `#${tag}`).join(' ')}`)
        if (item.note !== '') lines.push(`备注：${item.note}`)
        return { ok: true, text: lines.join('\n') }
      },
    })

    toolsCtx.tools.register({
      name: 'favorite_list',
      description: '列出收藏夹中已保存的文章，可按关键词搜索。用于用户问“我之前收藏过什么”“找一下收藏的某篇文章”时。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '可选关键词，匹配标题、链接、备注或标签。' },
          limit: { type: 'integer', description: '最多返回几篇，默认 20，最大 100。' },
        },
      },
      output: {
        schema: {},
        render(_args, value) {
          if (value !== null && typeof value === 'object' && value.ok === true) {
            return [{ type: 'text', text: value.text }]
          }
          return [{ type: 'text', text: `读取收藏夹失败：${value?.message ?? '未知错误'}` }]
        },
      },
      async execute(args) {
        const input = isRecord(args) ? args : {}
        const query = typeof input.query === 'string' ? input.query.trim() : ''
        const limit = Number.isInteger(input.limit) ? Math.min(Math.max(input.limit, 1), 100) : 20
        const result = await attempt(() => store.list())
        if (!result.ok) return result

        const term = query.toLowerCase()
        const matched = term === ''
          ? result.items
          : result.items.filter(item => [item.title, item.url, item.note, ...item.tags].join('\n').toLowerCase().includes(term))
        const shown = matched.slice(0, limit)
        if (shown.length === 0) {
          return {
            ok: true,
            text: term === ''
              ? '收藏夹里还没有文章。可以让用户把好文章发给你，用 favorite_add 保存。'
              : `收藏夹里没有匹配“${query}”的文章。`,
          }
        }
        const header = term === ''
          ? `收藏夹共 ${result.total} 篇文章${result.total > shown.length ? `（显示前 ${shown.length} 篇）` : ''}：`
          : `匹配“${query}”的文章 ${matched.length} 篇${matched.length > shown.length ? `（显示前 ${shown.length} 篇）` : ''}：`
        return {
          ok: true,
          text: [header, ...shown.map((item, index) => describeItem(item, index + 1))].join('\n\n'),
        }
      },
    })

    toolsCtx.tools.register({
      name: 'favorite_update',
      description: '编辑收藏夹中已有文章的标题、备注或标签，例如给收藏补一段笔记、感悟，或修改备注。按 id 或文章链接定位；传空字符串可清空备注，传空数组可清空标签。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '收藏记录的 id（favorite_list 返回）。与 url 二选一。' },
          url: { type: 'string', description: '文章链接。与 id 二选一。' },
          title: { type: 'string', description: '新标题；省略时保留原标题。' },
          note: { type: 'string', description: '新的备注/笔记；省略时保留原备注，传空字符串则清空。' },
          tags: { type: 'array', items: { type: 'string' }, description: '新的标签列表（会替换原标签）；省略时保留原标签。' },
        },
      },
      output: {
        schema: {},
        render(_args, value) {
          if (value !== null && typeof value === 'object' && value.ok === true) {
            return [{ type: 'text', text: value.text }]
          }
          return [{ type: 'text', text: `编辑失败：${value?.message ?? '未知错误'}` }]
        },
      },
      async execute(args) {
        const input = isRecord(args) ? args : {}
        const id = typeof input.id === 'string' && input.id.trim() !== '' ? input.id.trim() : undefined
        const url = typeof input.url === 'string' && input.url.trim() !== '' ? input.url.trim() : undefined
        if (id === undefined && url === undefined) {
          return { ok: false, code: 'favorites/invalid-input', message: '请提供要编辑收藏的 id 或 url。' }
        }
        const patch = {
          ...(typeof input.title === 'string' ? { title: input.title } : {}),
          ...(typeof input.note === 'string' ? { note: input.note } : {}),
          ...(Array.isArray(input.tags) ? { tags: input.tags } : {}),
        }
        if (Object.keys(patch).length === 0) {
          return { ok: false, code: 'favorites/invalid-input', message: '请至少提供 title、note 或 tags 中的一项。' }
        }
        const result = await attempt(async () => {
          if (id !== undefined) return store.update(id, patch)
          const record = await store.findByUrl(normalizeUrl(url))
          if (record === undefined) {
            throw new FavoriteError('favorites/not-found', '收藏夹中没有这个链接。')
          }
          return store.update(record.id, patch)
        })
        if (!result.ok) return result
        const { item, changed } = result
        if (!changed) return { ok: true, text: `没有改动：《${item.title}》` }
        const lines = [`已更新收藏：《${item.title}》`, item.url]
        if (item.tags.length > 0) lines.push(`标签：${item.tags.map(tag => `#${tag}`).join(' ')}`)
        lines.push(`备注：${item.note === '' ? '（已清空）' : item.note}`)
        return { ok: true, text: lines.join('\n') }
      },
    })

    toolsCtx.tools.register({
      name: 'favorite_remove',
      description: '从收藏夹中删除一篇文章。按 id 或文章链接定位；用户说“删掉收藏的某篇文章”时使用。',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: '收藏记录的 id（favorite_list 返回）。与 url 二选一。' },
          url: { type: 'string', description: '文章链接。与 id 二选一。' },
        },
      },
      output: {
        schema: {},
        render(_args, value) {
          if (value !== null && typeof value === 'object' && value.ok === true) {
            return [{ type: 'text', text: value.text }]
          }
          return [{ type: 'text', text: `删除失败：${value?.message ?? '未知错误'}` }]
        },
      },
      async execute(args) {
        const input = isRecord(args) ? args : {}
        const id = typeof input.id === 'string' && input.id.trim() !== '' ? input.id.trim() : undefined
        const url = typeof input.url === 'string' && input.url.trim() !== '' ? input.url.trim() : undefined
        if (id === undefined && url === undefined) {
          return { ok: false, code: 'favorites/invalid-input', message: '请提供要删除收藏的 id 或 url。' }
        }
        const result = await attempt(async () => {
          if (id !== undefined) return store.remove(id)
          const record = await store.findByUrl(normalizeUrl(url))
          if (record === undefined) {
            throw new FavoriteError('favorites/not-found', '收藏夹中没有这个链接。')
          }
          return store.remove(record.id)
        })
        if (!result.ok) return result
        return {
          ok: true,
          text: result.removed ? '已从收藏夹删除。' : '收藏夹中没有这条记录（可能已被删除）。',
        }
      },
    })

    toolsCtx.tools.register({
      name: 'favorite_sync',
      description: '查看、配置或立即执行收藏夹的 Git 同步。用户问“收藏夹同步了吗”“帮我开启收藏夹同步”“现在同步一下收藏夹”时使用。同步需要一个用户事先创建好的私有 Git 仓库；本机 git 需已配置好推送凭据。',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['status', 'configure', 'now'],
            description: 'status 查看状态（默认），configure 保存仓库配置，now 立即同步。',
          },
          repo: { type: 'string', description: 'Git 仓库地址（HTTPS 或 SSH），configure 时使用。' },
          branch: { type: 'string', description: '分支名，默认 main，configure 时使用。' },
          enabled: { type: 'boolean', description: '是否启用自动同步，configure 时使用。' },
        },
      },
      output: {
        schema: {},
        render(_args, value) {
          if (value !== null && typeof value === 'object' && value.ok === true) {
            return [{ type: 'text', text: value.text }]
          }
          return [{ type: 'text', text: `同步失败：${value?.message ?? '未知错误'}` }]
        },
      },
      async execute(args) {
        const input = isRecord(args) ? args : {}
        const action = input.action === 'configure' || input.action === 'now' ? input.action : 'status'
        try {
          if (action === 'configure') {
            const current = sync.status()
            await sync.saveConfig({
              enabled: typeof input.enabled === 'boolean' ? input.enabled : current.enabled,
              repo: typeof input.repo === 'string' ? input.repo : current.repo,
              branch: typeof input.branch === 'string' ? input.branch : current.branch,
              intervalMinutes: current.intervalMinutes,
            })
          }
          if (action === 'now') await sync.syncNow()
          return { ok: true, text: describeSync(sync.status(), action) }
        } catch (error) {
          return {
            ok: false,
            code: 'favorites/sync-error',
            message: error instanceof Error ? error.message : String(error),
          }
        }
      },
    })
  })
}

/* -------------------------------------------------------------------------- */
/* Remote methods                                                             */
/* -------------------------------------------------------------------------- */

/** @param {string} type @param {(value: unknown) => boolean} valid */
function codec(type, valid) {
  return {
    mode: 'strict',
    typeSymbol: `${PACKAGE}#favorites:${type}`,
    create: () => ({
      parse(value) {
        if (!valid(value)) throw new TypeError(`Invalid favorites ${type}.`)
        return value
      },
    }),
  }
}

/** @param {any} value @returns {boolean} */
function isErrorEnvelope(value) {
  return isRecord(value) && value.ok === false && typeof value.message === 'string'
}

/** @param {any} value @returns {boolean} */
function isArticle(value) {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.url === 'string'
    && typeof value.title === 'string'
    && typeof value.note === 'string'
    && Array.isArray(value.tags)
    && value.tags.every(tag => typeof tag === 'string')
    && typeof value.savedAt === 'string'
    && typeof value.updatedAt === 'string'
}

const addInputCodec = codec('add-input', value => isRecord(value)
  && typeof value.url === 'string'
  && (value.title === undefined || typeof value.title === 'string')
  && (value.note === undefined || typeof value.note === 'string')
  && (value.tags === undefined || (Array.isArray(value.tags) && value.tags.every(tag => typeof tag === 'string'))))

const editInputCodec = codec('edit-input', value => isRecord(value)
  && (value.title === undefined || typeof value.title === 'string')
  && (value.note === undefined || typeof value.note === 'string')
  && (value.tags === undefined || (Array.isArray(value.tags) && value.tags.every(tag => typeof tag === 'string'))))

const idCodec = codec('id', value => typeof value === 'string' && value.length > 0 && value.length <= 128)

const listResultCodec = codec('list-result', value => (
  isRecord(value) && value.ok === true && Array.isArray(value.items) && Number.isInteger(value.total)
) || isErrorEnvelope(value))

const addResultCodec = codec('add-result', value => (
  isRecord(value) && value.ok === true && isArticle(value.item)
    && typeof value.updated === 'boolean' && typeof value.changed === 'boolean'
) || isErrorEnvelope(value))

const removeResultCodec = codec('remove-result', value => (
  isRecord(value) && value.ok === true && typeof value.removed === 'boolean'
) || isErrorEnvelope(value))

const syncStateCodec = codec('sync-state', value => (
  isRecord(value) && value.ok === true
    && typeof value.enabled === 'boolean'
    && typeof value.repo === 'string'
    && typeof value.branch === 'string'
    && typeof value.configured === 'boolean'
    && typeof value.syncing === 'boolean'
    && (value.lastSyncAt === null || typeof value.lastSyncAt === 'string')
    && typeof value.lastError === 'string'
) || isErrorEnvelope(value))

const syncConfigInputCodec = codec('sync-config', value => isRecord(value)
  && typeof value.repo === 'string'
  && typeof value.branch === 'string'
  && typeof value.enabled === 'boolean')

/** @param {string} method @param {Array<[string, ReturnType<typeof codec>]>} parameters @param {ReturnType<typeof codec>} result */
function invocation(method, parameters, result) {
  return {
    id: `${PACKAGE}#${NAMESPACE}/${method}`,
    service: NAMESPACE,
    namespace: NAMESPACE,
    method,
    invocation: { kind: 'direct' },
    parameters: parameters.map(([name, parameterCodec]) => ({
      name,
      wire: name,
      source: 'json',
      codec: parameterCodec,
    })),
    result,
  }
}

const INVOCATIONS = [
  invocation('list', [], listResultCodec),
  invocation('add', [['input', addInputCodec]], addResultCodec),
  invocation('removeArticle', [['id', idCodec]], removeResultCodec),
  invocation('updateArticle', [['id', idCodec], ['input', editInputCodec]], addResultCodec),
  invocation('syncState', [], syncStateCodec),
  invocation('saveSyncConfig', [['input', syncConfigInputCodec]], syncStateCodec),
  invocation('syncNow', [], syncStateCodec),
]

/**
 * Expose the store to the Web Client.
 *
 * The Gateway resolves `descriptor.service` through `ctx.get()` and requires
 * that object to carry a visible `typertRemote` binding; a plain provided
 * object satisfies both without importing Typert's own package.
 * @param {any} ctx
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createSyncManager>} sync
 */
function registerRemote(ctx, store, sync) {
  ctx.inject(['typert'], (bridge) => {
    bridge.typert.register({
      package: PACKAGE,
      face: 'host',
      schemas: [],
      model: { services: [], events: [], objects: [] },
      invocations: INVOCATIONS,
    })

    const service = {
      list() {
        return attempt(() => store.list())
      },
      add(input) {
        return attempt(() => store.add(input))
      },
      removeArticle(id) {
        return attempt(() => store.remove(id))
      },

      updateArticle(id, input) {
        return attempt(() => store.update(id, input))
      },

      syncState() {
        return { ok: true, ...sync.status() }
      },

      async saveSyncConfig(input) {
        return attempt(async () => {
          await sync.saveConfig(input)
          return sync.status()
        })
      },

      async syncNow() {
        return attempt(async () => {
          await sync.syncNow()
          return sync.status()
        })
      },
    }
    Object.defineProperty(service, 'typertRemote', {
      value: Object.freeze({ service, serviceKey: NAMESPACE, namespace: NAMESPACE }),
      enumerable: false,
    })
    bridge.provide(NAMESPACE, service)
  })
}

/**
 * Activate the Host half.
 * @param {any} ctx
 */
export async function apply(ctx) {
  const store = createStore(ctx)
  const sync = createSyncManager({ ctx, store })
  await sync.start()
  ctx.effect(() => () => sync.stop(), 'favorites: git sync timers')
  registerTools(ctx, store, sync)
  registerRemote(ctx, store, sync)
}
