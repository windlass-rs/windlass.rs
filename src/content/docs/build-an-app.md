---
title: Build an app (preview)
description: How an app is put together on Windlass today, based on Quarry. The API is not stable.
---

:::caution[Preview: the API is not stable]
No `windlass-*` crate is on crates.io, and the API changes from week to week. There is no project template and no example app yet. This page is an outline, based on how Quarry is built. Expect names and signatures to change until [wave 4](/roadmap/#wave-4-windlass-on-its-own).
:::

## Today: depend on it by path or git

The kernel crates live in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates), under `crates/windlass-*`. Quarry, the second app, is three crates in the same workspace:

| Crate | What it holds | Kernel crates it uses |
|---|---|---|
| [`quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core) | The product, actions, policy, target resolvers, audit masking | `windlass-core` |
| [`quarry-daemon`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-daemon) | The `QUARRY` identity, the daemon, the MCP preset | `windlass-protocol`, `windlass-daemon`, `windlass-mcp` |
| [`quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli) | The `quarry` binary | `windlass-cli`, `windlass-keychain` |

An app outside the repository would depend on these crates by git, pinned to a commit. A small example app that shows a new product takes about a day (identity, two actions, CLI, MCP) is planned for [wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel).

## The outline

### 1. Define the product and its identity

An uninhabited type that implements `windlass_core::Product`, plus aliases for the kernel's generic types. See [Products and identity](/concepts/products/).

```rust
pub enum Quarry {}
impl Product for Quarry { /* event type, approval texts, secret prefix */ }

pub type Registry = windlass_core::action::Registry<Quarry>;
pub type RegistryBuilder = windlass_core::action::RegistryBuilder<Quarry>;
pub type ApprovalBroker = windlass_core::action::ApprovalBroker<Quarry>;
```

The daemon, protocol and MCP crates take a `windlass_protocol::AppIdentity`: names, paths, the variable prefix, the keychain service. Quarry's is `QUARRY`, in `quarry-daemon`.

### 2. Choose the event type

Wrap the kernel's events and add your own. Quarry's `QuarryEvent` is an untagged enum of `Kernel(Event)` and `Quarry(DomainEvent)`, with `QueryFinished` as its one domain event. See [Events and jobs](/concepts/events-and-jobs/).

### 3. Lay out the workspace as files

Keep the app's data in a folder of plain files that can live in git. Quarry's:

```
quarry.toml
connections/<name>.toml   # engine, host, port, database, user, path, tags = ["prod"]
queries/**/*.sql          # saved queries
```

Passwords are never in these files. Write files through `windlass_core::toml_merge` so saves keep the user's comments and key order.

### 4. Write the actions

One type per capability, each with an id, schemas, a side effect and a handler. Quarry's: `connection.list`, `connection.test`, `connection.add`, `schema.describe`, `query.run`, `query.explain`, `query.list`, `query.save`, `secret.set`, `secret.delete`, `workspace.init` and `workspace.add`, plus the `approval.*` and `policy.*` actions. Share state with handlers as services (Quarry installs its `WorkspaceHandle`, its known workspaces and its `SecretStore`). See [Actions and side effects](/concepts/actions/).

### 5. Write the rules, resolvers and policy

Implement `windlass_core::policy::Rule` for your rule type, with a `Condition` for each key your rules support, and wrap a `PolicyEngine` of it in your `ApprovalPolicy`. Ship fixed and built-in rules as TOML; the user's policy file goes between them. See [the rule engine](/concepts/approvals/#the-rule-engine).

Quarry's rules:

- let the user's own clients (`Ui`, `Cli`) run anything
- deny agents every `secret.*`, `approval.*` and `policy.*` action, and any workspace the user hasn't approved for agents
- allow reads, and ask for writes and DDL (remembered per connection and kind)
- ask every time for SQL it can't classify, or that calls a function with side effects such as `pg_terminate_backend`
- always ask, and never remember, on a connection tagged `prod` or `production`

Register a `TargetResolver` per action. Quarry's works out the workspace, the connection and its tags and, for `query.run`, the statement kind (classified with `sqlparser`), and returns a `DbTarget` as `ApprovalTarget::new("database", target)`. A `query.run` whose SQL writes reports that with `with_effect`. Handlers then read `cx.approved_target::<DbTarget>()`, resolve again, and fail with `conflict` if the target changed during the approval. See [Callers and approvals](/concepts/approvals/#targets).

Defense in depth sits in the handler too: reads run read-only, with a row limit and a statement timeout on by default. On Postgres the row limit stops the server, through a cursor.

### 6. Pick a secret store and an audit sink

Chain `windlass_keychain::KeychainSecretStore` with `windlass_core::secrets::EnvSecretStore` for CI (`windlass_keychain::secret_chain` does both). Install a `windlass_core::file_audit::FileAudit` at `AppIdentity::audit_path()`, and mask inputs before they are written. Quarry also masks SQL literals. See [Secrets](/concepts/secrets/) and [Audit](/concepts/approvals/#audit).

### 7. Build the registry

```rust
let mut builder = Registry::builder().policy(policy);
builder = builder.shared_audit(audit);
builder = builder.approvals(broker); // in the daemon
quarry_core::register(&mut builder, workspace, secrets, known)?;
let registry = builder.build();
```

### 8. Add the daemon and MCP

Implement `windlass_daemon::DaemonApp` for your app: the registry, the backend, and anything else the daemon runs. Install an interactive `ApprovalBroker` there, so an agent's call that needs approval waits for the user instead of failing. Describe your MCP server with a `windlass_mcp::McpProduct` (identity, instructions, tool groups, hidden actions) and serve it on stdio from your CLI. See [Daemon](/concepts/daemon/) and [MCP](/concepts/mcp/).

### 9. Add the CLI

Quarry's CLI (`quarry`) is clap, one module per subcommand, and only invokes actions. It uses `windlass-cli` to detect a coding agent from the environment (then it calls as `Caller::AgentCli { harness }`), to map errors to exit codes (0 ok, 1 failed, 2 usage or workspace error, 3 an approval nobody could answer, 130 Ctrl-C) and to refuse commands only the user may run. By default it uses a running daemon and otherwise runs embedded, without starting one.

The CLI's daemon wiring and approvals console are still Quarry's own code, modelled on Dispatcher's. Moving them into `windlass-cli` is in progress ([#102](https://github.com/windlass-rs/dispatcher/pull/102)).

### 10. Later: a desktop app

`windlass-ui` has the pieces: the command palette, approval cards and the status bar. Quarry's desktop app is [wave 3](/roadmap/#wave-3-quarry-desktop-and-v01).

## What still feels rough

Quarry keeps a list of every place the kernel got in its way: [`docs/plans/quarry-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/quarry-friction.md). Open items include the approval actions, the CLI's daemon wiring and MCP config writer (all three in progress), resolver errors that fail the call, and audit records lost at exit.
