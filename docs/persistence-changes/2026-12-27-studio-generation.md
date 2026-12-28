---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-27-studio-generation

English | [中文](2026-12-27-studio-generation.zh.md)

## Summary

Records the selected route, system instructions and user brief before each creative studio asset request.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

The new ordinary workbench/studio-llm-request event leaves historical records unchanged. A session without this event retains its prior behavior. The event is required to reconstruct a dispatched model input. Older readers reject its unknown type before resuming or writing the session and do not truncate the log.

<a id="verification"></a>
## Verification

The studio-generation Host tests check request contents, timing, cancellation and checkpoint failure. The five current-event-admission JSONL tests passed, including refusal without truncation.

<a id="dev-note"></a>
## Dev Note

None.
