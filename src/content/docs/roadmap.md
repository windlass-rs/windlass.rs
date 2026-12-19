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

## Wave 1: seams and a second user

Now.

| Workstream | State |
|---|---|
| `windlass-core`: move the action registry, approvals, audit, jobs, events, secrets, entitlements and TOML writes out of `dispatcher-core` | Done |
| `AppIdentity` in the daemon protocol and daemon | In progress |
| Configurable MCP server: name, instructions, tool groups and hidden-action rules passed in by the app | In progress |
| Quarry spike: a database client on `windlass-core`, and a list of every place the kernel felt HTTP-shaped | On a branch |

## Wave 2: kernel crates and Quarry on the kernel

Planned.

- Move protocol, daemon and MCP into `windlass-protocol`, `windlass-daemon` and `windlass-mcp`.
- Split out the policy rule engine, with Dispatcher's host conditions and Quarry's connection and statement-kind conditions as its two users.
- `windlass-ui`: a GPUI app shell (window, palette, approvals panel, settings, theme).
- Quarry on the kernel: daemon, MCP, approvals with real targets, harness setup.
- A small example app that shows a new app takes about a day.

## Wave 3: Quarry desktop and v0.1

Planned.

- The Quarry desktop app: connection tree, editor with a results grid, schema browser, approvals.
- Postgres in CI, a MySQL engine.
- Quarry gets a real name, its own repository, releases and a site.
- The [app mesh](/app-mesh/).

## Wave 4: Windlass on its own

Planned.

- Move the kernel to `windlass-rs/windlass` and publish it to crates.io.
- A project template and semver checks.
- Dispatcher and Quarry depend on the published crates.
- Choose the third app. Candidates: an HTTP debugging proxy, a local trace and log viewer, a notes app, a launcher.
