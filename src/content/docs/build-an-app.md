---
title: Build an app (preview)
description: How an app is put together on Windlass today, based on Quarry. The API is not stable.
---

:::caution[Preview: the API is not stable]
`windlass-core` is not on crates.io, and its API changes from week to week. There is no project template yet. This page is an outline, based on how Quarry is built. Expect names and signatures to change until [wave 4](/roadmap/#wave-4-windlass-on-its-own).
:::

## Today: depend on it by path or git

`windlass-core` lives in the [dispatcher repository](https://github.com/windlass-rs/dispatcher/tree/main/crates/windlass-core). Quarry, the second app, is two crates in the same workspace ([`quarry-core`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-core) and [`quarry-cli`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-cli)). An app outside it would depend on the crate by git, pinned to a commit. A small example app that shows a new product takes about a day (identity, two actions, CLI, MCP) is planned for wave 2.

## The outline

### 1. Define the product

An uninhabited type that implements `Product`, plus aliases for the kernel's generic types. See [Products and identity](/concepts/products/).

```rust
pub enum Quarry {}
impl Product for Quarry { /* event type, approval texts, secret prefix */ }

pub type Registry = windlass_core::action::Registry<Quarry>;
pub type RegistryBuilder = windlass_core::action::RegistryBuilder<Quarry>;
```

### 2. Choose the event type

Wrap the kernel's events and add your own. Quarry's `QuarryEvent` is an untagged enum of `Kernel(Event)` and `Quarry(DomainEvent)`, with `QueryFinished` as its one domain event. See [Events and jobs](/concepts/events-and-jobs/).

### 3. Lay out the workspace as files

Keep the app's data in a folder of plain files that can live in git. Quarry's:

```
quarry.toml
connections/<name>.toml   # host, port, database, user, tags = ["prod"]
queries/**/*.sql          # saved queries
```

Passwords are never in these files. Write files through `windlass_core::toml_merge` so saves keep the user's comments and key order.

### 4. Write the actions

One type per capability, each with an id, schemas, a side effect and a handler. Quarry has eight: `connection.list`, `connection.test`, `schema.describe`, `query.run`, `query.explain`, `secret.set`, `secret.delete` and `workspace.init`. Share state with handlers as services (Quarry installs its `WorkspaceHandle` and its `SecretStore`). See [Actions and side effects](/concepts/actions/).

### 5. Write the policy and resolve targets

Implement `ApprovalPolicy::check_with_target`. Quarry's policy:

- lets the user's own clients (`Ui`, `Cli`) run anything
- denies agents every `secret.*` action
- classifies the SQL with `sqlparser` as read, write, DDL or unknown
- allows reads, asks for writes and DDL (remembered per connection and kind), and asks every time for SQL it can't classify
- always asks, and never remembers, on a connection tagged `prod`
- returns a `DbTarget` (connection, tags, kind, statement count, SQL) as `ApprovalTarget::new("database", target)`

Handlers then read `cx.approved_target::<DbTarget>()`, resolve again, and fail with `conflict` if the target changed during the approval. See [Callers and approvals](/concepts/approvals/#targets).

Defense in depth sits in the handler too: reads run in a read-only transaction, with a row limit and a statement timeout on by default.

### 6. Pick a secret store and an audit sink

Back `SecretStore` with the OS keychain, and add an environment store for CI. Install an `AuditSink` that masks inputs before it writes them. Quarry writes JSON Lines. Both are app code today. See [Secrets](/concepts/secrets/).

### 7. Build the registry

```rust
let mut builder = Registry::builder()
    .policy(QuarryPolicy::new(workspace_handle))
    .audit(JsonlAudit::new(path));
quarry_core::register(&mut builder, workspace, secrets)?;
let registry = builder.build();
```

### 8. Add the CLI

Quarry's CLI (`quarry`) is clap, one module per subcommand, and only invokes actions. It detects a coding agent from the environment and calls as `Caller::AgentCli { harness }`. Its exit codes match Dispatcher's: 0 ok, 1 failed, 2 usage or workspace error, 3 an approval nobody could answer.

### 9. Later: daemon, MCP and a desktop app

Quarry runs embedded only so far. With no daemon there is no approval broker, so an agent's call that needs approval fails with `approval_required`, exits 3, and tells the agent to ask the user to run the command in their own terminal. The daemon, the MCP server and a GPUI shell come from the kernel in [wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel).

## What still feels rough

Quarry keeps a list of every place the kernel got in its way: [`docs/plans/quarry-friction.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/quarry-friction.md). Open items include an invocation id, async target resolution with access to services, a reusable rule engine, per-call side effects, and keychain and environment stores in the kernel.
