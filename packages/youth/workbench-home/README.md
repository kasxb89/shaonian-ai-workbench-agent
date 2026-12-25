---
description: "Youth AI studio home screen, interactive examples, project navigation, and draft prompts."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

English | [中文](README.zh.md)

## Summary

Youth AI studio gives blank sessions a dark blue home screen in Chinese or English. Try an interactive example for each of eighteen activities, start an editable draft with step-by-step creation cards, or open the works gallery and existing sessions under **My projects**.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Web and Desktop load this package through the web-app bundle. On startup, if session creation is allowed and no session is open, the workbench uses the most recent available workspace. You can try examples before choosing a workspace.

In the expanded sidebar, **My projects** opens the works view: **Works** lists the folders under the current workspace's `作品/` directory with a title, cover, time and file count, and **Chats** shows the workspace browser with your workspaces and sessions. **Run** opens a work's `index.html` in the right-hand preview panel and enters full screen; **Continue** starts a draft that names the work's path; the pencil renames the folder and its page title, the trash deletes it after confirmation, and the star marks a favorite in this browser.

### Conversation home

**Workspace** and **New project** open a clean conversation home above the composer: the headline, one line of guidance, four starter prompts and a link to all directions. Selecting a starter prompt runs the same preset and draft flow as **Create** and then shows that direction's example preview with the creation steps card. Choosing an example in the sidebar or **Try example** in **All activities** replaces this home with the example preview.

### Try an example

Choose an example in the sidebar and select **Run**, or select **Try example** in **All activities**. Choose **Expand preview** to enter full screen in a supported browser and **Exit full screen** to return. **Stop** closes the example and resets its controls.

The five categories cover coding, arts, study, games, and science and data. For example, students can program a Mars rover, turn the pages of a forest story, compare pizza fractions, follow a treasure map, or adjust a wave. The café and cat dialogues use preset responses, the school shop simulates checkout, and the rhythm example is silent. Practice text stays in the current example until it closes.

### Start a draft

**New project** opens the clean conversation home. **All activities** opens a gallery: search by keyword, filter by category or use the star on a card to save an activity in this browser. Select **Create** to start with your own idea, or open a preview and choose a suggested edit or an example prompt. The workbench selects the matching agent preset for the current blank session, writes the prompt into the draft, and focuses the editor. Choosing another direction replaces draft text the workbench wrote while it is still unchanged; text the student edited receives the new prompt appended instead. Previewing a different example clears that direction's steps card and untouched workbench draft text. Review the draft and send it when ready.

Choosing a direction also opens a creation steps card above the composer with three or four steps for that direction. Check a step to mark it done, select a step to read its suggestion, and choose **Add to draft** to append the suggestion, check that step and move to the next step. Collapse the card to a small chip or close it with the ×; progress stays per session in this browser. Selecting the starter action in a direction preview asks `workbench-works` to write the shipped starter to `示例/<example>/index.html` in the workspace and drafts a prompt naming that path, so the agent can copy and change the starter.

### Occupied slots

The sidebar uses `sidebar.brand.mark`, `sidebar.brand.name`, `sidebar.session.action`, and `sidebar.workbench`. The home screen uses `conversation.hero.frame` and `conversation.input.placeholder`; the creation steps card uses `conversation.input.overlay` under the id `youth-steps`, while the standard composer stays in place.

<a id="model-experience"></a>
## Model Experience

None, as examples run locally and choosing an activity or a starter only changes the preset and the unsent draft, which can name the starter's `示例/<example>/index.html` path.

#### KV Cache effect

None. This package does not build or send provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Adding a prompt requires a workspace and an editable blank session. If the selected preset is unavailable, the workbench shows an error and leaves the draft unchanged.
- The works gallery lists only folders directly under the current session's workspace `作品/` directory that contain an `index.html`; favorites live in this browser. Rename and delete act on real files, and delete cannot be undone.
- The starter prompt only names the example file; whether a copy lands in a new `作品/` folder depends on the selected preset and the agent turn. Creation step progress is kept per session in this browser's local storage.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
