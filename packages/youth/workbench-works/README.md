---
description: "Host works gallery service for the Youth AI Workbench: lists works, imports editable starter examples, renames and removes works."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-works

English | [中文](README.zh.md)

## Summary

`ctx.workbenchWorks` serves the `workbenchWorks` Remote namespace for the Youth AI Workbench. It resolves the Session's workspace root through `ctx.workspaceFiles.scopeOf`: `list` returns one entry per folder directly under `作品/` that holds an `index.html`, with the page title, cover image, modification time and file count; `rename` moves a work folder and rewrites its page title; `delete` removes the folder with its contents; and `importExample` writes a shipped starter page to `示例/<example>/index.html` when no copy exists yet. The service only touches files under the Session workspace and adds no Session event or model input.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The web-app bundle enables the `workbench-works` row. The Youth AI Workbench browser client mounts the `workbenchWorks` namespace and calls `list({ sessionId })`, `rename({ sessionId, folder, name })`, `delete({ sessionId, folder })` and `importExample({ sessionId, example })`; every call names its Session as the access resource and resolves the workspace root for that Session.

`list` skips entries that are not folders or lack an `index.html` and sorts works by latest modification time, newest first. A work title is the decoded text of the page's first `<title>` element within the first 32 KiB, falling back to the folder name. The cover is the first image file whose name starts with `cover`, `preview`, `screenshot`, `thumb` or `thumbnail`, otherwise the first image by name; recognized extensions are `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg` and `.avif`. The file count includes only files directly inside the work folder.

`rename` trims the proposed name, accepts 1 to 32 characters without `/ \ : * ? " < > |` or control characters, and rejects a name another work folder already uses with `workbench-works/name-taken`; a change of letter case alone is allowed. When the page is at most 1 MiB and has a `<title>`, the first title is replaced with the escaped new name. `delete` removes the work folder recursively. `importExample` accepts only the shipped example ids and leaves an existing `示例/<example>/index.html` unchanged, so edits to a starter copy survive later imports.

Every method fails with `workbench-works/no-workspace` when the Session has no workspace root, `workbench-works/not-found` when the work folder is missing or not a direct child folder, `workbench-works/invalid-name` for a refused name, `workbench-works/name-taken` for a duplicate, `workbench-works/unknown-example` for an unshipped example id, and `workbench-works/io-failed` with the failed operation name for other filesystem failures.

<a id="model-experience"></a>
## Model Experience

None, as the service only lists, renames, deletes and writes workspace files for the browser presentation; the chosen agent preset, not this package, defines what reaches the model.

#### KV Cache effect

None. This package does not build or send provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Only direct child folders of `作品/` with an `index.html` at their root appear; nested or differently named entry pages are ignored. Cover detection is a filename heuristic, and `rename` rewrites only the first `<title>` of a page at or below 1 MiB. A rename or delete that races a running agent turn can fail with an I/O error. Examples are written only when absent, so a changed shipped starter never replaces an existing copy.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

`tests/service.host.spec.ts` covers listing, title decoding and cover choice, renaming with title rewrite and refusals, deletion and example import against a temporary workspace with a stubbed `workspaceFiles.scopeOf`.

</details>
