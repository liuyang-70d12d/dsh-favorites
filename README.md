# dsh-favorites

A personal reading list for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness): save good articles, add notes and thoughts, and find them again when you need them.

- A bookmark button beside the composer opens the **收藏夹 / Favorites** panel.
- Add an article with its link, title, note, and tags; edit any saved article later to add notes or change its tags.
- Search, copy the link, open the original, or delete an entry.
- Optionally sync the collection across machines through a private Git repository.
- Ask the assistant to save, edit, or sync articles with the `favorite_add`, `favorite_list`, `favorite_update`, `favorite_remove`, and `favorite_sync` tools.
- Data is stored locally in the profile's storage domain; disabling the plugin keeps the saved articles.

## Install

1. Clone this repository:

   ```sh
   git clone https://github.com/liuyang-70d12d/dsh-favorites.git
   ```

2. In DeepSeek Harness, open **Plugins** → **Add plugin** and choose the cloned folder. You can also install it directly by its git spec:

   ```text
   git+https://github.com/liuyang-70d12d/dsh-favorites.git
   ```

3. Refresh the Web page once so the client half loads.

The bundle package is `@local/favorites`; it inserts one row with id `favorites`.

## Usage

- In a chat, click the bookmark button at the left of the composer tool row. The panel lists everything you saved.
- **添加文章** adds by `http(s)` link. The link is normalized: the fragment and a trailing slash are dropped, so `…/post`, `…/post/`, and `…/post#part-2` are one record. Saving an existing link again updates its title/note and adds new tags.
- **修改** on a row opens an inline editor for the title, note, and tags. A blank note or tag list clears the stored value.
- Delete asks for confirmation; the buttons are hidden while an edit form is open.

## Agent tools

| Tool | Purpose |
|---|---|
| `favorite_add` | Save an article by URL; an existing URL is updated. |
| `favorite_list` | List or search saved articles. |
| `favorite_update` | Edit the title, note, or tags of a saved article by id or URL. |
| `favorite_remove` | Delete a saved article by id or URL. |
| `favorite_sync` | Inspect, configure, or run Git sync (`status` / `configure` / `now`). |

## Where the data lives

One JSON record per article under the profile's storage domain (`<profile storage root>/favorites/articles/`). Saving, editing, and deleting are durable and survive plugin reloads.

## Git sync

Sync across machines through a private Git repository you own. The plugin keeps the live data local and mirrors it into a clone of that repository.

1. Create a **private** empty repository, for example `dsh-favorites-data`.
2. Make sure this machine can push to it (`git clone` / `git push` works, with a credential helper or SSH key).
3. Open the Favorites panel, click the cloud icon, enter the repository URL and branch, tick **启用自动同步**, then **保存并同步**. You can also ask the assistant: “开启收藏夹 Git 同步，仓库是 git@github.com:you/dsh-favorites-data.git”.

### What the repository contains

```text
articles/<id>.json     one article per file
tombstones.json        { "tombstones": { "<id>": "<deletedAt>" } }
```

Each sync fetches the branch, merges it into the live data, exports the merged state, commits, and pushes. Merging is per article by `updatedAt` (newer wins). Deletions are written as tombstones so another device cannot resurrect a deleted article. Tombstones older than 365 days are pruned.

### Notes and limits

- Automatic sync runs three seconds after plugin activation, every `intervalMinutes` (default 10), and about four seconds after a local change.
- The plugin uses the system `git` and its credential helper. Do not put a token in the repository URL unless you accept that it is stored in `~/.dsh/favorites-sync.json`.
- Concurrent edits of the **same** article on two offline machines resolve to the newer `updatedAt`; the older note/tag change is lost.
- The plugin resets its working clone to the remote branch on every sync and manages every file under `articles/` and `tombstones.json`. Do not keep unrelated files in that repository.
- Sync state lives in `~/.dsh/favorites-sync.json` and `~/.dsh/favorites-sync-state.json`; the clone is `~/.dsh/favorites-git`.

## Limitations

- The panel is available inside a chat session; the agent tools are always available.
- The panel shows at most the 500 newest articles, and search covers only those loaded rows.
- No full-text copy is stored: only the link, title, note, tags, and timestamps.
- Tags are capped at 8 per article.

## Development

The plugin is plain ESM and needs no build step. `index.js` is the Host half (storage domain, agent tools, Remote methods); `client.js` is the browser module (composer button and panel); `locale/*.json` holds the plugin title and description.

## License

MIT — see [LICENSE](LICENSE).
