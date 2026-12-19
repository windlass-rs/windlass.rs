---
title: Introduction
description: What Windlass is, what exists today and what is planned.
---

Windlass is a Rust kernel for local-first apps where every capability is a typed action. The desktop app, the CLI and coding agents call the same actions, through the same approval policy and the same audit log.

A windlass is the winch that raises a ship's anchor: the machinery underneath.

## Where it comes from

Windlass is extracted from [Dispatcher](https://dispatche.rs), an HTTP client that coding agents can use safely. Dispatcher's most reusable part isn't its HTTP code. It's the machinery that lets people, the CLI and agents use the app through the same path:

- an action registry: typed, schema'd, tagged with a side effect
- approvals with a per-caller policy, an audit log and redaction
- background jobs and an event bus
- secret values kept out of files, behind a `SecretStore`
- comment-preserving TOML writes
- a background daemon and an MCP server generated from the registry

Pulled out into a kernel, this lets more native, open-source apps be agent-ready from day one. The second app is a database client, codename [Quarry](/build-an-app/).

## Status

:::caution[Pre-release]
Windlass is not released. The API changes from week to week.
:::

- **Seven kernel crates exist.** They live in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates) under `crates/windlass-*`, and none is published to crates.io. Dispatcher is built on them today.

  | Crate | What it is |
  |---|---|
  | `windlass-core` | The action registry, approvals, the policy rule engine, audit, jobs, events, secret stores, TOML writes |
  | `windlass-protocol` | The daemon's wire protocol, the `Backend` trait, client and server, and [`AppIdentity`](/concepts/products/#appidentity) |
  | `windlass-daemon` | The [daemon](/concepts/daemon/)'s lifecycle: lock, socket, idle exit, upgrades |
  | `windlass-mcp` | The [MCP](/concepts/mcp/) server and client |
  | `windlass-keychain` | The OS keychain as a [secret store](/concepts/secrets/) |
  | `windlass-cli` | CLI conventions: coding-agent detection, exit codes, commands only the user may run |
  | `windlass-ui` | A GPUI app shell: command palette, approval cards, status bar |

- **Quarry is on `main`.** The second app is [`crates/quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core), [`crates/quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli) and [`crates/quarry-daemon`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-daemon), with its own `Product` and `AppIdentity`. It has a CLI, its own daemon, an MCP server and interactive approvals. It has no desktop app yet.
- **In progress:** moving the approval actions, the CLI's daemon wiring and the MCP client-config writer into the kernel, so apps stop copying them ([wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel)).
- **Planned:** a small example app, the Quarry desktop app, the [app mesh](/app-mesh/), and a move to its own repository with crates.io releases.

## What's in `windlass-core`

| Module | What it holds |
|---|---|
| `action` | `Action`, `ActionSpec`, `Registry`, `Caller`, `Invocation` and `InvocationId`, `ApprovalPolicy`, `TargetResolver`, `ApprovalBroker`, `ApprovalTarget`, audit, jobs, redaction, errors |
| `policy` | the rule engine: `PolicyEngine`, the `Rule` and `Condition` traits, rule files, `explain` |
| `events` | `EventBus` and the kernel's `Event`s |
| `secrets` | `Secret`, `SecretKey`, the `SecretStore` trait, memory, environment and chain stores |
| `file_audit` | `FileAudit`: a JSON Lines audit log with rotation and masking |
| `toml_merge` | comment-preserving TOML writes |
| `entitlements` | the open-core seam |
| `text` | caller labels and other shared wording |
| `Product` (crate root) | what differs between apps |

`windlass-core` has no UI, no network client and no async runtime (it uses only `tokio::sync`). It names no product: nothing in it mentions HTTP, SQL, Dispatcher or Quarry.

## Read next

- [Actions and side effects](/concepts/actions/)
- [Callers and approvals](/concepts/approvals/)
- [Products and identity](/concepts/products/)
- [Build an app (preview)](/build-an-app/)
