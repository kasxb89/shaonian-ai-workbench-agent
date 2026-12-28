---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-27-studio-generation

[English](2026-12-27-studio-generation.md) | 中文

## 概述

在创意工坊生成素材前记录所选模型、系统指令和用户创意描述。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-27-studio-generation
baseline: false
changes:
  - root: "event:workbench/studio-llm-request"
    previous: null
    after: "8741240c1c4165ae8127c07c395cc47469553047d501f7b221912b5f6667b3c9"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

新增普通事件 workbench/studio-llm-request，历史记录不变。没有这条事件的会话保持原有行为。已发送的模型输入需要通过这条事件还原。旧版读取器遇到未知的必需事件时会在恢复或写入会话前拒绝读取，保留完整日志。

<a id="verification"></a>
## 验证

生成服务测试覆盖请求内容、发送顺序、取消操作和日志写入失败。JSONL 当前事件准入的五项测试均通过，包括拒绝未知事件且不截断日志。

<a id="dev-note"></a>
## 开发备注

无。
