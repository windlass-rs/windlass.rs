---
title: Apps
description: The apps built on Windlass, and where each one stands.
---

Each API in the kernel is shaped by more than one app before it is called stable. Apps get their sites under windlass.rs (`<app>.windlass.rs`) rather than a domain each, until one earns its own.

| App | What it is | State |
|---|---|---|
| [Dispatcher](https://dispatche.rs) | An HTTP client, CLI and MCP server with a browser bridge. Your coding agent sends requests through it; you approve by host, environment and method, and secrets stay in the OS keychain. The app Windlass was extracted from. | Released, at [dispatche.rs](https://dispatche.rs) |
| [Quarry](#quarry) | A database client: SQLite, Postgres, MySQL and MariaDB, Neon branches, and DuckDB as an opt-in build feature. A desktop app, a CLI, a daemon and an MCP server. Statements are classified as read, write, DDL or unknown; agents may read, the rest asks, and connections tagged `prod` always ask. Passwords go only to the server you confirmed. | Not released. On `main` in the dispatcher repository; its site will be `quarry.windlass.rs` |
| [Capstan](#capstan) | A Kubernetes console your coding agent can't hurt prod with. Every call names its cluster context; reads are free, changes show a diff and ask, prod asks every time, agents never exec on prod, and Secret values never reach the model. A CLI, a daemon, an MCP server and a desktop app; it lends port forwards to Dispatcher and Quarry. | Built, not released. On `main` in the dispatcher repository; its site will be `capstan.windlass.rs` |
| [Notes](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes) | The worked example: Markdown notes, a CLI, a daemon, MCP and a policy that keeps notes tagged `private` from every agent, built only on `windlass-*` crates. | An example, never released. [Build an app](/build-an-app/) walks through it |

All four join the [app mesh](/app-mesh/): `windlass approvals` answers their approvals in one place, and `windlass mcp` serves their tools under one MCP entry.

## Dispatcher

[dispatche.rs](https://dispatche.rs) · [source](https://github.com/windlass-rs/dispatcher)

Dispatcher stays at dispatche.rs: the installer, the Homebrew formulas and the browser extension already point there. Nothing changes for its users as the kernel is extracted: the same files, paths, keychain entries, CLI and MCP tool names.

## Quarry

[source](https://github.com/windlass-rs/dispatcher/tree/main/crates) (`crates/quarry-core`, `quarry-cli`, `quarry-daemon`, `quarry-app`)

:::caution[Not released]
Quarry has no release, no installer and no site yet. Build it from the dispatcher repository. Its own repository, release flow and `quarry.windlass.rs` are [planned](/roadmap/#wave-3-domain-only-apps-quarry-desktop-and-v01).
:::

Quarry is the second app, built while the kernel was extracted. It runs on the same kernel APIs as Notes: `EnginePolicy`, the standard CLI commands, `RegistryApp`, `AppConnection` and the app mesh.

**What it does.** A workspace is `quarry.toml`, `connections/<name>.toml` and saved queries in `queries/**/*.sql`, in a folder you can put in git. Passwords and Neon API keys live only in the secret store: the OS keychain, or `QUARRY_SECRET_*` variables in CI. Its actions are `connection.list|add|test`, `schema.describe`, `query.run|explain|list|get|save`, `workspace.init|add`, `connection.trust`, `secret.set|delete`, Neon's `branch.list|create|delete|reset` and `connection.use_branch`, plus the kernel's `approval.*` and `policy.*`.

**Safety, in layers.**

1. **Classification.** Each statement is read, write, DDL or unknown, parsed with `sqlparser` in the engine's dialect. A call to a built-in function with side effects (`pg_terminate_backend`, MySQL's `SLEEP`, DuckDB's file readers, ...) makes it unknown, so agents are asked every time. So does anything that reaches the database server's files, programs or other servers, or hands out privileges, since a session grant for writes or DDL must never cover it: `COPY ... TO/FROM PROGRAM` and `COPY` to or from a server file, `CREATE EXTENSION`, foreign tables, functions in C or an untrusted language, roles, MySQL's `LOAD DATA` and `FEDERATED` tables.
2. **Read-only execution.** Reads run in a read-only session or file, so a misjudged write fails. DuckDB runs inside Quarry, so agents' writes get its sandbox too: no files, URLs, other databases or extension autoloading.
3. **The policy.** Rules on the kernel's engine, as data: agents may read; writes and DDL ask (a session grant covers that connection and kind); unknown statements and anything on a connection tagged `prod` ask every time. Secrets, approvals and the rules themselves are the user's. Agents only use workspaces the user created or approved. The SQL that runs is the SQL the approval showed, checked by its SHA-256.
4. **Trusted connections.** For the agent that can write your files without running anything: each connection's fingerprint (engine, user, host, port, database, Neon project) is recorded outside the workspace, in the kernel's [`TrustedFingerprints`](/concepts/approvals/#what-the-user-confirmed). A password or Neon API key is sent only while the connection still matches; after a change, nobody's call sends it until you run `quarry connection trust NAME`, which agents can't. Your `prod` tags are pinned there, so deleting one from the file doesn't stop it counting.
5. **Limits.** Row limits and statement timeouts, enforced on the server where the engine can.

Layers 1, 2 and 4 were tightened after an independent review ([#128](https://github.com/windlass-rs/dispatcher/pull/128)); see the [threat model](/security/#findings-from-the-independent-review).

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
- **Neon branches** through the Neon API, with rules as data: agents may list branches, create, delete and reset `agent/*` branches, and delete or reset ones they created in the session, without asking. Other names ask, creating a branch from a `prod` connection asks every time, and the default branch is never deleted or reset by an agent. Pointing a connection at a branch (`connection.use_branch`) asks every time. An agent tests a migration on a throwaway branch, then you apply it.
- **DuckDB** is opt-in: DuckDB is C++ built from source (about 3 minutes of release build and 45 MB of binary), so it is the `duckdb` cargo feature (`cargo build -p quarry-cli --features duckdb`), off by default. Reads open the file `READ_ONLY` with external access off, extension autoloading off and the configuration locked; agents' writes run with the same sandbox, read-write. Anything that reaches outside the database (`read_csv`, `COPY`, `ATTACH`, URLs as tables, ...) is unknown, so agents are asked every time.

Postgres, MySQL and MariaDB are tested in CI against real servers, and DuckDB in its own job. Snowflake, Databricks, BigQuery and ClickHouse are planned for a later version.

**The desktop app** (`quarry-app`, on [`windlass-ui`](/concepts/desktop-app/)): a connection tree (workspaces, connections with their test status, schema, saved queries), a SQL editor that shows the statement's classification before it runs, a results grid that copies as TSV or JSON, query plans, approval cards for agents' calls, a command palette and settings. It uses the daemon when one runs (or can be started) and runs embedded otherwise. Every change is a Quarry action.

**For agents:** `quarry mcp` (or `quarry daemon run --mcp-http`, on `127.0.0.1:7378`) serves `connection.list`, `schema.describe`, `query.run`, `query.explain` and `query.list` by default, with the branch actions under `--tools all`. `quarry setup` configures Claude Code, Codex, Cursor and others, and `quarry approvals watch`, or the desktop app, answers what agents wait for.

The full reference is the [`quarry-core` README](https://github.com/windlass-rs/dispatcher/blob/main/crates/quarry-core/README.md).

## Capstan

[source](https://github.com/windlass-rs/dispatcher/tree/main/crates) (`crates/capstan-core`, `capstan-cli`, `capstan-app`, `capstan-api`) · [plan](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/capstan.md)

:::caution[Built, not released]
Capstan's CLI, daemon, MCP server and desktop app are on `main` ([#127](https://github.com/windlass-rs/dispatcher/pull/127), [#131](https://github.com/windlass-rs/dispatcher/pull/131), [#132](https://github.com/windlass-rs/dispatcher/pull/132)). It has no release, no installer and no site yet. Build it from the dispatcher repository: `cargo build -p capstan-cli`, and `cargo run -p capstan-app` for the desktop app. Its own repository and release are [planned](/roadmap/#capstan).
:::

**The Kubernetes console your coding agent can't hurt prod with.** Clusters have a real prod, the dangerous verbs (delete, scale to 0, exec, apply, reading Secrets) are well known, and kubectl's implicit current context is a known footgun. Kubernetes MCP servers today mostly offer process-wide switches such as read-only mode, without per-call approvals, targets or an audit log. Capstan is the third app on the kernel, picked because its safety model matters most there.

**What it does.** Contexts come from your kubeconfig (`$KUBECONFIG` or `~/.kube/config`, re-read on every call, exec and OIDC auth included).

- **Reads:** `context.list`, `resource.list` (compact tables), `resource.get` (YAML or JSON, `managedFields` dropped), `log.read`, `event.list`, `resource.diff` (a server-side dry run, as a unified diff) and `port.list`.
- **Changes, gated by the policy:** `resource.apply` (server-side apply; `dry_run` returns the diff), `resource.delete`, `workload.scale`, `workload.restart` and `rollout.undo`.
- **Commands in pods:** `pod.exec` runs a command in a container without a terminal, through kube's exec stream. It takes a pod, or one running pod of `deployment/api` or `svc/api`, an argv, optional stdin and a timeout (30 s by default, at most 10 minutes). It returns stdout, stderr and the exit code; each stream is cut at 64 KiB, and on a timeout the output so far is kept. Interactive `exec -it` isn't built: Capstan points you to `kubectl exec -it`.
- **Port forwards:** `port.forward` binds `127.0.0.1` only, on a free port or the one you ask for, to a pod, a Service (mapped through its `targetPort`) or a workload. Asking again for the same target returns the running forward. A forward stops on `port.stop`, when its pod goes away, or after 30 minutes without a connection (`idle_timeout`, at most 24 hours). Forwards run in the daemon and keep it busy, so it doesn't exit idle or get replaced while one runs.
- **User-only:** `resource.reveal` (a Secret's values) and `context.tag`.

The CLI is `capstan contexts|get|describe|logs|events|diff|apply|delete|scale|restart|undo|exec|forward|forwards|tag|reveal` plus the kernel's standard commands. `capstan exec` exits with the command's exit code. `capstan forward` uses the daemon, starting it if needed, so the forward outlives the command. You get the kubeconfig's current context by default; agents must name one with `--context`.

**Safety model.**

- **Prod.** A context is prod when you tag it `prod` or `production` in `capstan.toml`, else when its name or server URL contains `prod` (or always, with `unknown_is_prod`). Tags are bound to the context's fingerprint, its server URL and kubeconfig user: a repointed context loses its tags, and a stale `prod` tag still counts, so stale tags only make things stricter.
- **Protected namespaces.** `kube-system`, `kube-public`, `kube-node-lease` and any you add: agents never change anything there, run commands in its pods or forward ports to them.
- **Secrets never reach the model.** A Secret's `data` and `stringData`, kubectl's last-applied annotation and credential-looking env literals are masked for every caller, in outputs, diffs (`•••• (changed)`), approvals and the audit log. References (`secretKeyRef`, `envFrom`) stay readable. `pod.exec` output is masked too: the values of every Secret the pod references, and the value on any `NAME=value` line whose name looks like a credential.
- **What an exec leaves behind.** Approvals and the audit log never record stdin, only its length. Command arguments that look like credentials (`--password=x`, `--token x`, `DB_PASSWORD=x`, `Authorization: Bearer x`, also inside `sh -c` scripts) are masked. The audit log masks inputs the way the approvals do (the kernel's `FileAudit::for_product`).
- **Approvals show what will change.** Each call's target names the context (and whether it is prod), cluster, user, namespaces, object and verb, with a summary from the cluster (`replicas 3 → 0`, `update deployment/api: +2 −2 lines`, the masked command for an exec); for an apply, `approvals watch` and the desktop app show the masked diff. The handler refuses if the context was repointed while the call waited.

| Rule | What | Decision for agents |
|---|---|---|
| `fixed:approvals`, `fixed:policy`, `fixed:secrets`, `fixed:reveal`, `fixed:tag` | `approval.*`, `policy.*`, `secret.*`, `resource.reveal`, `context.tag` | deny |
| `fixed:protected` | any change in a protected namespace (not a dry run) | deny |
| `fixed:protected-access` | `pod.exec` or `port.forward` in a protected namespace | deny |
| `fixed:prod-delete` | `resource.delete` on prod | deny |
| `fixed:prod-exec` | `pod.exec` on prod | deny; you can run `capstan exec` yourself |
| `builtin:dry-run` | `resource.apply` with `dry_run` | allow |
| `builtin:prod-logs` | `log.read` on prod | ask; a session grant covers that context and namespace |
| `builtin:reads` | every other read, `port.list` included | allow |
| `builtin:prod-changes` | any change on prod | ask every time, with the diff |
| `builtin:bulk-delete` | a selector delete matching more than one object | ask every time |
| `builtin:changes` | other changes | ask; a session grant covers that context and verb |
| `builtin:exec` | `pod.exec` elsewhere | ask every time, showing the masked command |
| `builtin:prod-forward` | `port.forward` on prod | ask every time |
| `builtin:forward` | `port.forward` elsewhere | ask; a session grant covers that context, namespace and target |
| `builtin:port-stop` | `port.stop` of forwards the caller started | allow |
| `builtin:port-stop-others` | `port.stop` of a forward someone else started | ask; a session grant covers that forward |

Your own commands, in the CLI or the desktop app, run everything. The table is pinned by a test ([`policy_table.txt`](https://github.com/windlass-rs/dispatcher/blob/main/crates/capstan-core/tests/policy_table.txt): 3 contexts × 2 namespaces × 16 calls × 3 callers). The default tests run against a small fake Kubernetes API that speaks kube's exec and port-forward protocols; a `capstan (kind)` CI job runs the real-cluster suite against kind.

**For agents:** `capstan mcp` (or `capstan daemon run --mcp-http`, on `127.0.0.1:7380`) serves a core group of seven tools: `context.list`, `resource.list`, `resource.get`, `log.read`, `resource.apply` (its description says to dry-run first), `port.forward` and `port.stop`. `--tools core,ops` adds `pod.exec`, the other changes, `resource.diff`, `event.list` and `port.list`. `capstan setup` configures Claude Code, Codex, Cursor and others, and `capstan help agents` prints a short guide for coding agents: what is free, what asks, dry-run first, how prod works and what is never allowed. The daemon joins the [app mesh](/app-mesh/).

**The desktop app** (`capstan-app`, on [`windlass-ui`](/concepts/desktop-app/)) calls only Capstan's actions, as you, through the daemon when one runs or can be started, and embedded otherwise.

- **Context picker** (⌘⇧K). The context is always in the header, with a red **PROD** badge for a tagged context or a yellow **PROD?** for one that is prod by its name or URL. Switching is an explicit "Use".
- **Resource browser.** Pods, Deployments, StatefulSets, Services, ConfigMaps, Secrets, Ingresses, Jobs, Nodes and Events in a virtualized grid, refreshed every 5 seconds while the window is drawn.
- **Detail.** YAML with Secret values masked, events, logs (follow by polling) and exec. Revealing a Secret asks first.
- **Changes.** Scale (`replicas 3 → 5` in the confirm), restart and undo; delete asks you to type the object's name on prod. Apply shows the server's dry-run diff first, and the confirm shows the same diff.
- **Port forwards**, with "Open in browser" and Stop. They run in the daemon, so they outlive the window.
- **Approval cards** for agents' calls, with the context, PROD and its reason, and for an apply the masked diff, colored.

Not built yet: watches instead of polling, an interactive shell, and CRD kinds in the browser (they work from the palette).

**Next.** Capstan's own repository, release and site. With Dispatcher and Quarry, Capstan already works on the mesh: see [Working together](/app-mesh/#working-together).

## Notes

[source](https://github.com/windlass-rs/dispatcher/tree/main/examples/notes)

Notes exists to measure how much work a new app is. The first version took about an hour of agent time; the plan budgets a day for a person new to the kernel. It is about 1,170 lines of code, tests excluded, and has no desktop app.
