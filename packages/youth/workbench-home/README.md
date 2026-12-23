---
description: "Youth AI Workbench direction cards, the workbench headline, and the brand mark on the blank session screen."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

English | [中文](README.zh.md)

## Summary

This package turns the blank session home into the Youth AI Workbench start screen. It fills the composer dock with twelve direction cards, replaces the hero headline with the workbench title, and replaces the hero mark with the workbench emblem. Choosing a card selects that direction's agent preset on the current blank session and seeds the matching opener into the composer; the card is presentation only and never sends a message itself.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

The shipped Web and Desktop compositions mount this package through the web-app bundle. No configuration is exposed: the direction roster is built in.

### Direction behavior

Each card maps one preset id and one opener. Choosing a card calls `agentPresets.select(sessionId, presetId)`, then writes the opener into the composer draft and focuses the editor. While the preset selection runs, every card is disabled. A selection failure shows the error line above the hint and re-enables the cards. The card grid renders only while the session is blank; once the first message leaves, the dock renders nothing.

### Occupied slots

The package occupies two hero slots and one composer dock slot: `conversation.hero.headline` as an additive layer, `conversation.hero.brand.mark` as a shadowing single occupant at priority `-1`, and `conversation.input.dock` as an additive list entry.

<a id="model-experience"></a>
## Model Experience

None, as the package contributes browser presentation only; the chosen preset, not this package, defines what reaches the model.

#### KV Cache effect

None; this package neither assembles nor sends a provider request.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- **Preset ids must exist** — each card names a shipped agent preset id; a composition that drops a preset shows the selection error instead of a card-specific fallback.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
