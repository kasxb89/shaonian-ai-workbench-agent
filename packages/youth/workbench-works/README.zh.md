---
description: "管理少年 AI 工作台的作品，导入可编辑的示例，发布或撤销静态作品副本。"
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-works

[English](README.md) | 中文

## 概述

学生可以管理当前工作区的作品，也可以导入可编辑的示例。配置好 Host 后，学生可以发布作品的静态副本并取得公开链接。线上副本可独立更新或撤销，不影响本地文件。

## 目录

- [使用本包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

web-app bundle 启用了 `workbench-works` 一行。`ctx.workbenchWorks` 提供 `workbenchWorks` Remote 命名空间。每次调用都把会话声明为访问资源，并通过 `ctx.workspaceFiles.scopeOf` 解析该会话的工作区。

### 本地作品

浏览器客户端调用 `list({ sessionId })`、`rename({ sessionId, folder, name })`、`delete({ sessionId, folder })` 和 `importExample({ sessionId, example })`。

`list` 跳过非文件夹或缺少 `index.html` 的条目，并按最后修改时间从新到旧排序。作品标题取页面首个 `<title>` 元素在前 32 KiB 内解码后的文本，没有时退回文件夹名。只有明确命名的图片才能作为备用封面，例如 `cover.png`、`preview-1.jpg` 或 `封面图.webp`。文件数只统计作品文件夹直接包含的文件。

`previewFile({ sessionId, folder, path })` 读取作品的 `index.html`、本地脚本、样式表或图片，供作品列表生成预览。单个文件最大为 2 MiB。主机会排除链接、作品目录以外的路径和未通过静态资源检查的文件。无法读取时返回 `workbench-works/preview-failed`。此操作不会联系发布服务器。

`rename` 会去掉名称首尾空白，只接受 1 到 32 个字符且不能含 `/ \ : * ? " < > |` 或控制字符；与已有作品重名时以 `workbench-works/name-taken` 拒绝，仅改变字母大小写则允许。页面不超过 1 MiB 且含 `<title>` 时，会用转义后的新名称替换第一个标题。`delete` 递归删除作品文件夹。`importExample` 只接受内置示例 id，并保留已存在的 `示例/<example>/index.html`，所以学生对示例副本的修改不会被后续导入覆盖。

会话没有工作区根目录时，各方法以 `workbench-works/no-workspace` 失败。本地操作中，作品文件夹不存在或不是直接子文件夹时为 `workbench-works/not-found`，名称被拒绝时为 `workbench-works/invalid-name`，重名时为 `workbench-works/name-taken`，示例 id 未知时为 `workbench-works/unknown-example`，其他文件系统失败为 `workbench-works/io-failed`，并带失败的操作名。

`saveStudio({ sessionId, folder, html, original? })` 将带工坊标记、最大 2 MiB 的页面写入 `作品/<folder>/index.html`。省略 `original` 时仅可新建文件夹。更新时主机会在文件锁内比对原始内容，拒绝覆盖其他改动，再以原子方式替换入口文件。相邻素材保持不变。重命名工坊页面时同样支持 2 MiB，并同步更新带 `data-studio-title` 的主标题。保存不会触发发布。

### 发布作品

默认关闭发布功能。请按[服务器与 Host 配置说明](../../../deploy/workbench-publisher/README.zh.md)同时设置 `publishOrigin` 和 `publishTokenFile`。配置无效或无法读取令牌文件时，服务加载失败。Host 只在启动时读取一次令牌。请求超时参数 `publishTimeoutMs` 默认为 45,000 毫秒。

配置后，打开「我的作品」或「我的发布」会从 `publishOrigin` 获取工作区的发布列表。确认发布时才会上传文件夹名称、标题和静态文件。独立服务器将它们存入 SQLite，任何拿到链接的人都能访问。浏览器在本地生成二维码。如果要让链接失效，请先撤销发布，再清空两项设置并重启 Host。仅断开 Host 连接会保留公开副本。

`publish({ sessionId, folder })` 收集 `作品/<folder>/` 下的静态文件，包括页面没有引用的受支持文件和子文件夹中的资源。作品根目录必须有非空的 `index.html`。Host 跳过以点开头的文件和目录、依赖目录、常见构建配置和不支持的文件类型。[文件检查](src/publish-files.ts)会拒绝符号链接、有硬链接的资源、冲突路径和能识别的密钥格式。默认最多允许 300 个文件（`publishMaxFiles`），文件内容合计不超过 20 MiB（`publishMaxBytes`）。

Host 对机器名和工作区绝对路径计算哈希，以此确定服务器上的发布列表。在同一工作区再次发布同名文件夹会替换原地址的快照。Host 核对返回的元数据，向公开链接发送匿名 `HEAD` 请求，收到状态为 `200` 的 HTML 响应才确认成功。若 `workbench-works/publish-failed` 报告 `unverified`，服务器可能已经保存了变更，请先刷新列表再决定是否重试。

`publications({ sessionId })` 按发布时间从新到旧返回作品，包括本地文件夹已移动或已删除的作品。`unpublish({ sessionId, id })` 撤销当前工作区的一份线上快照并保留本地文件。

<a id="model-experience"></a>
## 模型体验

无。本地作品操作和发布操作均不新增会话事件，也不改变模型输入。

#### KV Cache effect

无。本包不组装或发送模型请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- 只显示 `作品/` 的直接子文件夹且根目录要有 `index.html`；嵌套目录或其他入口文件名不会被识别。封面识别基于文件名启发式规则，`rename` 只改写不超过 1 MiB 页面的第一个 `<title>`。重命名或删除与正在运行的智能体回合冲突时可能出现 I/O 失败。示例只在缺失时写入，因此内置模板更新不会替换已有副本。
- 移动工作区或修改 Host 机器名会切换发布列表。请提前在原工作区撤销旧链接。自动检查无法识别所有密钥和个人信息，发布前请检查全部文件。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

`tests/service.host.spec.ts` 通过临时工作区和桩实现的 `workspaceFiles.scopeOf` 覆盖列表、标题解码与封面选择、带标题改写的重命名及拒绝情况、删除和示例导入。

</details>
