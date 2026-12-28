---
description: "Generate original figures, backgrounds, motion and sound effects from a short creative brief in the Youth AI Workbench."
kind: "package-reference"
---

# @deepseek-ai/dsh-studio-generation

English | [中文](README.zh.md)

## Summary

A child can describe a scene once and receive an original character, background, motion path and sound effect together. A single request can also replace just one part. The Host uses the active Session’s selected model. The [workbench client](../workbench-home/README.md) renders the drawings and synthesizes the effect locally.

## Table of Contents

- [Use this package](#use-this-package)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Load the service with `agents`, `sessions` and `llm`. Call `studioGeneration.generate({ sessionId, prompt, kind, language }, signal)` through Typert Remote. The Session is the access resource. Choose `all`, `image`, `scene`, `path` or `audio` and request names in Chinese (`zh`) or English (`en`). Keep the description within 300 characters and omit personal information.

The result contains `model` and `parts`. Each part has a `kind`, a short `name` and a `source`. The Host converts independent [shape instructions](src/shapes.ts) into validated static SVG, omitting malformed decorative layers. Drawings use static SVG with a 512 × 512 transparent character canvas or a 1024 × 640 full background. Motion uses a JSON array of 2–128 coordinate pairs in the range 0–100. Sound uses a JSON array of up to 24 voices, each describing a waveform, start and duration in milliseconds, start and end frequency in hertz, and gain. Effects last at most three seconds. A completed response can return a partial set. You can regenerate any missing items. Generating assets leaves project files and publications untouched.

One call can run per Session. Host defaults are four simultaneous calls (`maxConcurrent`), twelve starts per rolling minute (`requestsPerMinute`) and 90 seconds per call (`timeoutMs`). Cancellation reaches the provider. A late provider holds its slot until it stops. Remote failures use `studio-generation/failed` and a [reason](src/types.ts) suitable for localized messages.

<a id="model-experience"></a>
## Model Experience

### Creative studio request

#### What the model sees

The [system instructions](src/parts.ts) specify child safety, asset formats, naming language and requested parts. The only user message is the trimmed brief. No conversation history, files, tools or microphone recording are included. Before dispatch the Host records the exact configuration, system prompt and messages in the log-only Session event `workbench/studio-llm-request` and awaits the Session checkpoint. The request has purpose `studio-generation`.

#### Token effect

Each generation uses a separate model call, which may incur provider charges. The Host selects the lowest supported reasoning effort and applies the lower of `maxTokens` (6,144 by default) and the adapter’s default output limit when available.

#### KV Cache effect

The conversation history is unchanged. Auxiliary request caching depends on the provider.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- A text model designs vector shapes, motion points and synthesis parameters. Quality depends on its ability to follow the format. The Host rejects incomplete streams and omits malformed assets without automatic retries. Local checks catch some sensitive material and contact details, but cannot guarantee appropriate output. Review the preview before sharing a project.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

[Service tests](tests/generation.host.spec.ts) exercise the real LLM runtime with a recording adapter. [Parser tests](tests/parts.host.spec.ts) exercise complete sets, malformed data and limits. Keep the Host [SVG checks](src/svg.ts) and the client’s independent rendering checks aligned.

</details>
