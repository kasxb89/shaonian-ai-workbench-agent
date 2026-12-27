# Agent Note: Sharing a workbench project by QR code

Status: implemented

English | [中文](2026-12-27-workbench-publications.zh.md)

## Problem

A student wants to share an interactive work outside the network where they made it. The recipient needs an address that survives edits and works when the student's computer is offline. A draft may contain personal details or unfinished changes that the student has not chosen to share.

## Decision

The [Host](../../../../packages/youth/workbench-works/README.md#use-this-package) sends a static snapshot to a configured [publishing service](../../../../deploy/workbench-publisher/README.md) after confirmation. Publishing is off by default. The service assigns a random public address and replaces the files for the same workspace and folder in one transaction. The Host verifies the public entry page, then the browser turns the returned address into a QR code locally. Withdrawal is independent of local file operations.

## Alternatives considered

**Serve the local preview.** A local address cannot support readers on other networks and stops working when the workbench closes.

**Mirror the workspace automatically.** Every save would immediately change what readers see. A student could expose unfinished changes without a chance to review them.

## Consequences

A printed QR code survives updates. Anyone with a copy can open the work until withdrawal. Readers can keep their own copies. A separate publishing origin and a restricted browser sandbox limit access to the workbench, at the cost of excluding projects that require external services. Operators must keep the publishing credential on trusted Hosts and withdraw any unwanted public copies before disconnecting a workspace.
