---
description: "空白会话页上的少年 AI 工作台创作方向卡片、工作台标题与品牌徽标。"
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

[English](README.md) | 中文

## 概述

本包把空白会话首页变成少年 AI 工作台的开始页：在输入框停靠区放入十二张创作方向卡片，把首页标题替换为工作台标题，把首页徽标替换为工作台徽标。选择一张卡片会在当前空白会话上选中该方向的 agent preset，并把对应的开场白写入输入框；卡片本身只做呈现，不会发送消息。

## 目录

- [使用本包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

随产品提供的 Web 与 Desktop 组合已通过 web-app bundle 挂载本包。没有对外配置项：方向清单是内置的。

### 方向行为

每张卡片对应一个 preset id 和一段开场白。选择卡片时先调用 `agentPresets.select(sessionId, presetId)`，再把开场白写入输入框并聚焦编辑器。选择进行中全部卡片禁用；选择失败时在提示上方显示错误行并恢复卡片。卡片只在会话空白时渲染；第一条消息发出后停靠区不渲染任何内容。

### 占用的插槽

本包占用两个首页插槽和一个输入框停靠区插槽：`conversation.hero.headline` 作为叠加层，`conversation.hero.brand.mark` 作为优先级 `-1` 的遮蔽单例，`conversation.input.dock` 作为叠加列表项。

<a id="model-experience"></a>
## 模型体验

无，因为本包只提供浏览器呈现；进入模型的内容由被选中的 preset 定义，而非本包。

#### KV Cache effect

无；本包既不组装也不发送模型请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **preset id 必须存在** — 每张卡片写死了随产品提供的 agent preset id；删掉某个 preset 的组合会显示选择失败错误，而不是卡片级回退。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>
