---
title: Roadmap
description: The four waves of the Windlass plan, and where each stands.
---

The plan has four waves. Work in a wave runs in parallel, one branch and pull request per workstream. Each wave starts from `main` with the previous one merged. The full plan is [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md) in the dispatcher repository.

## Rules that hold throughout

- **Extract from two apps, not one.** Quarry is built while the kernel is extracted, so each kernel API has two users before it is called stable. What only Dispatcher needs stays in Dispatcher.
- **Dispatcher doesn't change for its users.** Workspace files, socket and config paths, environment variables, keychain entries, action ids, CLI, MCP tool names and the wire protocol stay the same. Its test suites are the guard.
- **Non-breaking moves.** Code moves into `windlass-*` and the old path re-exports it.
- **The kernel knows no product.** No `windlass-*` crate mentions HTTP, SQL, Dispatcher or Quarry.
- **Monorepo first.** The kernel lives in the dispatcher repository until its API stops changing weekly.
- **Open core holds.** The kernel and every local app are MIT OR Apache-2.0. Paid layers stay behind `Entitlements`, in other repositories.
- **Apps are their domain.** Code a second app would need goes into the kernel, or an opt-in extension, not into both apps. Each wave should shrink the code in each app that isn't about its subject. See [Principles](/principles/).

## Wave 1: seams and a second user

Done.

| Workstream | State |
|---|---|
| `windlass-core`: move the action registry, approvals, audit, jobs, events, secrets, entitlements and TOML writes out of `dispatcher-core` | Done ([#91](https://github.com/windlass-rs/dispatcher/pull/91)) |
| `AppIdentity` in the daemon protocol and daemon | Done ([#89](https://github.com/windlass-rs/dispatcher/pull/89)) |
| Configurable MCP server and client: identity, instructions, tool groups, hidden-action rules and the client's config path passed in by the app as a `McpProduct` | Done ([#88](https://github.com/windlass-rs/dispatcher/pull/88)) |
| Quarry spike: a database client on `windlass-core`, and a list of every place the kernel felt HTTP-shaped ([`quarry-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/quarry-friction.md)) | Done ([#90](https://github.com/windlass-rs/dispatcher/pull/90)) |

## Wave 2: kernel crates and Quarry on the kernel

Done.

| Workstream | State |
|---|---|
| Move protocol, daemon and MCP into `windlass-protocol`, `windlass-daemon` and `windlass-mcp`, generic over the app's event type; `AppIdentity` lives in `windlass-protocol` | Done ([#97](https://github.com/windlass-rs/dispatcher/pull/97)) |
| `windlass-ui`: the GPUI app shell (command palette, approval cards, status bar), used by Dispatcher's app | Done ([#94](https://github.com/windlass-rs/dispatcher/pull/94)); a settings frame and brand theme tokens moved to wave 3 |
| The batteries every app needs: `windlass-keychain`, `windlass-cli`, the kernel's `FileAudit` with rotation and a generic environment secret store | Done ([#99](https://github.com/windlass-rs/dispatcher/pull/99)) |
| The policy rule engine in `windlass-core`: rule files, pluggable conditions, async target resolvers, the per-call side effect, invocation ids and one way to ask | Done ([#100](https://github.com/windlass-rs/dispatcher/pull/100)) |
| Quarry hardening: Postgres in CI, row limits enforced on the server, functions with side effects always ask, audit rotation, `query.save`/`query.list`, `connection.add` | Done ([#96](https://github.com/windlass-rs/dispatcher/pull/96)) |
| Quarry as a daemon with MCP and interactive approvals, and known workspaces | Done ([#98](https://github.com/windlass-rs/dispatcher/pull/98)) |
| Quarry on the kernel's policy engine, secret stores, audit and CLI helpers; its rules are data, and SQL literals are masked in the audit log | Done ([#101](https://github.com/windlass-rs/dispatcher/pull/101)) |
| Move the approval actions, the CLI's daemon wiring and approvals console, the MCP client-config writer, the client root, known roots and the MCP HTTP token helpers into the kernel | Done ([#102](https://github.com/windlass-rs/dispatcher/pull/102)); Quarry moved onto them in [#104](https://github.com/windlass-rs/dispatcher/pull/104) |
| A small example app built only on the kernel, and a list of what was hard ([`example-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/example-friction.md)) | Done ([#106](https://github.com/windlass-rs/dispatcher/pull/106)): [`examples/notes`](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes), the app in [Build an app](/build-an-app/) |

## Wave 3: domain-only apps, Quarry desktop and v0.1

Now. The first part of the wave is making each app only its domain: what the notes example and Quarry had to copy moves into the kernel. That part is mostly done.

| Workstream | State |
|---|---|
| Declarative policies: `EnginePolicy` with `PolicyHooks` replaces each app's approval policy, `policy_rule!` writes a rule type's kernel fields, conditions describe and explain themselves, `PolicyEngine::visible` filters listings, and the kernel's `policy.rules` and `policy.test` actions | Done ([#112](https://github.com/windlass-rs/dispatcher/pull/112)); policy code in Notes 346 → 171 lines, in Quarry 971 → 541 |
| A standard runtime: `windlass-cli`'s `clap` feature with the standard subcommands and `AppRuntime`, `run_main`, `RegistryApp` and MCP over HTTP for every app, client roots in-process and over HTTP (`?root=`), `AppIdentity` path helpers, `cli_product_texts!`, `MapInvocation` | Done ([#113](https://github.com/windlass-rs/dispatcher/pull/113)); CLI, daemon and MCP glue in Notes 572 → 231 lines, in Quarry 1,374 → 395 |
| Quarry on all of the above | Done (#112, #113) |
| A generic workspace: a directory of TOML files in git, finding the root, concurrent-edit checks, the file watcher. Apps describe only their file kinds | Planned |
| The app shell's settings frame (daemon, MCP clients, approvals, harness setup) and brand theme in `windlass-ui` | Planned |
| The Quarry desktop app: connection tree, editor with a results grid, schema browser, approvals | Planned |
| A MySQL engine (Postgres in CI landed in wave 2) | Planned |
| Quarry's own repository (`windlass-rs/quarry`), releases, and its site at `quarry.windlass.rs` | Planned |
| App sites under windlass.rs: each app's site at `<app>.windlass.rs`, windlass.rs as the hub with an [apps page](/apps/) | Planned; windlass.rs is live |
| Generated artifacts as opt-in extensions: a schema export, reference docs from the registry | Planned |
| The [app mesh](/app-mesh/) | Planned |

## Wave 4: Windlass on its own

Planned.

- Move the kernel to `windlass-rs/windlass` and publish it to crates.io.
- A project template and semver checks.
- Dispatcher and Quarry depend on the published crates.
- Choose the third real app (the notes example is not one). Candidates: an HTTP debugging proxy, a local trace and log viewer, a notes app, a launcher.
