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

Pulled out into a kernel, this lets more native, open-source apps be agent-ready from day one. The second app is Quarry, a database client; the third is Capstan, a Kubernetes console; and a small notes app is the worked example. The apps on one computer can share one approvals inbox and one MCP entry through the [app mesh](/app-mesh/). See [Apps](/apps/).

## Status

:::caution[Pre-release]
Windlass is not released. The API changes from week to week.
:::

- **Nine kernel crates exist.** They live in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates) under `crates/windlass-*`, and none is published to crates.io. Dispatcher is built on them today; it keeps its own CLI, daemon app and policy adapter, since it predates the standard runtime.

  | Crate | What it is |
  |---|---|
  | `windlass-core` | The action registry, approvals, the policy rule engine, audit, jobs, events, secret stores, approved workspaces, TOML writes |
  | `windlass-protocol` | The daemon's wire protocol, the `Backend` trait, client and server, [`AppIdentity`](/concepts/products/#appidentity), the [app mesh](/app-mesh/)'s discovery and typed cross-app calls (`Client::call::<A>` for any `RemoteAction`, and `mesh::Link`) |
  | `windlass-daemon` | The [daemon](/concepts/daemon/)'s lifecycle (lock, socket, idle exit, upgrades, the mesh's discovery entry) and `RegistryApp`, a ready daemon over a registry, optionally serving MCP over HTTP |
  | `windlass-mcp` | The [MCP](/concepts/mcp/) server and client |
  | `windlass-keychain` | The OS keychain as a [secret store](/concepts/secrets/), and the choice of store (`<PREFIX>_SECRETS`) |
  | `windlass-cli` | The CLI runtime: coding-agent detection, exit codes, daemon wiring, the approvals console and the all-apps inbox, MCP client configs, `actions export`, and with the `clap` feature the standard subcommands (`daemon`, `approvals`, `policy`, `mcp`, `setup`, ...) and `run_main` |
  | `windlass-ui` | The GPUI [app shell](/concepts/desktop-app/): the daemon-first `AppConnection`, the settings frame, command palette, approval cards, a data grid, a diff view, status bar |
  | `windlass-docs` | Opt-in: [reference docs](/concepts/generated-docs/) generated from an app's actions, CLI and file schemas, as Starlight-ready Markdown |
  | `windlass-mesh` | Opt-in: the `windlass` command, with every running app's approvals in one inbox and their MCP tools behind one entry. Not released |

- **Quarry is on `main`, not released.** The second app is [`crates/quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core), [`quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli), [`quarry-daemon`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-daemon) and [`quarry-app`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-app): SQLite, Postgres, MySQL and MariaDB, Neon branches and DuckDB (an opt-in build feature), with a desktop app, a CLI, its own daemon, an MCP server and interactive approvals, all on the kernel. See [Apps](/apps/#quarry).
- **Capstan is on `main`, not released.** The third app, [`crates/capstan-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/capstan-core), [`capstan-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/capstan-cli) and [`capstan-app`](https://github.com/windlass-rs/dispatcher/tree/main/crates/capstan-app), is a Kubernetes console your coding agent can't hurt prod with: reads with Secrets masked, prod contexts and protected namespaces, changes that show a diff and ask, exec and port forwards, with a desktop app, a CLI, a daemon and an MCP server. Its forwards let Dispatcher and Quarry reach cluster services ([Working together](/app-mesh/#working-together)). See [Apps](/apps/#capstan).
- **A worked example.** [`examples/notes`](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) is a complete small app built only on `windlass-*` crates: about 1,170 lines of code, of which about 85 are CLI, daemon and MCP glue. [Build an app](/build-an-app/) walks through it.
- **Wave 3 is mostly done** ([roadmap](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01)). Apps are now mostly their domain: declarative policies, a standard CLI, daemon and MCP runtime, and a daemon-first connection and settings frame for desktop apps are in the kernel. The app mesh and generated docs exist, and the three apps work together over it. Next: a generic workspace, the rest of the app shell, Quarry's own repository and release, and later a move of the kernel to its own repository with crates.io releases.

## What's in `windlass-core`

| Module | What it holds |
|---|---|
| `action` | `Action`, `ActionSpec`, `Registry`, `ActionCatalog`, `Caller`, `Invocation` and `InvocationId`, `ApprovalPolicy`, `TargetResolver`, `ApprovalBroker`, `ApprovalTarget`, the `approval.*` actions, audit, jobs, `BackgroundWork`, redaction, errors |
| `policy` | the rule engine: `PolicyEngine` (`explain`, `visible`, `allows`), the `Rule` and `Condition` traits, `policy_rule!`, rule files, `EnginePolicy` and `PolicyHooks`, the `policy.rules` and `policy.test` actions |
| `events` | `EventBus`, the kernel's `Event`s and `KernelEventView`, which reads them out of any app's event type |
| `secrets` | `Secret`, `SecretKey`, the `SecretStore` trait, memory, environment and chain stores |
| `file_audit` | `FileAudit`: a JSON Lines audit log with rotation and masking (`for_product` masks as the product's approvals do) |
| `known_roots` | `KnownRoots`: the workspaces the user approved for agents, and `workspace.list` for the user's own clients |
| `trusted` | `TrustedFingerprints`: what the user confirmed about objects inside a workspace (the server a password goes to) and labels they pinned (`prod`) |
| `toml_merge` | comment-preserving TOML writes |
| `entitlements` | the open-core seam |
| `text` | caller labels and other shared wording |
| `Product` (crate root) | what differs between apps; `cli_product_texts!` writes its texts for a CLI app |

`windlass-core` has no UI, no network client and no async runtime (it uses only `tokio::sync`). It names no product: nothing in it mentions HTTP, SQL, Kubernetes, Dispatcher, Quarry or Capstan.

## Read next

- [Actions and side effects](/concepts/actions/)
- [Callers and approvals](/concepts/approvals/)
- [Products and identity](/concepts/products/)
- [Build an app (preview)](/build-an-app/)
- [App mesh](/app-mesh/)
- [Threat model](/security/)
- [Principles](/principles/) and [Apps](/apps/)
