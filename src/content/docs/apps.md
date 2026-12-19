---
title: Apps
description: The apps built on Windlass, and where each one stands.
---

Each API in the kernel is shaped by more than one app before it is called stable. Apps get their sites under windlass.rs (`<app>.windlass.rs`) rather than a domain each, until one earns its own.

| App | What it is | State |
|---|---|---|
| [Dispatcher](https://dispatche.rs) | An HTTP client, CLI and MCP server with a browser bridge. Your coding agent sends requests through it; you approve by host, environment and method, and secrets stay in the OS keychain. The app Windlass was extracted from. | Released, at [dispatche.rs](https://dispatche.rs) |
| [Quarry](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core) | A database client: SQLite and Postgres, with a CLI, a daemon and an MCP server. Statements are classified as read, write or DDL; agents may read, writes and DDL ask, and connections tagged `prod` always ask. Its rules are policy files on the kernel's engine. | In progress, in the dispatcher repository. No desktop app or release yet; its site will be `quarry.windlass.rs` |
| [Notes](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) | The worked example: Markdown notes, a CLI, a daemon, MCP and a policy that keeps notes tagged `private` from every agent, built only on `windlass-*` crates. | An example, never released. [Build an app](/build-an-app/) walks through it |

## Dispatcher

[dispatche.rs](https://dispatche.rs) · [source](https://github.com/windlass-rs/dispatcher)

Dispatcher stays at dispatche.rs: the installer, the Homebrew formulas and the browser extension already point there. Nothing changes for its users as the kernel is extracted: the same files, paths, keychain entries, CLI and MCP tool names.

## Quarry

[source](https://github.com/windlass-rs/dispatcher/tree/main/crates) (`crates/quarry-core`, `quarry-cli`, `quarry-daemon`)

Quarry is the second app, built while the kernel was extracted, and it runs on the same kernel APIs as Notes: `EnginePolicy`, the standard CLI commands and `RegistryApp`. Its desktop app, a MySQL engine, its own repository and its site are [wave 3](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01).

## Notes

[source](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes)

Notes exists to measure how much work a new app is. It took about an hour of agent time; the plan budgets a day for a person new to the kernel. It is about 1,150 lines of code, tests excluded.
