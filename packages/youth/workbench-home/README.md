---
description: "Youth AI studio home screen, interactive examples, project navigation, and draft prompts."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

English | [中文](README.zh.md)

## Summary

Youth AI studio gives blank sessions a dark blue home screen in Chinese or English. Try an interactive example for each of eighteen activities, start an editable draft, or open an existing session under **My projects**.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Web and Desktop load this package through the web-app bundle. On startup, if session creation is allowed and no session is open, the workbench uses the most recent available workspace. You can try examples before choosing a workspace.

In the expanded sidebar, **My projects** switches between **Examples** and the workspace browser, which lists your workspaces and sessions.

### Try an example

Choose an example in the sidebar and select **Run**, or select **Try example** in **All activities**. Choose **Expand preview** to enter full screen in a supported browser and **Exit full screen** to return. **Stop** closes the example and resets its controls.

The five categories cover coding, arts, study, games, and science and data. For example, students can program a Mars rover, turn the pages of a forest story, compare pizza fractions, follow a treasure map, or adjust a wave. The café and cat dialogues use preset responses, the school shop simulates checkout, and the rhythm example is silent. Practice text stays in the current example until it closes.

### Start a draft

**New project** and **All activities** open a gallery. Search by keyword, filter by category or use the star on a card to save an activity in this browser. Select **Create** to start with your own idea, or open a preview and choose a suggested edit or an example prompt. The workbench selects the matching agent preset for the current blank session, appends the prompt to any existing draft, and focuses the editor. Review the draft and send it when ready.

### Occupied slots

The sidebar uses `sidebar.brand.mark`, `sidebar.brand.name`, `sidebar.session.action`, and `sidebar.workbench`. The home screen uses `conversation.hero.frame` and `conversation.input.placeholder` and keeps the standard composer.

<a id="model-experience"></a>
## Model Experience

None, as examples run locally and choosing an activity only changes the preset and unsent draft.

#### KV Cache effect

None. This package does not build or send provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Adding a prompt requires a workspace and an editable blank session. If the selected preset is unavailable, the workbench shows an error and leaves the draft unchanged.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
