---
title: Products and identity
description: What differs between apps comes in through one Product type today, and one AppIdentity value later.
---

The kernel names no product. What differs between apps comes in from the outside.

## The `Product` trait

Each app implements `windlass_core::Product` on an uninhabited marker type:

```rust
enum Quarry {}

impl Product for Quarry {
    type Event = QuarryEvent;
    const NO_RESPONDER_MESSAGE: &'static str = "...";
    const APPROVAL_HINT: &'static str = "...";
    const NO_RESPONDER_REASON: &'static str = "...";
    const NO_RESPONDER_ADVICE: &'static str = "...";
    const SECRET_ENV_PREFIX: &'static str = "QUARRY_SECRET_";
}
```

| Item | What it is for |
|---|---|
| `type Event` | What the app's event bus carries: the kernel's events and the app's own. See [Events and jobs](/concepts/events-and-jobs/). |
| `NO_RESPONDER_MESSAGE` | The denial when an approval is needed and nobody can answer at all. |
| `APPROVAL_HINT` | Where to answer approvals. Added to the error when an approval expires, so an agent can tell its user. |
| `NO_RESPONDER_REASON`, `NO_RESPONDER_ADVICE` | Why an approval expired, and one sentence an agent should say to its user. |
| `SECRET_ENV_PREFIX` | The prefix of the app's secret variables. Only these reach a handler from a client's forwarded environment. |
| `caller_label` | How prompts name a caller ("Claude Code (via the CLI)"). Has a default. |
| `redact_input` | How approvals mask an input. Has a default. |

`Registry`, `RegistryBuilder` and `ApprovalBroker` take the product as a type parameter. Apps usually name them with aliases:

```rust
pub type Registry = windlass_core::action::Registry<Quarry>;
pub type RegistryBuilder = windlass_core::action::RegistryBuilder<Quarry>;
pub type ApprovalBroker = windlass_core::action::ApprovalBroker<Quarry>;
```

## `AppIdentity` (planned)

The daemon, protocol and MCP server still have Dispatcher's names in them: socket and lock paths, config directory, environment variable prefix, keychain service prefix, MCP server name. Wave 1 replaces those with one `AppIdentity` value the app passes in. Dispatcher's identity reproduces today's values exactly, so nothing changes for its users.

The plan also makes the protocol handshake carry the app identity and protocol version, so a client can tell which app it reached. The [app mesh](/app-mesh/) needs that.

## Open core

The `Entitlements` trait answers whether a named add-on feature is on. The open-source build installs `AllFeatures`, which says yes to everything. Kernel and app code must never branch on it: every local capability is free. Only optional add-on modules, kept in other repositories, may ask it before turning themselves on.
