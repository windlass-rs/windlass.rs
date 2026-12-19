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

Pulled out into a kernel, this lets more native, open-source apps be agent-ready from day one. The second app is Quarry, a database client, and a small notes app is the worked example. See [Apps](/apps/).

## Status

:::caution[Pre-release]
Windlass is not released. The API changes from week to week.
:::

- **Seven kernel crates exist.** They live in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates) under `crates/windlass-*`, and none is published to crates.io. Dispatcher is built on them today; it keeps its own CLI, daemon app and policy adapter, since it predates the standard runtime.

  | Crate | What it is |
  |---|---|
  | `windlass-core` | The action registry, approvals, the policy rule engine, audit, jobs, events, secret stores, TOML writes |
  | `windlass-protocol` | The daemon's wire protocol, the `Backend` trait, client and server, and [`AppIdentity`](/concepts/products/#appidentity) |
  | `windlass-daemon` | The [daemon](/concepts/daemon/)'s lifecycle (lock, socket, idle exit, upgrades) and `RegistryApp`, a ready daemon over a registry, optionally serving MCP over HTTP |
  | `windlass-mcp` | The [MCP](/concepts/mcp/) server and client |
  | `windlass-keychain` | The OS keychain as a [secret store](/concepts/secrets/) |
  | `windlass-cli` | The CLI runtime: coding-agent detection, exit codes, daemon wiring, the approvals console, MCP client configs, and with the `clap` feature the standard subcommands (`daemon`, `approvals`, `policy`, `mcp`, `setup`, ...) and `run_main` |
  | `windlass-ui` | A GPUI app shell: command palette, approval cards, status bar |

- **Quarry is on `main`.** The second app is [`crates/quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core), [`crates/quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli) and [`crates/quarry-daemon`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-daemon), with its own `Product` and `AppIdentity`. It has a CLI, its own daemon, an MCP server and interactive approvals, all on the kernel's standard runtime. It has no desktop app yet.
- **A worked example.** [`examples/notes`](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) is a complete small app built only on `windlass-*` crates: about 1,150 lines of code, of which about 85 are CLI, daemon and MCP glue. [Build an app](/build-an-app/) walks through it.
- **Wave 3 is under way** ([roadmap](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01)). Apps are now mostly their domain: declarative policies (`EnginePolicy`, `policy_rule!`) and a standard CLI, daemon and MCP runtime are in the kernel. Next: a generic workspace, the app shell's settings, the Quarry desktop app, the [app mesh](/app-mesh/), and later a move to its own repository with crates.io releases.

## What's in `windlass-core`

| Module | What it holds |
|---|---|
| `action` | `Action`, `ActionSpec`, `Registry`, `ActionCatalog`, `Caller`, `Invocation` and `InvocationId`, `ApprovalPolicy`, `TargetResolver`, `ApprovalBroker`, `ApprovalTarget`, the `approval.*` actions, audit, jobs, redaction, errors |
| `policy` | the rule engine: `PolicyEngine` (`explain`, `visible`, `allows`), the `Rule` and `Condition` traits, `policy_rule!`, rule files, `EnginePolicy` and `PolicyHooks`, the `policy.rules` and `policy.test` actions |
| `events` | `EventBus` and the kernel's `Event`s |
| `secrets` | `Secret`, `SecretKey`, the `SecretStore` trait, memory, environment and chain stores |
| `file_audit` | `FileAudit`: a JSON Lines audit log with rotation and masking |
| `known_roots` | `KnownRoots`: the workspaces the user approved for agents |
| `toml_merge` | comment-preserving TOML writes |
| `entitlements` | the open-core seam |
| `text` | caller labels and other shared wording |
| `Product` (crate root) | what differs between apps; `cli_product_texts!` writes its texts for a CLI app |

`windlass-core` has no UI, no network client and no async runtime (it uses only `tokio::sync`). It names no product: nothing in it mentions HTTP, SQL, Dispatcher or Quarry.

## Read next

- [Actions and side effects](/concepts/actions/)
- [Callers and approvals](/concepts/approvals/)
- [Products and identity](/concepts/products/)
- [Build an app (preview)](/build-an-app/)
- [Principles](/principles/) and [Apps](/apps/)
