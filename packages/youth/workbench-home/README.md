---
description: "Youth AI studio home screen, interactive examples, guided drafts, project library and QR code sharing."
kind: "package-reference"
---

# @deepseek-ai/dsh-workbench-home

English | [中文](README.zh.md)

## Summary

Youth AI studio connects the home screen, eighteen interactive activities, **Studio**, the project library and My publications. Students can try an example, draft an idea with guided steps, edit a game or share a project by QR code. The sky above the home screen stays visible behind the conversation when the first message is sent or a session reopens.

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

With interactive previews enabled, **Works** takes a still image of each visible project's first screen. It loads the local page in an isolated frame, captures the layout and Canvas drawings, then closes the frame. Opening or refreshing the list reads the latest files. On hosts with file watching, saving changes directly in the project folder also updates its preview. For changes inside subfolders, refresh the list.

The workbench keeps these images in memory. It does not publish the project or write a cover file. Pages that need network access, dynamic imports or a longer startup may look incomplete. If capture fails or interactive previews are disabled, the card uses a named cover such as `cover.png` or the first character of the title.

Select a project cover or **Run** to open its `index.html` in the session preview. When the right panel is already mounted, the workbench requests full screen. **Continue** adds the project path to a draft. The pencil opens a dialog to rename the project folder and page title. The trash button asks for confirmation before deleting the folder and its contents.

### Create in Studio

Open **Studio** in the top bar, or choose **Edit in studio** on a project card. Choose a character, setting and goal to start a collection game. Type or dictate a change, check the text and try it locally. Pause the stage to select an object, change its size or appearance and undo or redo edits. The starter and the supported grassland game have dedicated controls for difficulty, timing and target count. Other HTML projects support basic visual edits. A Canvas selection can only change a region of the picture unless the game has dedicated controls.

**AI assets** opens the asset maker. Type an idea and choose **Create assets**, or choose **Speak to create** and confirm before speaking. The final transcript starts generation automatically. The [generation service](../studio-generation/README.md) asks the selected model for original vector drawings, motion coordinates and short sound instructions. The browser renders portable images, a path and a WAV effect. Generated assets are saved automatically in **My collection** for this workspace. Open it again in the same browser after refreshing. Redoing an item keeps the earlier version. The collection holds 24 items. If it fills up, the studio lists the unsaved items. Before refreshing, make space and choose **Retry save** in **AI maker** without generating the assets again. **Use all in project** applies the set as one undoable step. Save the project to keep the changes. Custom Canvas games may need an adapter for their own backgrounds and controls.

Examples run locally. Chat drafts can contain workspace paths and wait for the student to send them. Generating or redoing assets sends the brief and format instructions directly to the selected model and can incur charges. The Host logs the request in the session. It excludes conversation history, workspace files and microphone audio. Keep personal data out of the brief.

You can also draw, use photos, trace paths and record short sounds. Microphone input and speech recognition require browser support and permission. Speech recognition may use the browser provider’s service. Reusable assets and buddy preferences stay in this browser under the workspace. Saving embeds applied assets into the work. Anyone who opens a published work can see or hear them.

**Buddy** suggests the next step and can read it aloud. **Detective** runs four scripted players in the isolated preview and counts interactions, responses and errors. Ask for a hint, work through a change or try a fix. **Ask AI** prepares a draft for review before sending. **Project atlas** gives each saved project a planet. Drag the sky, zoom or choose a planet to see its preview. The browser remembers the chosen style per workspace and project. **List** searches all pages by title. **Slideshow** enlarges the previews. Use the arrow keys, or start an eight-second slide timer. Escape returns to the map. When interactive previews are enabled, the images refresh as files change. Click **Mix projects** and select two supported local projects across pages to build a two-stage game. Swap the stages before starting if needed. Save to create a local project or confirm an update. Publishing is a separate action.

To return from **Project atlas** to your current project, click its preview. Your edits and undo history stay intact. If you try to open a different project with unsaved edits, **Keep editing** returns to the draft. **Discard edits** switches projects.

### Share a project

Publishing requires a [publishing server](../../../deploy/workbench-publisher/README.md). Anyone with the link or QR code can open the published copy. Before sharing, check the entire project folder, including unused files, for names, school details, photos and keys.

Choose a local project in **My publications**, or use **Publish** in **My projects** to select it. Enter the student's name or nickname and the title to print. Check the preview and select **Publish and create certificate** to upload the selected project. These two fields stay on this device. They do not rename the project or change the files sent to the server.

Once the Host verifies the public page, the certificate shows the publication date and a QR code in the lower left corner. Scan it to open the project, or use **Open project** or **Copy link**. Select **Print certificate** to print a single A4 page or save the certificate as a 2560 × 3624 PNG. Anyone who sees the image can read the printed name. Save the certificate outside the project folder. The uploader skips default certificate filenames, but renaming a PNG can make it eligible for upload. To make another copy, choose **Certificate and QR code** on a published project and enter the name again. This does not upload the project again.

Open **My publications** in the top bar to find the current workspace’s published projects and share them again. Publishing the same folder again replaces the online copy and keeps the link and QR code. Local edits, renames and deletions leave the online copy intact. To disable its link, unpublish the project and confirm. Your local files stay on this device.

If the result is uncertain, refresh **My publications** before retrying.

### Occupied slots

The workbench calls `ctx.layout.mountTopNavigation()` and registers `sidebar.workbench`, `sidebar.brand.mark`, `sidebar.brand.name` and `sidebar.session.action`. The home uses `conversation.hero.frame` and `conversation.input.placeholder`. The assistant toggle occupies `conversation.input.left`. The steps guide occupies `conversation.input.dock` as `youth-steps`, above the standard input bar.

<a id="model-experience"></a>
## Model Experience

None, as this client prepares drafts for student review and delegates model requests to the selected chat preset or the studio generation service.

#### KV Cache effect

Each asset request is independent of the chat context. The Host builds the format instructions for the requested asset types.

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
