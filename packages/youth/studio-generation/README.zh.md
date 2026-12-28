---
description: "在少年 AI 工作台用一句创意描述生成原创角色、背景、动作和音效。"
kind: "package-reference"
---

# @deepseek-ai/dsh-studio-generation

[English](README.md) | 中文

## 概述

孩子描述一次想法，就能一起得到原创角色、背景、动作路线和音效，也可以只重新生成其中一项。Host 使用当前会话选定的模型。[工作台客户端](../workbench-home/README.zh.md)在本地绘制画面、合成音效。

## 目录

- [使用本包](#use-this-package)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

加载该服务和依赖的 `agents`、`sessions`、`llm`，通过 Typert Remote 调用 `studioGeneration.generate({ sessionId, prompt, kind, language }, signal)`。访问权限按会话检查。可以选择 `all`、`image`、`scene`、`path` 或 `audio`，名称语言可以选中文（`zh`）或英文（`en`）。创意描述最多 300 字，请勿填写个人信息。

结果中包含 `model` 和 `parts`。每项素材都有类别 `kind`、简短名称 `name` 和内容 `source`。Host 将[逐行绘图指令](src/shapes.ts)转为通过校验的静态 SVG，省略格式错误的装饰图层。绘图采用静态 SVG，角色画布为 512 × 512，背景透明。场景铺满 1024 × 640 画布。动作采用 JSON 数组，包含 2 至 128 个坐标对，取值范围为 0 至 100。音效采用 JSON 数组，最多包含 24 个声部，每项依次指定波形、开始时间和时长（毫秒）、起止频率（赫兹）和增益。音效最长三秒。模型响应结束后会返回通过校验的素材，缺少的项目可以单独重做。生成操作不会改动作品文件或已发布的作品。

每个会话同时只能生成一次。Host 默认同时最多执行 4 次（`maxConcurrent`），最近一分钟内最多发起 12 次（`requestsPerMinute`），单次超时 90 秒（`timeoutMs`）。取消信号会传给模型提供方，延迟结束的请求在停止前仍占用名额。远程失败时返回 `studio-generation/failed` 和供界面翻译的[原因](src/types.ts)。

<a id="model-experience"></a>
## 模型体验

### 创意工坊请求

#### 模型看到的内容

[系统提示](src/parts.ts)规定儿童安全要求、素材格式、名称语言和请求的类别。唯一的用户消息是去除首尾空白的创意描述，请求不含对话历史、文件、工具或麦克风录音。Host 在发送前将完整配置、系统提示和消息记录到会话日志事件 `workbench/studio-llm-request`，并等待会话存储检查点完成。请求用途为 `studio-generation`。

#### 令牌影响

每次生成单独调用一次模型，提供方可能收费。Host 选择模型支持的最低思考强度。输出上限取 `maxTokens`（默认 6,144）与适配器默认输出上限（如有）中的较小值。

#### KV Cache effect

生成操作不改变对话历史。辅助请求能否复用缓存取决于模型提供方。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- 文本模型设计矢量图形、动作坐标和合成音效参数。生成质量取决于模型遵守格式的能力。响应中断时会报错。格式异常的素材会被剔除，不会自动重试。本地检查只能识别部分敏感内容和联系方式，分享作品前请先检查预览。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

[服务测试](tests/generation.host.spec.ts)在真实 LLM 运行时使用记录请求的适配器。[解析测试](tests/parts.host.spec.ts)覆盖整套素材、异常数据和各项限制。请让 Host 的 [SVG 检查](src/svg.ts)与客户端独立的绘制检查保持一致。

</details>
