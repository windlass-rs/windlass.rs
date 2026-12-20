---
title: Apps
description: The apps built on Windlass, and where each one stands.
---

Each API in the kernel is shaped by more than one app before it is called stable. Apps get their sites under windlass.rs (`<app>.windlass.rs`) rather than a domain each, until one earns its own.

| App | What it is | State |
|---|---|---|
| [Dispatcher](https://dispatche.rs) | An HTTP client, CLI and MCP server with a browser bridge. Your coding agent sends requests through it; you approve by host, environment and method, and secrets stay in the OS keychain. The app Windlass was extracted from. | Released, at [dispatche.rs](https://dispatche.rs) |
| [Quarry](#quarry) | A database client: SQLite, Postgres, MySQL and MariaDB, Neon branches, and DuckDB as an opt-in build feature. A desktop app, a CLI, a daemon and an MCP server. Statements are classified as read, write, DDL or unknown; agents may read, the rest asks, and connections tagged `prod` always ask. | Not released. On `main` in the dispatcher repository; its site will be `quarry.windlass.rs` |
| [Notes](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) | The worked example: Markdown notes, a CLI, a daemon, MCP and a policy that keeps notes tagged `private` from every agent, built only on `windlass-*` crates. | An example, never released. [Build an app](/build-an-app/) walks through it |

All three join the [app mesh](/app-mesh/): `windlass approvals` answers their approvals in one place, and `windlass mcp` serves their tools under one MCP entry.

## Dispatcher

[dispatche.rs](https://dispatche.rs) · [source](https://github.com/windlass-rs/dispatcher)

Dispatcher stays at dispatche.rs: the installer, the Homebrew formulas and the browser extension already point there. Nothing changes for its users as the kernel is extracted: the same files, paths, keychain entries, CLI and MCP tool names.

## Quarry

[source](https://github.com/windlass-rs/dispatcher/tree/main/crates) (`crates/quarry-core`, `quarry-cli`, `quarry-daemon`, `quarry-app`)

:::caution[Not released]
Quarry has no release, no installer and no site yet. Build it from the dispatcher repository. Its own repository, release flow and `quarry.windlass.rs` are [planned](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01).
:::

Quarry is the second app, built while the kernel was extracted. It runs on the same kernel APIs as Notes: `EnginePolicy`, the standard CLI commands, `RegistryApp`, `AppConnection` and the app mesh.

**What it does.** A workspace is `quarry.toml`, `connections/<name>.toml` and saved queries in `queries/**/*.sql`, in a folder you can put in git. Passwords and Neon API keys live only in the secret store: the OS keychain, or `QUARRY_SECRET_*` variables in CI. Its actions are `connection.list|add|test`, `schema.describe`, `query.run|explain|list|get|save`, `workspace.init|add`, `secret.set|delete`, Neon's `branch.list|create|delete|reset` and `connection.use_branch`, plus the kernel's `approval.*` and `policy.*`.

**Safety, in layers.**

1. **Classification.** Each statement is read, write, DDL or unknown, parsed with `sqlparser` in the engine's dialect. A call to a built-in function with side effects (`pg_terminate_backend`, MySQL's `SLEEP`, DuckDB's file readers, ...) makes it unknown, so agents are asked every time.
2. **Read-only execution.** Reads run in a read-only session or file, so a misjudged write fails.
3. **The policy.** Rules on the kernel's engine, as data: agents may read; writes and DDL ask (a session grant covers that connection and kind); unknown statements and anything on a connection tagged `prod` ask every time. Secrets, approvals and the rules themselves are the user's. Agents only use workspaces the user created or approved.
4. **Limits.** Row limits and statement timeouts, enforced on the server where the engine can.

What classification can't see, such as a function in your own schema that writes, is why the best defense is the database's own: give agents a connection that logs in as a read-only role.

**Engines.** Each engine is a `Driver` with a capability matrix, which `connection.test` reports. The policy and the app read capabilities, not engine names.

| Engine | Read-only session | Statement timeout | Server-side row limit | Cost estimate | Branches |
|---|---|---|---|---|---|
| SQLite | yes | yes | yes | no | no |
| Postgres | yes | yes | yes | partial | no |
| Neon (Postgres with a `[neon]` block) | yes | yes | yes | partial | yes |
| MySQL, MariaDB | yes | yes | partial | partial | no |
| DuckDB (opt-in) | yes | yes | yes | no | no |

- **MySQL and MariaDB** (MySQL 5.7+, MariaDB 10.3+): reads run in `START TRANSACTION READ ONLY` on a read-only session. A timeout kills the statement from a second connection, so a write stops too. The row limit is `sql_select_limit` for top-level `SELECT`s without their own `LIMIT`; otherwise Quarry stops reading at the limit and kills the connection, which is why that column says partial.
- **Neon branches** through the Neon API, with rules as data: agents may list branches, create, delete and reset `agent/*` branches, and delete or reset ones they created in the session, without asking. Other names ask, creating a branch from a `prod` connection asks every time, and the default branch is never deleted or reset by an agent. An agent tests a migration on a throwaway branch, then you apply it.
- **DuckDB** is opt-in: DuckDB is C++ built from source (about 3 minutes of release build and 45 MB of binary), so it is the `duckdb` cargo feature (`cargo build -p quarry-cli --features duckdb`), off by default. Reads open the file `READ_ONLY` with external access off, extension autoloading off and the configuration locked. Anything that reaches outside the database (`read_csv`, `COPY`, `ATTACH`, URLs as tables, ...) is unknown, so agents are asked every time.

Postgres, MySQL and MariaDB are tested in CI against real servers. Snowflake, Databricks, BigQuery and ClickHouse are planned for a later version.

**The desktop app** (`quarry-app`, on [`windlass-ui`](/concepts/desktop-app/)): a connection tree (workspaces, connections with their test status, schema, saved queries), a SQL editor that shows the statement's classification before it runs, a results grid that copies as TSV or JSON, query plans, approval cards for agents' calls, a command palette and settings. It uses the daemon when one runs (or can be started) and runs embedded otherwise. Every change is a Quarry action.

**For agents:** `quarry mcp` (or `quarry daemon run --mcp-http`, on `127.0.0.1:7378`) serves `connection.list`, `schema.describe`, `query.run`, `query.explain` and `query.list` by default, with the branch actions under `--tools all`. `quarry setup` configures Claude Code, Codex, Cursor and others, and `quarry approvals watch`, or the desktop app, answers what agents wait for.

The full reference is the [`quarry-core` README](https://github.com/windlass-rs/dispatcher/blob/main/crates/quarry-core/README.md).

## Notes

[source](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes)

Notes exists to measure how much work a new app is. The first version took about an hour of agent time; the plan budgets a day for a person new to the kernel. It is about 1,170 lines of code, tests excluded, and has no desktop app.
