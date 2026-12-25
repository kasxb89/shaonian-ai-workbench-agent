---
description: "少年 AI 工作台的作品陈列馆 Host 服务：列出作品、导入可改造的示例模板、重命名和删除作品。"
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-works

[English](README.md) | 中文

## 概述

`ctx.workbenchWorks` 为少年 AI 工作台提供 `workbenchWorks` Remote 命名空间。它通过 `ctx.workspaceFiles.scopeOf` 解析会话的工作区根目录：`list` 为 `作品/` 下每个包含 `index.html` 的直接子文件夹返回一项，带页面标题、封面图、修改时间和文件数；`rename` 移动作品文件夹并改写页面标题；`delete` 连同内容删除文件夹；`importExample` 在副本不存在时把内置示例页写入 `示例/<example>/index.html`。本服务只读写会话工作区内的文件，不新增会话事件，也不改变模型输入。

## 目录

- [使用本包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

web-app bundle 启用了 `workbench-works` 一行。少年 AI 工作台浏览器客户端挂载 `workbenchWorks` 命名空间并调用 `list({ sessionId })`、`rename({ sessionId, folder, name })`、`delete({ sessionId, folder })` 和 `importExample({ sessionId, example })`；每次调用都把会话声明为访问资源，并按该会话解析工作区根目录。

`list` 跳过非文件夹或缺少 `index.html` 的条目，并按最后修改时间从新到旧排序。作品标题取页面首个 `<title>` 元素在前 32 KiB 内解码后的文本，没有时退回文件夹名。封面优先取文件名以 `cover`、`preview`、`screenshot`、`thumb` 或 `thumbnail` 开头的第一张图片，否则按名称取第一张图片；识别的扩展名有 `.png`、`.jpg`、`.jpeg`、`.webp`、`.gif`、`.svg` 和 `.avif`。文件数只统计作品文件夹直接包含的文件。

`rename` 会去掉名称首尾空白，只接受 1 到 32 个字符且不能含 `/ \ : * ? " < > |` 或控制字符；与已有作品重名时以 `workbench-works/name-taken` 拒绝，仅改变字母大小写则允许。页面不超过 1 MiB 且含 `<title>` 时，会用转义后的新名称替换第一个标题。`delete` 递归删除作品文件夹。`importExample` 只接受内置示例 id，并保留已存在的 `示例/<example>/index.html`，所以学生对示例副本的修改不会被后续导入覆盖。

会话没有工作区根目录时，各方法以 `workbench-works/no-workspace` 失败；作品文件夹不存在或不是直接子文件夹时为 `workbench-works/not-found`；名称被拒绝时为 `workbench-works/invalid-name`；重名时为 `workbench-works/name-taken`；示例 id 未知时为 `workbench-works/unknown-example`；其他文件系统失败为 `workbench-works/io-failed`，并带失败的操作名。

<a id="model-experience"></a>
## 模型体验

无。本服务只为浏览器展示列出、重命名、删除和写入工作区文件，模型能看到什么由所选智能体预设决定，而不是本包。

#### KV Cache effect

无。本包不组装或发送模型请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- 只显示 `作品/` 的直接子文件夹且根目录要有 `index.html`；嵌套目录或其他入口文件名不会被识别。封面识别基于文件名启发式规则，`rename` 只改写不超过 1 MiB 页面的第一个 `<title>`。重命名或删除与正在运行的智能体回合冲突时可能出现 I/O 失败。示例只在缺失时写入，因此内置模板更新不会替换已有副本。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

`tests/service.host.spec.ts` 通过临时工作区和桩实现的 `workspaceFiles.scopeOf` 覆盖列表、标题解码与封面选择、带标题改写的重命名及拒绝情况、删除和示例导入。

</details>
