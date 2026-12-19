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

- **`windlass-core` exists.** It lives in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates/windlass-core) under `crates/windlass-core`. It is not published to crates.io. Dispatcher is built on it today.
- **Protocol, daemon and MCP take the app's identity, and are moving in.** They are still `dispatcher-protocol`, `dispatcher-daemon` and `dispatcher-mcp`, but they no longer hard-code Dispatcher's names: the daemon and protocol take an [`AppIdentity`](/concepts/products/#appidentity), and the MCP server and client a `McpProduct`. Moving them into `windlass-protocol`, `windlass-daemon` and `windlass-mcp` is in progress ([wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel)).
- **Quarry is on `main`.** The second app is [`crates/quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core) and [`crates/quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli), built only on `windlass-core` with its own `Product`. It has a CLI and runs embedded, without a daemon or MCP server yet.
- **Planned:** a policy rule engine, a GPUI app shell (`windlass-ui`), the [app mesh](/app-mesh/), and a move to its own repository with crates.io releases.

## What's in `windlass-core`

| Module | What it holds |
|---|---|
| `action` | `Action`, `ActionSpec`, `Registry`, `Caller`, `ApprovalPolicy`, `ApprovalBroker`, `ApprovalTarget`, audit, jobs, redaction, errors |
| `events` | `EventBus` and the kernel's `Event`s |
| `secrets` | `Secret`, `SecretKey`, the `SecretStore` trait, memory and chain stores |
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
