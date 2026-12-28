---
description: "The youth package group provides the Youth AI studio interface and manages workspace projects."
kind: "package-group"
---

# youth/ — Youth AI Workbench

English | [中文](README.zh.md)

## Summary

Youth AI studio adds a home screen, interactive examples, guided drafts and a project library to the Harness browser interface. With a publishing server, students can share projects by QR code and manage their public links. The agent loop, tools and session model stay in their owning groups.

## Table of Contents

- [Packages](#packages)
- [Dev Note](#dev-note)

<a id="packages"></a>
## Packages

The [workspace subsystem](../../docs/subsystems/workspace.md) documents how the Host associates a session with its project directory and published snapshots.

| Package | Role |
|---|---|
| [`studio-generation`](studio-generation/README.md) | Creates original artwork, motion paths and sound effects from a short prompt using the selected session model |
| [`workbench-home`](workbench-home/README.md) | Top navigation, workbench home, activity previews, creation steps, editable drafts, the project library and My publications |
| [`workbench-works`](workbench-works/README.md) | Host service for managing local projects, importing starter examples, publishing snapshots and withdrawing them |

<a id="dev-note"></a>
## Dev Note

None.
