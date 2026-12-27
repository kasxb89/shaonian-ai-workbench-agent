---
description: "Youth AI studio home screen, interactive examples, guided drafts, project library and QR code sharing."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

English | [中文](README.zh.md)

## Summary

Youth AI studio provides a Chinese and English workbench for blank sessions. The top bar connects the home screen, eighteen interactive activities, the project library and My publications. Students can try an example, draft an idea with guided steps, continue a project or share it by QR code.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Web and Desktop load this package through the web-app bundle. On startup, if session creation is allowed and no session is open, the workbench uses the most recent available workspace. You can try examples before choosing a workspace.

**My projects** opens two tabs. **Works** shows covers, titles, modification times and file counts for projects in the current workspace. Use the star on a cover to save or remove a favorite in this browser, and **Favorites** to filter the list. **Chats** opens the workspace and session browser.

### Conversation home

**Workbench** and **New project** open the home screen. Enter an idea in the composer or expand **Creative assistant** to see the available workspace, activity, permission and model controls. The gear opens Settings and the avatar opens the account menu.

The four shortcuts below the composer start a website, storybook, game or AI helper draft. Each selects a preset, opens the example preview and shows creation steps, just like **Create** in **All activities**.

### Try an example

Choose a cover under **Get inspired** to run the example immediately. **All activities** lets you search by keyword, filter by category, star activities in this browser and select **Try example**. In the preview, **Stop** resets the exercise and **Run** starts it again. Supported browsers also offer **Expand preview** and **Exit full screen**.

The five categories cover coding, arts, study, games, and science and data. For example, students can program a Mars rover, turn the pages of a forest story, compare pizza fractions, follow a treasure map, or adjust a wave. The café and cat dialogues use preset responses, the school shop simulates checkout, and the rhythm example is silent. Practice text stays in the current example until it closes.

### Start a draft

Select **Create** to start with your own idea, or choose an edit or starter in a preview. The workbench selects the matching agent preset for the blank session, inserts the prompt and focuses the editor. Switching activities replaces unedited workbench text but appends the new prompt to a draft you edited. Previewing another activity clears the previous steps and any unchanged workbench draft. Review the draft before sending it.

Each activity has three or four creation steps above the input bar. Select a step to read a suggestion or check it to mark it done. **Add to draft** appends the suggestion, marks the step done and advances. Collapsing the guide preserves progress for that session in browser storage. Closing it with × clears that progress.

Where available, **Build from example** asks [workbench-works](../workbench-works/README.md) to place a starter in `示例/<example>/index.html` in the workspace. The draft names that file so the agent can copy it. If no path is available, the workbench uses the activity’s example prompt.

### Work with saved projects

Select a project cover or **Run** to open its `index.html` in the session preview. When the right panel is already mounted, the workbench requests full screen. **Continue** adds the project path to a draft. The pencil opens a dialog to rename the project folder and page title. The trash button asks for confirmation before deleting the folder and its contents.

### Share a project

Publishing requires a [publishing server](../../../deploy/workbench-publisher/README.md). Anyone with the link or QR code can open the published copy. Before sharing, check the entire project folder, including unused files, for names, school details, photos and keys.

In **My projects**, choose **Publish** on the project card and confirm. Once the Host verifies the public page, the workbench creates a QR code from the returned link. Scan it with a phone, choose **Open project** or select **Copy link**.

Open **My publications** in the top bar to find the current workspace’s published projects and share them again. Publishing the same folder again replaces the online copy and keeps the link and QR code. Local edits, renames and deletions leave the online copy intact. To disable its link, unpublish the project and confirm. Your local files stay on this device.

If the result is uncertain, refresh **My publications** before retrying.

### Occupied slots

The workbench calls `ctx.layout.mountTopNavigation()` and registers `sidebar.workbench`, `sidebar.brand.mark`, `sidebar.brand.name` and `sidebar.session.action`. The home uses `conversation.hero.frame` and `conversation.input.placeholder`. The assistant toggle occupies `conversation.input.left`. The steps guide occupies `conversation.input.dock` as `youth-steps`, above the standard input bar.

<a id="model-experience"></a>
## Model Experience

None, as examples run locally and the workbench only prepares editable drafts until the student sends the prompt, including any workspace paths it contains.

#### KV Cache effect

None. This package does not build or send provider requests.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Adding a prompt requires a workspace and an editable blank session. If the selected preset is unavailable, the workbench shows an error and leaves the draft unchanged.
- The library lists only direct subfolders of the current workspace’s `作品/` directory that contain `index.html`. Renaming and deleting change real files. Deleted projects cannot be restored from the workbench.
- Whether the agent copies the starter into a new `作品/` folder depends on the selected preset and the agent turn.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
