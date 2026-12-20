---
title: Roadmap
description: The four waves of the Windlass plan, Capstan's waves, and where each stands.
---

The plan has four waves. Work in a wave runs in parallel, one branch and pull request per workstream. Each wave starts from `main` with the previous one merged. The full plan is [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md) in the dispatcher repository.

## Rules that hold throughout

- **Extract from two apps, not one.** Quarry is built while the kernel is extracted, so each kernel API has two users before it is called stable. What only Dispatcher needs stays in Dispatcher. Capstan, the third app, is the check that the kernel is enough: across three waves it needed a few small, generic additions (a target's diff in the approvals console, `BackgroundWork`, `FileAudit::for_product`, a diff view in `windlass-ui`, and `RemoteAction` and `mesh::Link` for the integrations).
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

Now. Most of the wave is done: apps are mostly their domain, Quarry has a desktop app and four more engines and is hardened after a security review, Dispatcher binds its secrets to hosts, a broken policy file fails closed in every app, the app mesh and generated docs exist, and CI tests only the product that changed. What is left is a generic workspace, the rest of the app shell, and Quarry's own repository and release.

| Workstream | State |
|---|---|
| Declarative policies: `EnginePolicy` with `PolicyHooks` replaces each app's approval policy, `policy_rule!` writes a rule type's kernel fields, conditions describe and explain themselves, `PolicyEngine::visible` filters listings, and the kernel's `policy.rules` and `policy.test` actions | Done ([#112](https://github.com/windlass-rs/dispatcher/pull/112)); policy code in Notes 346 → 171 lines, in Quarry 971 → 541 |
| A standard runtime: `windlass-cli`'s `clap` feature with the standard subcommands and `AppRuntime`, `run_main`, `RegistryApp` and MCP over HTTP for every app, client roots in-process and over HTTP (`?root=`), `AppIdentity` path helpers, `cli_product_texts!`, `MapInvocation` | Done ([#113](https://github.com/windlass-rs/dispatcher/pull/113)); CLI, daemon and MCP glue in Notes 572 → 231 lines, in Quarry 1,374 → 395 |
| Quarry on all of the above | Done (#112, #113) |
| Generated artifacts as opt-in extensions: `<app> actions export` (format 1 JSON) in `windlass-cli`, and the [`windlass-docs`](/concepts/generated-docs/) crate for reference pages, with Notes', Quarry's and the kernel's in `docs/generated/` and a drift check in CI | Done ([#114](https://github.com/windlass-rs/dispatcher/pull/114)); rendering those pages on windlass.rs is planned |
| The Quarry desktop app on `windlass-ui`: connection tree with schemas, SQL editor with a classification preview, results grid, saved queries, approval cards, palette, settings. The shell gained a data grid, approval card details and a text dialog | Done ([#115](https://github.com/windlass-rs/dispatcher/pull/115)) |
| What the desktop app had to write moved into the kernel: `windlass_ui::connection::AppConnection` (daemon first), the `runtime` bridge, the `settings` frame, `windlass_keychain`'s secret-store choice, `KernelEventView`, the user-only `workspace.list`; Quarry gained `query.get` | Done ([#118](https://github.com/windlass-rs/dispatcher/pull/118)); `quarry-app` 3,213 → 2,790 lines. Dispatcher's app runs on the same `AppConnection` |
| The app shell's remaining settings sections (MCP clients, harness setup) and the brand theme in `windlass-ui` | Planned |
| Quarry v0.2 engines behind a `Driver` trait with a capability matrix (read-only session, statement timeout, server-side row limit, cost estimate, branches): MySQL and MariaDB, Neon branches, DuckDB | Done: MySQL and MariaDB ([#116](https://github.com/windlass-rs/dispatcher/pull/116)), Neon branches and DuckDB as an opt-in build feature ([#119](https://github.com/windlass-rs/dispatcher/pull/119)). Postgres, MySQL and MariaDB run in CI |
| The [app mesh](/app-mesh/): discovery, one approvals inbox (`windlass approvals`, `approvals --all-apps`), one optional MCP entry (`windlass mcp`), typed cross-app calls, the reserved `app:` caller | Done ([#117](https://github.com/windlass-rs/dispatcher/pull/117)) |
| Quarry security hardening, after an independent review: `COPY ... PROGRAM` and similar always ask, the approved SQL runs exactly as approved (SHA-256), credentials bound to a connection fingerprint in the kernel's new `TrustedFingerprints` (`quarry connection trust`), pinned `prod` tags, the Neon API URL override only in debug builds, `connection.use_branch` asks, DuckDB sandboxed for agents | Done ([#128](https://github.com/windlass-rs/dispatcher/pull/128)); see the [threat model](/security/) |
| CI per product: a PR tests only the products it changes (the merge queue and `main` still test everything), and DuckDB has its own job | Done ([#125](https://github.com/windlass-rs/dispatcher/pull/125)) |
| Releases on the kernel crates: release-plz fixed for the new crates and guarded on PRs, and kernel-only changes release Dispatcher again | Done ([#123](https://github.com/windlass-rs/dispatcher/pull/123), [#126](https://github.com/windlass-rs/dispatcher/pull/126)); Dispatcher [v0.1.3](https://github.com/windlass-rs/dispatcher/releases/tag/v0.1.3) is released (DMG, Homebrew, tarballs) |
| Dispatcher binds its secrets to hosts, like Quarry's trusted connections: an agent's send of a secret to a host the user never sent it to asks, and only the user adds a host for good (`dispatch secret hosts --add`) | Done ([#130](https://github.com/windlass-rs/dispatcher/pull/130)), on `main`, not in a release yet |
| A user policy file that can't be read or parsed fails closed in every app: one rule, `user:invalid-file`, asks about every agent call until it is fixed | Done ([#134](https://github.com/windlass-rs/dispatcher/pull/134)) |
| Cross-app policy: rules about a caller that every app honors | Design only |
| A generic workspace: a directory of TOML files in git, finding the root, concurrent-edit checks, the file watcher. Apps describe only their file kinds | Planned |
| Quarry's own repository (`windlass-rs/quarry`), releases, and its site at `quarry.windlass.rs` | Planned |
| App sites under windlass.rs: each app's site at `<app>.windlass.rs`, windlass.rs as the hub with an [apps page](/apps/) | Planned; windlass.rs is live |

Quarry v0.3 engines (Snowflake, Databricks, BigQuery, ClickHouse) come after.

## Capstan

The third app: [Capstan](/apps/#capstan), a Kubernetes console your coding agent can't hurt prod with. It was picked ahead of wave 4 and is built in waves of its own. Its plan is [`docs/plans/capstan.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/capstan.md), and what the kernel lacked is in [`capstan-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/capstan-friction.md).

| Wave | State |
|---|---|
| Wave 1: `capstan-core` and `capstan-cli` on the kernel. Reads with Secrets masked; prod contexts by tag or name, tags bound to the context's fingerprint; protected namespaces; apply, delete, scale, restart and undo gated by policy, with the diff shown on approval; the daemon on the mesh; a 6-tool MCP core group; generated docs; a fake Kubernetes API for the default tests and a `capstan (kind)` CI job. One kernel addition: the approvals console prints a target's `detail` (a diff) | Done ([#127](https://github.com/windlass-rs/dispatcher/pull/127)) |
| Wave 2: `pod.exec` (non-interactive; denied to agents on prod, asked every time elsewhere; output and credential-looking arguments masked, stdin never logged), `port.forward`, `port.list` and `port.stop` (127.0.0.1 only, running in the daemon and keeping it busy), `capstan setup` and `capstan help agents`, a 7-tool MCP core group. Kernel: `BackgroundWork` and `FileAudit::for_product` | Done ([#131](https://github.com/windlass-rs/dispatcher/pull/131)) |
| Wave 3, the desktop app: `capstan-app` on `windlass-ui`, with a context picker and prod badges, a resource browser, masked YAML, logs, exec, forwards, confirms for scale, restart, undo and delete (the name typed on prod), apply with the dry-run diff first, and approval cards with the diff. Kernel: `windlass_ui::diff`, `ApprovalPresenter::diff`, `open_diff_confirm_dialog` | Done ([#132](https://github.com/windlass-rs/dispatcher/pull/132)) |
| Wave 3, [working together](/app-mesh/#working-together): a Dispatcher environment's `[forwards]` and a Quarry connection's `via` reach cluster services through Capstan forwards; policy, secret bindings and fingerprints see the service's `capstan://` identity; Quarry inherits prod from Capstan and fails safe; Capstan treats `app:dispatcher` and `app:quarry` like agents unless the user adds a rule; agents stop only their own forwards. Kernel: `RemoteAction` and `mesh::Link`; the `capstan-api` contract crate | Done ([#133](https://github.com/windlass-rs/dispatcher/pull/133)) |
| Wave 3, shipping: Capstan's own repository, release and site at `capstan.windlass.rs` | Planned |

## Wave 4: Windlass on its own

Planned.

- Move the kernel to `windlass-rs/windlass` and publish it to crates.io.
- A project template and semver checks.
- Dispatcher and Quarry depend on the published crates.
- The third real app was planned for this wave. It was chosen early: [Capstan](#capstan), over an HTTP debugging proxy, a local trace and log viewer, a notes app and a launcher.
