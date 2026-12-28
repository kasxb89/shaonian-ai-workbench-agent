---
description: "youth 包组提供少年 AI 工作台界面并管理工作区中的作品。"
kind: "package-group"
---

# youth/ — 少年 AI 工作台

[English](README.md) | 中文

## 概述

少年 AI 工作台为 Harness 浏览器界面提供创作首页、互动示例、草稿引导和作品库。接入发布服务器后，学生可以通过二维码分享作品并管理公开链接。智能体循环、工具和会话模型仍由各自所属的包组维护。

## 目录

- [包列表](#packages)
- [开发备注](#dev-note)

<a id="packages"></a>
## 包列表

[工作区子系统](../../docs/subsystems/workspace.zh.md)说明了 Host 如何将会话与项目目录和已发布的作品快照关联起来。

| 包 | 职责 |
|---|---|
| [`studio-generation`](studio-generation/README.zh.md) | 使用当前会话模型，根据一句话生成原创角色、场景、动作路线和音效 |
| [`workbench-home`](workbench-home/README.zh.md) | 顶栏导航、工作台首页、创作方向预览、创作步骤、可编辑草稿、作品库和「我的发布」 |
| [`workbench-works`](workbench-works/README.zh.md) | 管理本地作品、导入示例模板、发布作品快照和撤销发布的 Host 服务 |

<a id="dev-note"></a>
## 开发备注

无。
