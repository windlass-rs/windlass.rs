---
title: Products and identity
description: What differs between apps comes in through one Product type and one AppIdentity value.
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

## `AppIdentity`

The daemon and protocol take every product-specific name from one `AppIdentity` value the app passes in: machine and display names, config directory, environment variable prefix, keychain service prefix, socket file name, MCP server name and version. It is `const`-constructible, so an app defines it as a `const`:

```rust
use dispatcher_protocol::AppIdentity;

const QUARRY: AppIdentity =
    AppIdentity::new("quarry", "Quarry", "QUARRY", env!("CARGO_PKG_VERSION"));
assert_eq!(QUARRY.socket_env(), "QUARRY_SOCKET");
```

`new` uses the name for the config directory, keychain service and MCP server name, and `daemon.sock` for the socket; `with_config_dir`, `with_keychain_service`, `with_socket_file` and `with_mcp_server_name` change them. Dispatcher's identity, `DISPATCHER`, reproduces its old values exactly, so nothing changed for its users. Quarry doesn't use one yet: it runs embedded, without a daemon.

`AppIdentity` lives in `dispatcher-protocol` until that crate becomes `windlass-protocol` ([wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel), in progress). The MCP server and client take a `McpProduct` the same way; see [MCP](/concepts/mcp/).

The protocol handshake carries the server's name, from its identity, and the protocol version, so a client can tell which app it reached. The [app mesh](/app-mesh/) needs that.

## Open core

The `Entitlements` trait answers whether a named add-on feature is on. The open-source build installs `AllFeatures`, which says yes to everything. Kernel and app code must never branch on it: every local capability is free. Only optional add-on modules, kept in other repositories, may ask it before turning themselves on.
