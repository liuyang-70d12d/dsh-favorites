window.__ModuleLoader__.load({
  id: '@local/favorites',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const PACKAGE = '@local/favorites'
    const NS = 'favorites'

    /* ------------------------------------------------------------------ */
    /* Remote descriptors (mirror of the Host half)                        */
    /* ------------------------------------------------------------------ */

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

    function isRecord(value) {
      return typeof value === 'object' && value !== null && !Array.isArray(value)
    }

    function isErrorEnvelope(value) {
      return isRecord(value) && value.ok === false && typeof value.message === 'string'
    }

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

    function invocation(method, parameters, result) {
      return {
        id: `${PACKAGE}#${NS}/${method}`,
        service: NS,
        namespace: NS,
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

    const DESCRIPTORS = [
      invocation('list', [], listResultCodec),
      invocation('add', [['input', addInputCodec]], addResultCodec),
      invocation('removeArticle', [['id', idCodec]], removeResultCodec),
      invocation('updateArticle', [['id', idCodec], ['input', editInputCodec]], addResultCodec),
      invocation('syncState', [], syncStateCodec),
      invocation('saveSyncConfig', [['input', syncConfigInputCodec]], syncStateCodec),
      invocation('syncNow', [], syncStateCodec),
    ]

    /* ------------------------------------------------------------------ */
    /* Copy                                                                */
    /* ------------------------------------------------------------------ */

    const DICTIONARIES = {
      zh: {
        trigger: '收藏夹',
        title: '收藏夹',
        close: '关闭',
        refresh: '刷新',
        search: '搜索标题、链接、备注或标签',
        add: '添加文章',
        urlLabel: '文章链接',
        urlPlaceholder: 'https://…',
        titleLabel: '标题（可选）',
        titlePlaceholder: '留空时用链接生成',
        noteLabel: '备注（可选）',
        notePlaceholder: '为什么值得收藏？',
        tagsLabel: '标签（可选）',
        tagsPlaceholder: '用空格或逗号分隔',
        save: '保存',
        saving: '保存中…',
        cancel: '取消',
        empty: '还没有收藏任何文章',
        emptyHint: '把看到的好文章链接粘贴进来，或直接对助手说“收藏这篇文章”。',
        emptySearch: '没有匹配的文章',
        emptySearchHint: '换个关键词再试试。',
        loading: '正在读取收藏夹…',
        refreshing: '刷新中…',
        error: '无法读取收藏夹',
        retry: '重试',
        copy: '复制链接',
        copied: '已复制',
        edit: '修改',
        noChanges: '没有改动',
        remove: '删除',
        confirmRemove: '确认删除',
        keep: '取消',
        removed: '已删除',
        saved: '已收藏',
        updated: '已更新收藏',
        already: '已在收藏夹中',
        removing: '删除中…',
        invalidUrl: '请填写以 http:// 或 https:// 开头的文章链接。',
        requestFailed: '操作失败，请重试。',
        unavailable: '收藏夹服务还没准备好，请稍后重试。',
        oneItem: '篇',
        articlesUnit: '篇',
        showing: '显示',
        localNote: '数据保存在本机',
        sync: '同步',
        syncTitle: 'Git 同步',
        syncLoading: '读取同步状态…',
        syncNotConfigured: '未配置仓库',
        syncEnabled: '已启用',
        syncDisabled: '未启用',
        syncing: '同步中…',
        syncLast: '上次同步',
        syncError: '同步失败',
        syncRepo: '仓库地址',
        syncRepoPlaceholder: 'git@github.com:you/dsh-favorites-data.git',
        syncBranch: '分支',
        syncEnable: '启用自动同步',
        syncHint: '请先在 Git 服务商创建私有仓库，并确保本机 git 已配置推送凭据。数据以每篇文章一个 JSON 文件提交，删除会以 tombstone 记录。',
        syncSave: '保存',
        syncSaveRun: '保存并同步',
        syncNow: '立即同步',
        syncSaved: '同步配置已保存',
        syncDone: '同步完成',
      },
      en: {
        trigger: 'Favorites',
        title: 'Favorites',
        close: 'Close',
        refresh: 'Refresh',
        search: 'Search title, link, note, or tag',
        add: 'Add article',
        urlLabel: 'Article link',
        urlPlaceholder: 'https://…',
        titleLabel: 'Title (optional)',
        titlePlaceholder: 'Leave blank to derive from the link',
        noteLabel: 'Note (optional)',
        notePlaceholder: 'Why is it worth keeping?',
        tagsLabel: 'Tags (optional)',
        tagsPlaceholder: 'Separate with spaces or commas',
        save: 'Save',
        saving: 'Saving…',
        cancel: 'Cancel',
        empty: 'Nothing saved yet',
        emptyHint: 'Paste a link you want to keep, or ask the assistant to save an article.',
        emptySearch: 'No matching articles',
        emptySearchHint: 'Try another keyword.',
        loading: 'Reading favorites…',
        refreshing: 'Refreshing…',
        error: 'Could not read favorites',
        retry: 'Retry',
        copy: 'Copy link',
        copied: 'Copied',
        edit: 'Edit',
        noChanges: 'No changes',
        remove: 'Delete',
        confirmRemove: 'Confirm delete',
        keep: 'Cancel',
        removed: 'Deleted',
        saved: 'Saved',
        updated: 'Updated',
        already: 'Already saved',
        removing: 'Deleting…',
        invalidUrl: 'Enter a link starting with http:// or https://.',
        requestFailed: 'Something went wrong. Try again.',
        unavailable: 'The favorites service is not ready yet. Try again shortly.',
        oneItem: 'item',
        articlesUnit: 'items',
        showing: 'Showing',
        localNote: 'stored on this machine',
        sync: 'Sync',
        syncTitle: 'Git sync',
        syncLoading: 'Reading sync status…',
        syncNotConfigured: 'No repository configured',
        syncEnabled: 'Enabled',
        syncDisabled: 'Disabled',
        syncing: 'Syncing…',
        syncLast: 'Last sync',
        syncError: 'Sync failed',
        syncRepo: 'Repository URL',
        syncRepoPlaceholder: 'git@github.com:you/dsh-favorites-data.git',
        syncBranch: 'Branch',
        syncEnable: 'Enable automatic sync',
        syncHint: 'Create a private repository first and make sure this machine can push to it. Each article is one JSON file; deletions are recorded as tombstones.',
        syncSave: 'Save',
        syncSaveRun: 'Save and sync',
        syncNow: 'Sync now',
        syncSaved: 'Sync settings saved',
        syncDone: 'Sync complete',
      },
    }

    const CSS = `
.fav-trigger{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap}
.fav-trigger:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.fav-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.fav-trigger[data-open="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.fav-trigger svg{flex:none}
.fav-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}
.fav-backdrop{position:fixed;inset:0;z-index:80;display:flex;align-items:flex-start;justify-content:center;padding:56px 16px 24px;background:rgba(15,23,42,.34);pointer-events:auto}
.fav-panel{display:flex;flex-direction:column;width:min(720px,100%);max-height:calc(100vh - 96px);overflow:hidden;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;box-shadow:0 18px 48px rgba(15,23,42,.24);font-size:13px}
.fav-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 12px}
.fav-title{display:flex;align-items:baseline;gap:8px;min-width:0}
.fav-title strong{font-size:16px;font-weight:600;line-height:1.3}
.fav-count{color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.fav-head-actions{display:flex;align-items:center;gap:2px;flex:none}
.fav-close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.fav-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.fav-toolbar{display:flex;align-items:center;gap:8px;padding:0 20px 12px}
.fav-sync{display:flex;flex-direction:column;gap:8px;margin:0 20px 12px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.fav-sync-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.fav-sync-head strong{font-size:13px;font-weight:600}
.fav-sync-status{max-width:62%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:11px}
.fav-sync-branch{flex:0 0 140px}
.fav-check{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer}
.fav-check input{accent-color:var(--dsw-alias-brand-primary);margin:0}
.fav-sync-hint{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}
.fav-sync-error{color:var(--dsw-alias-state-error-primary);font-size:12px;overflow-wrap:anywhere}
.fav-sync-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
.fav-search{flex:1 1 auto;min-width:0}
.fav-input,.fav-textarea{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:7px 10px;font:inherit;font-size:13px;line-height:1.4}
.fav-input::placeholder,.fav-textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.75}
.fav-input:focus,.fav-textarea:focus{outline:none;border-color:var(--dsw-alias-brand-primary)}
.fav-textarea{min-height:64px;resize:vertical}
.fav-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:8px;border:1px solid transparent;font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap}
.fav-primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.fav-primary:hover{opacity:.88}
.fav-primary:disabled{opacity:.5;cursor:default}
.fav-secondary{border-color:var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary)}
.fav-secondary:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.fav-form{display:flex;flex-direction:column;gap:10px;margin:0 20px 12px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.fav-form-row{display:flex;gap:10px}
.fav-form-row>*{flex:1 1 0;min-width:0}
.fav-field{display:flex;flex-direction:column;gap:5px}
.fav-field-label{color:var(--dsw-alias-label-secondary);font-size:12px}
.fav-form-actions{display:flex;justify-content:flex-end;gap:8px}
.fav-error{margin:0 20px 12px;padding:9px 12px;border-radius:8px;border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.fav-form-error{margin:0}
.fav-notice{margin:0 20px 12px;color:var(--dsw-alias-state-success-primary);font-size:12px}
.fav-notice-error{color:var(--dsw-alias-state-error-primary)}
.fav-list{flex:1 1 auto;overflow-y:auto;overscroll-behavior:contain;padding:0 20px 8px;display:flex;flex-direction:column;gap:10px}
.fav-item{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.fav-item-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.fav-item-title{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600;line-height:1.4;text-decoration:none;overflow-wrap:anywhere}
.fav-item-title:hover{color:var(--dsw-alias-brand-primary);text-decoration:underline}
.fav-item-host{flex:none;max-width:36%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:11px}
.fav-item-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}
.fav-tags{display:flex;flex-wrap:wrap;gap:6px}
.fav-tag{padding:1px 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6}
.fav-item-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:2px}
.fav-item-date{color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}
.fav-item-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:4px}
.fav-edit{display:flex;flex-direction:column;gap:8px;margin-top:2px;padding-top:10px;border-top:1px dashed var(--dsw-alias-border-l1)}
.fav-link-btn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:3px 6px;border-radius:6px;cursor:pointer}
.fav-link-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.fav-link-btn:disabled{opacity:.55;cursor:default}
.fav-danger:hover{color:var(--dsw-alias-state-error-primary)}
.fav-confirm{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.fav-confirm:hover{opacity:.88;background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.fav-empty{display:flex;flex-direction:column;align-items:center;gap:6px;padding:44px 16px;text-align:center;color:var(--dsw-alias-label-secondary)}
.fav-empty strong{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600}
.fav-empty span{font-size:12px;line-height:1.5;max-width:420px}
.fav-empty-add{margin-top:8px}
.fav-loading{padding:32px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px}
.fav-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 20px 14px;border-top:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11px}
@media (max-width:560px){
  .fav-backdrop{padding:16px}
  .fav-panel{max-height:calc(100vh - 32px)}
  .fav-form-row{flex-direction:column}
  .fav-head,.fav-toolbar,.fav-list,.fav-foot{padding-left:14px;padding-right:14px}
  .fav-form,.fav-error,.fav-notice{margin-left:14px;margin-right:14px}
}
`

    /* ------------------------------------------------------------------ */
    /* Shared store                                                        */
    /* ------------------------------------------------------------------ */

    const store = {
      items: [],
      total: 0,
      loaded: false,
      loading: false,
      error: '',
      open: false,
      listeners: new Set(),
      set(patch) {
        Object.assign(this, patch)
        for (const listener of [...this.listeners]) listener()
      },
      subscribe(listener) {
        this.listeners.add(listener)
        return () => {
          this.listeners.delete(listener)
        }
      },
    }

    function useStore() {
      const [, setVersion] = React.useState(0)
      React.useEffect(() => store.subscribe(() => setVersion(version => version + 1)), [])
      return store
    }

    let translate = key => key
    let remote = null
    let readyPromise = Promise.resolve(false)
    let refreshing = null
    let mountError = ''
    /** Bumped by every local mutation so an older list response cannot overwrite it. */
    let dataRevision = 0

    function messageOf(error) {
      if (error instanceof Error && error.message !== '') return error.message
      if (typeof error === 'string' && error !== '') return error
      return translate('requestFailed')
    }

    function countText(total) {
      return `${total} ${translate(total === 1 ? 'oneItem' : 'articlesUnit')}`
    }

    function isValidHttpUrl(value) {
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch {
        return false
      }
    }

    function splitTags(text) {
      return text.split(/[,，;；\s]+/).map(tag => tag.trim()).filter(Boolean)
    }

    async function callRemote(method, ...args) {
      const ok = await readyPromise
      if (!ok || remote === null) {
        const detail = mountError === '' ? '' : `（${mountError}）`
        throw new Error(translate('unavailable') + detail)
      }
      const result = await remote[method](...args)
      if (result === null || result === undefined || result.ok !== true) {
        throw new Error(result?.error?.message ?? translate('requestFailed'))
      }
      const payload = result.value
      if (payload === null || typeof payload !== 'object' || payload.ok !== true) {
        throw new Error(payload?.message ?? translate('requestFailed'))
      }
      return payload
    }

    async function refresh(force = false) {
      if (refreshing !== null) {
        if (!force) return refreshing
        await refreshing.catch(() => {})
      }
      const startedAt = dataRevision
      store.set({ loading: true, error: '' })
      refreshing = (async () => {
        try {
          const payload = await callRemote('list')
          if (dataRevision === startedAt) {
            store.set({ items: payload.items, total: payload.total, loaded: true, loading: false })
          } else {
            // A mutation landed while this list was in flight; its newer state wins.
            store.set({ loading: false })
          }
        } catch (error) {
          store.set({ loading: false, error: messageOf(error) })
        } finally {
          refreshing = null
        }
      })()
      return refreshing
    }

    function ensureLoaded() {
      if (!store.loaded && !store.loading) return refresh()
      return Promise.resolve()
    }

    function openPanel() {
      store.set({ open: true })
      void refresh()
    }

    function closePanel() {
      store.set({ open: false })
    }

    function togglePanel() {
      if (store.open) closePanel()
      else openPanel()
    }

    async function saveArticle(draft) {
      const payload = await callRemote('add', {
        url: draft.url.trim(),
        title: draft.title.trim() === '' ? undefined : draft.title.trim(),
        note: draft.note.trim(),
        tags: splitTags(draft.tags),
      })
      dataRevision += 1
      const items = [payload.item, ...store.items.filter(item => item.id !== payload.item.id)]
        .sort((left, right) => String(right.savedAt).localeCompare(String(left.savedAt)))
      store.set({ items, total: payload.updated ? store.total : store.total + 1, loaded: true })
      return payload
    }

    async function updateSavedArticle(id, draft) {
      const payload = await callRemote('updateArticle', id, {
        title: draft.title.trim() === '' ? undefined : draft.title.trim(),
        note: draft.note.trim(),
        tags: splitTags(draft.tags),
      })
      dataRevision += 1
      const items = store.items.map(item => item.id === payload.item.id ? payload.item : item)
      store.set({ items })
      return payload
    }

    async function removeArticle(id) {
      const payload = await callRemote('removeArticle', id)
      dataRevision += 1
      const items = store.items.filter(item => item.id !== id)
      store.set({ items, total: payload.removed ? Math.max(0, store.total - 1) : store.total })
      return payload
    }

    function matchesQuery(item, query) {
      const term = query.trim().toLowerCase()
      if (term === '') return true
      return [item.title, item.url, item.note, ...item.tags]
        .join('\n')
        .toLowerCase()
        .includes(term)
    }

    function hostOf(url) {
      try {
        return new URL(url).hostname.replace(/^www\./, '')
      } catch {
        return ''
      }
    }

    function formatDate(iso) {
      try {
        const date = new Date(iso)
        if (Number.isNaN(date.getTime())) return String(iso).slice(0, 10)
        return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
      } catch {
        return String(iso).slice(0, 10)
      }
    }

    function formatDateTime(iso) {
      try {
        const date = new Date(iso)
        if (Number.isNaN(date.getTime())) return String(iso)
        return new Intl.DateTimeFormat(undefined, {
          month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        }).format(date)
      } catch {
        return String(iso)
      }
    }

    async function copyText(text) {
      if (navigator.clipboard !== undefined && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(text)
          return
        } catch {
          // Fall through to the textarea fallback.
        }
      }
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.top = '-1000px'
      area.style.opacity = '0'
      document.body.append(area)
      try {
        area.select()
        const copied = document.execCommand('copy')
        if (!copied) throw new Error(translate('requestFailed'))
      } finally {
        area.remove()
      }
    }

    /* ------------------------------------------------------------------ */
    /* Icons                                                               */
    /* ------------------------------------------------------------------ */

    function BookmarkIcon(size) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', {
        d: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1Z',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round',
      }))
    }

    function CloseIcon() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', {
        d: 'M6 6l12 12M18 6 6 18', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round',
      }))
    }

    function RefreshIcon() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', {
        d: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    function CloudIcon() {
      return h('svg', {
        width: 16, height: 16, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', {
        d: 'M7 18h10a4 4 0 0 0 .4-7.98A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18Z',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    /* ------------------------------------------------------------------ */
    /* Components                                                          */
    /* ------------------------------------------------------------------ */

    function Trigger(props) {
      const state = useStore()
      const compact = props.useMediaQuery('(max-width: 720px)')
      React.useEffect(() => {
        void ensureLoaded()
      }, [])
      const count = state.loaded ? state.total : 0
      const label = count > 0 ? `${translate('trigger')} (${count})` : translate('trigger')
      return h('button', {
        type: 'button',
        className: 'fav-trigger',
        'data-open': state.open ? 'true' : 'false',
        title: translate('trigger'),
        'aria-label': label,
        'aria-expanded': state.open,
        onClick: togglePanel,
      }, BookmarkIcon(15), compact ? null : h('span', null, translate('trigger')),
      count > 0 ? h('span', { className: 'fav-badge' }, count > 99 ? '99+' : String(count)) : null)
    }

    function Panel(props) {
      const state = useStore()
      const DocumentPortal = props.useDocumentPortal()
      const panelRef = React.useRef(null)
      const returnFocusRef = React.useRef(null)
      const searchRef = React.useRef(null)
      const urlRef = React.useRef(null)
      const editNoteRef = React.useRef(null)
      const savingRef = React.useRef(false)
      const editSavingRef = React.useRef(false)
      const syncBusyRef = React.useRef(false)
      const [query, setQuery] = React.useState('')
      const [adding, setAdding] = React.useState(false)
      const [saving, setSaving] = React.useState(false)
      const [formError, setFormError] = React.useState('')
      const [notice, setNotice] = React.useState(null)
      const [draft, setDraft] = React.useState({ url: '', title: '', note: '', tags: '' })
      const [confirmId, setConfirmId] = React.useState('')
      const [armedId, setArmedId] = React.useState('')
      const [removingId, setRemovingId] = React.useState('')
      const [copiedId, setCopiedId] = React.useState('')
      const [editingId, setEditingId] = React.useState('')
      const [editDraft, setEditDraft] = React.useState({ title: '', note: '', tags: '' })
      const [editError, setEditError] = React.useState('')
      const [editSaving, setEditSaving] = React.useState(false)
      const [syncOpen, setSyncOpen] = React.useState(false)
      const [syncInfo, setSyncInfo] = React.useState(null)
      const [syncDraft, setSyncDraft] = React.useState({ repo: '', branch: 'main', enabled: false })
      const [syncError, setSyncError] = React.useState('')
      const [syncBusy, setSyncBusy] = React.useState(false)

      const showNotice = (text, kind = 'success') => setNotice({ text, kind })

      React.useEffect(() => {
        if (state.open) return undefined
        setQuery('')
        setAdding(false)
        setSaving(false)
        savingRef.current = false
        setFormError('')
        setNotice(null)
        setDraft({ url: '', title: '', note: '', tags: '' })
        setConfirmId('')
        setArmedId('')
        setRemovingId('')
        setCopiedId('')
        setEditingId('')
        setEditError('')
        setEditDraft({ title: '', note: '', tags: '' })
        editSavingRef.current = false
        setEditSaving(false)
        setSyncOpen(false)
        setSyncError('')
        syncBusyRef.current = false
        setSyncBusy(false)
        return undefined
      }, [state.open])

      React.useEffect(() => {
        if (!state.open) return undefined
        returnFocusRef.current = document.activeElement
        const timer = setTimeout(() => searchRef.current?.focus(), 30)
        return () => clearTimeout(timer)
      }, [state.open])

      React.useEffect(() => {
        if (!state.open) {
          const target = returnFocusRef.current
          returnFocusRef.current = null
          if (target instanceof HTMLElement && document.contains(target)) target.focus()
        }
        return undefined
      }, [state.open])

      React.useEffect(() => {
        if (!state.open) return undefined
        const previous = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        return () => {
          document.body.style.overflow = previous
        }
      }, [state.open])

      React.useEffect(() => {
        if (!adding) return undefined
        const timer = setTimeout(() => urlRef.current?.focus(), 30)
        return () => clearTimeout(timer)
      }, [adding])

      React.useEffect(() => {
        if (editingId === '') return undefined
        const timer = setTimeout(() => editNoteRef.current?.focus(), 30)
        return () => clearTimeout(timer)
      }, [editingId])

      React.useEffect(() => {
        if (!state.open) return undefined
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            if (event.isComposing) return
            if (editingId !== '') {
              setEditingId('')
              setEditError('')
            } else if (adding) setAdding(false)
            else closePanel()
            return
          }
          if (event.key !== 'Tab') return
          const panel = panelRef.current
          if (panel === null) return
          const focusables = [...panel.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )]
          if (focusables.length === 0) return
          const first = focusables[0]
          const last = focusables[focusables.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
      }, [state.open, adding, editingId])

      React.useEffect(() => {
        if (confirmId === '') {
          setArmedId('')
          return undefined
        }
        const timer = setTimeout(() => setArmedId(confirmId), 350)
        return () => clearTimeout(timer)
      }, [confirmId])

      React.useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 2600)
        return () => clearTimeout(timer)
      }, [notice])

      React.useEffect(() => {
        if (copiedId === '') return undefined
        const timer = setTimeout(() => setCopiedId(''), 2000)
        return () => clearTimeout(timer)
      }, [copiedId])

      if (!state.open) return null

      const visible = state.items.filter(item => matchesQuery(item, query))
      const startAdding = () => {
        setAdding(true)
        setFormError('')
      }
      const cancelAdding = () => {
        setAdding(false)
        setFormError('')
        setDraft({ url: '', title: '', note: '', tags: '' })
      }

      const submit = async event => {
        event.preventDefault()
        if (savingRef.current) return
        const url = draft.url.trim()
        if (!isValidHttpUrl(url)) {
          setFormError(translate('invalidUrl'))
          return
        }
        savingRef.current = true
        setSaving(true)
        setFormError('')
        try {
          const payload = await saveArticle(draft)
          setDraft({ url: '', title: '', note: '', tags: '' })
          setAdding(false)
          setQuery('')
          showNotice(!payload.updated ? translate('saved') : payload.changed ? translate('updated') : translate('already'))
        } catch (error) {
          setFormError(messageOf(error))
        } finally {
          savingRef.current = false
          setSaving(false)
        }
      }

      const remove = async id => {
        if (removingId !== '' || armedId !== id) return
        setRemovingId(id)
        try {
          const payload = await removeArticle(id)
          showNotice(payload.removed ? translate('removed') : translate('requestFailed'), payload.removed ? 'success' : 'error')
        } catch (error) {
          showNotice(messageOf(error), 'error')
        } finally {
          setRemovingId('')
          setConfirmId('')
        }
      }

      const copy = async id => {
        const item = state.items.find(candidate => candidate.id === id)
        if (item === undefined) return
        try {
          await copyText(item.url)
          setCopiedId(id)
        } catch (error) {
          showNotice(messageOf(error), 'error')
        }
      }

      const applySyncState = payload => {
        setSyncInfo(payload)
        setSyncDraft({ repo: payload.repo, branch: payload.branch, enabled: payload.enabled })
      }

      const loadSync = async () => {
        try {
          applySyncState(await callRemote('syncState'))
          setSyncError('')
        } catch (error) {
          setSyncError(messageOf(error))
        }
      }

      const toggleSync = () => {
        const next = !syncOpen
        setSyncOpen(next)
        if (next) void loadSync()
      }

      const persistSync = async runNow => {
        if (syncBusyRef.current) return
        syncBusyRef.current = true
        setSyncBusy(true)
        setSyncError('')
        try {
          let payload = await callRemote('saveSyncConfig', {
            repo: syncDraft.repo.trim(),
            branch: syncDraft.branch.trim() === '' ? 'main' : syncDraft.branch.trim(),
            enabled: syncDraft.enabled,
          })
          applySyncState(payload)
          if (runNow && payload.configured) {
            payload = await callRemote('syncNow')
            applySyncState(payload)
            dataRevision += 1
            await refresh(true)
          }
          showNotice(translate('syncSaved'))
        } catch (error) {
          setSyncError(messageOf(error))
        } finally {
          syncBusyRef.current = false
          setSyncBusy(false)
        }
      }

      const runSyncNow = async () => {
        if (syncBusyRef.current) return
        syncBusyRef.current = true
        setSyncBusy(true)
        setSyncError('')
        try {
          const payload = await callRemote('syncNow')
          applySyncState(payload)
          dataRevision += 1
          await refresh(true)
          showNotice(translate('syncDone'))
        } catch (error) {
          setSyncError(messageOf(error))
        } finally {
          syncBusyRef.current = false
          setSyncBusy(false)
        }
      }

      const startEditing = item => {
        setAdding(false)
        setFormError('')
        setConfirmId('')
        setEditingId(item.id)
        setEditDraft({ title: item.title, note: item.note, tags: item.tags.join(', ') })
        setEditError('')
      }

      const cancelEditing = () => {
        setEditingId('')
        setEditError('')
        setEditDraft({ title: '', note: '', tags: '' })
      }

      const saveEditing = async event => {
        event.preventDefault()
        if (editingId === '' || editSavingRef.current) return
        editSavingRef.current = true
        setEditSaving(true)
        setEditError('')
        try {
          const payload = await updateSavedArticle(editingId, editDraft)
          setEditingId('')
          showNotice(payload.changed ? translate('updated') : translate('noChanges'))
        } catch (error) {
          setEditError(messageOf(error))
        } finally {
          editSavingRef.current = false
          setEditSaving(false)
        }
      }

      const syncStatusText = syncInfo === null
        ? translate('syncLoading')
        : !syncInfo.configured
          ? translate('syncNotConfigured')
          : syncInfo.syncing
            ? translate('syncing')
            : syncInfo.lastError !== ''
              ? `${translate('syncError')}: ${syncInfo.lastError}`
              : syncInfo.lastSyncAt !== null
                ? `${translate('syncLast')} ${formatDateTime(syncInfo.lastSyncAt)}`
                : syncInfo.enabled ? translate('syncEnabled') : translate('syncDisabled')

      const header = h('div', { className: 'fav-head' },
        h('div', { className: 'fav-title' },
          h('strong', { id: 'favorites-title' }, translate('title')),
          state.loaded ? h('span', { className: 'fav-count' }, countText(state.total)) : null),
        h('div', { className: 'fav-head-actions' },
          h('button', {
            type: 'button',
            className: 'fav-close',
            title: translate('sync'),
            'aria-label': translate('sync'),
            'aria-pressed': syncOpen,
            onClick: toggleSync,
          }, CloudIcon()),
          h('button', {
            type: 'button',
            className: 'fav-close',
            title: translate('refresh'),
            'aria-label': translate('refresh'),
            onClick: () => void refresh(),
          }, RefreshIcon()),
          h('button', {
            type: 'button', className: 'fav-close', title: translate('close'), 'aria-label': translate('close'),
            onClick: closePanel,
          }, CloseIcon())))

      const toolbar = h('div', { className: 'fav-toolbar' },
        h('input', {
          ref: searchRef,
          className: 'fav-input fav-search',
          type: 'search',
          value: query,
          placeholder: translate('search'),
          'aria-label': translate('search'),
          onChange: event => setQuery(event.target.value),
        }),
        h('button', {
          type: 'button',
          className: 'fav-btn fav-primary',
          onClick: adding ? cancelAdding : startAdding,
          'aria-expanded': adding,
        }, adding ? translate('cancel') : translate('add')))

      const syncSection = syncOpen ? h('div', { className: 'fav-sync' },
        h('div', { className: 'fav-sync-head' },
          h('strong', null, translate('syncTitle')),
          h('span', { className: 'fav-sync-status' }, syncStatusText)),
        h('div', { className: 'fav-form-row' },
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('syncRepo')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: syncDraft.repo,
              placeholder: translate('syncRepoPlaceholder'),
              onChange: event => setSyncDraft({ ...syncDraft, repo: event.target.value }),
            })),
          h('label', { className: 'fav-field fav-sync-branch' },
            h('span', { className: 'fav-field-label' }, translate('syncBranch')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: syncDraft.branch,
              onChange: event => setSyncDraft({ ...syncDraft, branch: event.target.value }),
            }))),
        h('label', { className: 'fav-check' },
          h('input', {
            type: 'checkbox',
            checked: syncDraft.enabled,
            onChange: event => setSyncDraft({ ...syncDraft, enabled: event.target.checked }),
          }),
          translate('syncEnable')),
        h('div', { className: 'fav-sync-hint' }, translate('syncHint')),
        syncError === '' ? null : h('div', { className: 'fav-sync-error', role: 'alert' }, syncError),
        h('div', { className: 'fav-sync-actions' },
          h('button', {
            type: 'button', className: 'fav-btn fav-secondary', disabled: syncBusy,
            onClick: () => void persistSync(false),
          }, translate('syncSave')),
          h('button', {
            type: 'button', className: 'fav-btn fav-primary', disabled: syncBusy,
            onClick: () => void persistSync(true),
          }, syncBusy ? translate('syncing') : translate('syncSaveRun')),
          h('button', {
            type: 'button', className: 'fav-btn fav-secondary',
            disabled: syncBusy || syncInfo?.configured !== true,
            onClick: () => void runSyncNow(),
          }, translate('syncNow')))) : null

      const form = adding ? h('form', { className: 'fav-form', onSubmit: submit, noValidate: true },
        h('label', { className: 'fav-field' },
          h('span', { className: 'fav-field-label' }, translate('urlLabel')),
          h('input', {
            ref: urlRef,
            className: 'fav-input',
            type: 'url',
            value: draft.url,
            placeholder: translate('urlPlaceholder'),
            onChange: event => setDraft({ ...draft, url: event.target.value }),
          })),
        h('div', { className: 'fav-form-row' },
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('titleLabel')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: draft.title,
              placeholder: translate('titlePlaceholder'),
              onChange: event => setDraft({ ...draft, title: event.target.value }),
            })),
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('tagsLabel')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: draft.tags,
              placeholder: translate('tagsPlaceholder'),
              onChange: event => setDraft({ ...draft, tags: event.target.value }),
            }))),
        h('label', { className: 'fav-field' },
          h('span', { className: 'fav-field-label' }, translate('noteLabel')),
          h('textarea', {
            className: 'fav-textarea',
            value: draft.note,
            placeholder: translate('notePlaceholder'),
            onChange: event => setDraft({ ...draft, note: event.target.value }),
          })),
        formError === '' ? null : h('div', { className: 'fav-error fav-form-error' }, formError),
        h('div', { className: 'fav-form-actions' },
          h('button', { type: 'button', className: 'fav-btn fav-secondary', onClick: cancelAdding }, translate('cancel')),
          h('button', { type: 'submit', className: 'fav-btn fav-primary', disabled: saving },
            saving ? translate('saving') : translate('save')))) : null

      const error = state.error === '' ? null : h('div', { className: 'fav-error', role: 'alert' },
        h('span', null, `${translate('error')}: ${state.error}`),
        h('button', { type: 'button', className: 'fav-link-btn', onClick: () => void refresh() }, translate('retry')))

      const noticeRow = notice === null ? null : h('div', {
        className: `fav-notice${notice.kind === 'error' ? ' fav-notice-error' : ''}`,
        role: notice.kind === 'error' ? 'alert' : 'status',
      }, notice.text)

      const rows = visible.map(item => {
        const editing = editingId === item.id
        const head = h('div', { className: 'fav-item-head' },
          h('a', {
            className: 'fav-item-title',
            href: item.url,
            target: '_blank',
            rel: 'noreferrer noopener',
            title: item.url,
          }, item.title),
          h('span', { className: 'fav-item-host' }, hostOf(item.url)))

        const editForm = editing ? h('form', { className: 'fav-edit', onSubmit: saveEditing, noValidate: true },
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('titleLabel')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: editDraft.title,
              placeholder: translate('titlePlaceholder'),
              onChange: event => setEditDraft({ ...editDraft, title: event.target.value }),
            })),
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('noteLabel')),
            h('textarea', {
              ref: editNoteRef,
              className: 'fav-textarea',
              value: editDraft.note,
              placeholder: translate('notePlaceholder'),
              onChange: event => setEditDraft({ ...editDraft, note: event.target.value }),
            })),
          h('label', { className: 'fav-field' },
            h('span', { className: 'fav-field-label' }, translate('tagsLabel')),
            h('input', {
              className: 'fav-input',
              type: 'text',
              value: editDraft.tags,
              placeholder: translate('tagsPlaceholder'),
              onChange: event => setEditDraft({ ...editDraft, tags: event.target.value }),
            })),
          editError === '' ? null : h('div', { className: 'fav-error fav-form-error' }, editError),
          h('div', { className: 'fav-form-actions' },
            h('button', { type: 'button', className: 'fav-btn fav-secondary', onClick: cancelEditing }, translate('cancel')),
            h('button', { type: 'submit', className: 'fav-btn fav-primary', disabled: editSaving },
              editSaving ? translate('saving') : translate('save')))) : null

        return h('article', { className: 'fav-item', key: item.id },
          head,
          editing ? editForm : [
            item.note === '' ? null : h('p', { className: 'fav-item-note', key: 'note' }, item.note),
            item.tags.length === 0 ? null : h('div', { className: 'fav-tags', key: 'tags' },
              item.tags.map(tag => h('span', { className: 'fav-tag', key: tag }, tag))),
            h('div', { className: 'fav-item-foot', key: 'foot' },
              h('span', { className: 'fav-item-date' }, formatDate(item.savedAt)),
              h('div', { className: 'fav-item-actions' },
                h('button', {
                  type: 'button', className: 'fav-link-btn', onClick: () => void copy(item.id),
                }, copiedId === item.id ? translate('copied') : translate('copy')),
                h('button', {
                  type: 'button',
                  className: 'fav-link-btn',
                  onClick: () => startEditing(item),
                }, translate('edit')),
                confirmId === item.id
                  ? h('button', {
                    key: 'confirm',
                    type: 'button',
                    className: 'fav-link-btn fav-confirm',
                    disabled: armedId !== item.id || removingId !== '',
                    onClick: () => void remove(item.id),
                  }, removingId === item.id ? translate('removing') : translate('confirmRemove'))
                  : h('button', {
                    key: 'delete',
                    type: 'button',
                    className: 'fav-link-btn fav-danger',
                    onClick: () => setConfirmId(item.id),
                  }, translate('remove')),
                confirmId === item.id
                  ? h('button', {
                    key: 'cancel',
                    type: 'button',
                    className: 'fav-link-btn',
                    onClick: () => setConfirmId(''),
                  }, translate('keep'))
                  : null)),
          ])
      })

      const rowsView = h('div', { className: 'fav-list' }, rows)
      const list = state.loading && !state.loaded
        ? h('div', { className: 'fav-loading' }, translate('loading'))
        : visible.length === 0
          ? (state.error === ''
            ? h('div', { className: 'fav-empty' },
              BookmarkIcon(28),
              h('strong', null, query.trim() === '' ? translate('empty') : translate('emptySearch')),
              h('span', null, query.trim() === '' ? translate('emptyHint') : translate('emptySearchHint')),
              query.trim() === ''
                ? h('button', { type: 'button', className: 'fav-btn fav-primary fav-empty-add', onClick: startAdding }, translate('add'))
                : null)
            : null)
          : rowsView

      const overlay = h('div', {
        className: 'fav-backdrop',
        onMouseDown: event => {
          if (event.target === event.currentTarget) closePanel()
        },
      }, h('div', {
        className: 'fav-panel',
        ref: panelRef,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'favorites-title',
      }, header, toolbar, syncSection, form, error, noticeRow, list,
      h('div', { className: 'fav-foot' },
        h('span', null, state.loading && state.loaded
          ? translate('refreshing')
          : !state.loaded
            ? '…'
            : state.items.length < state.total
              ? `${translate('showing')} ${state.items.length}/${countText(state.total)}`
              : countText(state.total)),
        h('span', null, translate('localNote')))))

      return h(DocumentPortal, null, overlay)
    }

    /* ------------------------------------------------------------------ */
    /* Plugin                                                              */
    /* ------------------------------------------------------------------ */

    return {
      inject: ['slots', 'remote', 'locale', 'typert'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('favorites', {
          zh: DICTIONARIES.zh,
          en: DICTIONARIES.en,
        }), 'favorites: locale')
        translate = ctx.locale.bind('favorites')

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'favorites'
          style.textContent = CSS
          document.head.append(style)
          return () => style.remove()
        }, 'favorites: styles')

        readyPromise = (async () => {
          const contribution = { package: PACKAGE, descriptors: DESCRIPTORS }
          const key = `remote.${NS}`
          const lookup = () => ctx.get(key) ?? ctx.get(key, false) ?? null
          try {
            await ctx.remote.$mount(contribution)
          } catch (error) {
            mountError = messageOf(error)
            console.error('[favorites] remote mount failed', error)
            // An HMR reload can still be unwinding the previous mount; retry
            // once before giving up, then accept an already-live namespace.
            await new Promise(resolve => setTimeout(resolve, 400))
            try {
              await ctx.remote.$mount(contribution)
            } catch (retryError) {
              mountError = messageOf(retryError)
              console.error('[favorites] remote mount retry failed', retryError)
            }
          }
          remote = lookup()
          for (let attempt = 0; remote === null && attempt < 10; attempt += 1) {
            await new Promise(resolve => setTimeout(resolve, 50))
            remote = lookup()
          }
          if (remote === null && mountError === '') mountError = 'namespace not found'
          return remote !== null
        })()

        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'favorites',
          order: 2,
        }, Trigger))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'favorites',
          order: 60,
        }, Panel))
      },
    }
  },
})
