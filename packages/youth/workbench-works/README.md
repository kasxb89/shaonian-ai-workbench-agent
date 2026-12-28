---
description: "Manage Youth AI Workbench projects, import editable examples and publish or withdraw static copies."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-works

English | [中文](README.zh.md)

## Summary

Students can manage projects in the current workspace and import editable examples. A configured Host can publish a static copy of a project and return a public link. Students can update or withdraw that copy independently of the local files.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The web-app bundle enables the `workbench-works` row. `ctx.workbenchWorks` serves the `workbenchWorks` Remote namespace. Every call names its Session as the access resource and resolves that Session’s workspace through `ctx.workspaceFiles.scopeOf`.

### Local projects

The browser client calls `list({ sessionId })`, `rename({ sessionId, folder, name })`, `delete({ sessionId, folder })` and `importExample({ sessionId, example })`.

`list` skips entries that are not folders or lack an `index.html` and sorts works by latest modification time, newest first. A work title is the decoded text of the page's first `<title>` element within the first 32 KiB, falling back to the folder name. Only named covers such as `cover.png`, `preview-1.jpg` or `封面图.webp` qualify as fallback images. The file count includes only files directly inside the work folder.

`previewFile({ sessionId, folder, path })` reads the project's `index.html` or a local script, stylesheet or image for the gallery. Each file must be at most 2 MiB. The Host excludes links, paths outside the project and files excluded by the static asset checks. An unavailable file returns `workbench-works/preview-failed`. This operation does not contact the publishing server.

`rename` trims the proposed name, accepts 1 to 32 characters without `/ \ : * ? " < > |` or control characters, and rejects a name another work folder already uses with `workbench-works/name-taken`; a change of letter case alone is allowed. When the page is at most 1 MiB and has a `<title>`, the first title is replaced with the escaped new name. `delete` removes the work folder recursively. `importExample` accepts only the shipped example ids and leaves an existing `示例/<example>/index.html` unchanged, so edits to a starter copy survive later imports.

Every method fails with `workbench-works/no-workspace` when the Session has no workspace root. Local operations report `workbench-works/not-found` for a missing or indirect work folder, `workbench-works/invalid-name` for a refused name, `workbench-works/name-taken` for a duplicate, `workbench-works/unknown-example` for an unshipped example id, and `workbench-works/io-failed` with the failed operation name for other filesystem failures.

`saveStudio({ sessionId, folder, html, original? })` writes one marked Studio page up to 2 MiB to `作品/<folder>/index.html`. Omit `original` to create a new folder. For updates, the Host compares the original bytes under a lock and rejects stale edits before replacing the entry atomically. This leaves sibling assets untouched. Renaming a Studio page supports the same 2 MiB limit and also updates the heading marked with `data-studio-title`. Saving does not publish.

### Publishing

Publishing is disabled by default. Follow the [server and Host setup](../../../deploy/workbench-publisher/README.md) to set `publishOrigin` and `publishTokenFile` together. Invalid settings or an unreadable token file prevent the service from loading. The Host reads the token once at startup. The request timeout `publishTimeoutMs` defaults to 45,000 ms.

When configured, opening My projects or My publications requests the workspace list from `publishOrigin`. Only confirming publication sends the folder name, title and static files. The dedicated server stores them in SQLite and serves them to anyone with the link. The browser generates the QR code locally. Withdraw works before clearing both settings and restarting the Host if you want the links to stop working. Disconnecting the Host alone leaves public copies available.

`publish({ sessionId, folder })` collects static files under `作品/<folder>/`, including supported files in subfolders even if the page never uses them. It requires a nonempty `index.html` at the root. The Host skips dotfiles, dependency directories, common build settings and unsupported extensions. [File checks](src/publish-files.ts) reject symbolic links, hard-linked assets, conflicting paths and recognizable key patterns. The default limits are 300 files (`publishMaxFiles`) and 20 MiB of file content (`publishMaxBytes`).

The Host hashes its machine name and absolute workspace path to select the server list. Publishing the same folder there replaces its snapshot at the same URL. The Host checks the returned metadata and requests the public URL with an anonymous `HEAD`. Success requires a `200` HTML response. If `workbench-works/publish-failed` reports `unverified`, refresh the list before retrying because the server may have committed the change.

`publications({ sessionId })` returns the latest publications first, including those whose local folders have moved or disappeared. `unpublish({ sessionId, id })` withdraws a snapshot in this workspace and preserves local files.

<a id="model-experience"></a>
## Model Experience

None, as local project actions and publishing add no Session events or model input.

#### KV Cache effect

None. This package does not build or send provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Only direct child folders of `作品/` with an `index.html` at their root appear; nested or differently named entry pages are ignored. Cover detection is a filename heuristic, and `rename` rewrites only the first `<title>` of a page at or below 1 MiB. A rename or delete that races a running agent turn can fail with an I/O error. Examples are written only when absent, so a changed shipped starter never replaces an existing copy.
- Moving the workspace or changing the Host machine name changes the publication list. Withdraw old links from the original workspace first. Review all files before publishing. Automated checks cannot identify every secret or personal detail.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

`tests/service.host.spec.ts` covers listing, title decoding and cover choice, renaming with title rewrite and refusals, deletion and example import against a temporary workspace with a stubbed `workspaceFiles.scopeOf`.

</details>
