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

An app whose approvals are answered in a terminal (`<program> approvals watch`) can have the kernel write the five texts:

```rust
impl Product for Notes {
    type Event = windlass_core::events::Event;
    windlass_core::cli_product_texts!(program: "notes", env_prefix: "NOTES");
}
```

`Registry`, `RegistryBuilder` and `ApprovalBroker` take the product as a type parameter. Apps usually name them with aliases:

```rust
pub type Registry = windlass_core::action::Registry<Quarry>;
pub type RegistryBuilder = windlass_core::action::RegistryBuilder<Quarry>;
pub type ApprovalBroker = windlass_core::action::ApprovalBroker<Quarry>;
```

## `AppIdentity`

The daemon, the protocol and MCP take every product-specific name from one `windlass_protocol::AppIdentity` value the app passes in. It is `const`-constructible, so an app defines it as a `const`. Quarry's:

```rust
use windlass_protocol::AppIdentity;

pub const QUARRY: AppIdentity =
    AppIdentity::new("quarry", "Quarry", "QUARRY", env!("CARGO_PKG_VERSION"))
        .with_socket_file("quarry.sock")
        .with_release_build_env(option_env!("QUARRY_RELEASE_BUILD"));
```

| Field | What it is for |
|---|---|
| `name` | Lowercase machine name: the server name in the protocol handshake and `daemon.status`, and the daemon's thread names. |
| `display_name` | The name people read in messages and window titles, and the title of the app's MCP server. |
| `config_dir` | The per-user directory for the socket, state (the audit log) and config files (the MCP client's server list). |
| `env_prefix` | The prefix of every environment variable: `<PREFIX>_SOCKET`, `<PREFIX>_SECRET_*`, `<PREFIX>_CALLER`, ... |
| `keychain_service` | The prefix of the OS keychain services the app's secrets live in. |
| `socket_file` | The socket's file name; the lock, log and token files are named after it. Default `daemon.sock`. |
| `mcp_server_name` | The name the app's MCP server reports to MCP clients. |
| `version` | The app's version, reported in the handshake and to MCP clients, and compared on upgrades. |
| `release_build` | Whether this is a release build, which decides how the build id is made. Default `false`; usually set from a variable the release workflow sets at compile time. |

`new` uses the name for the config directory, keychain service and MCP server name. `with_config_dir`, `with_keychain_service`, `with_socket_file`, `with_mcp_server_name` and `with_release_build(_env)` change the rest. Helpers derive the rest of the names: `socket_env()`, `secret_env_prefix()`, `caller_env()`, `state_dir()`, `audit_path()`, `default_socket_path()`.

Paths with an override: each is `$<PREFIX>_<SUFFIX>` when that is set and not empty, else a default location.

| Helper | Override | Default |
|---|---|---|
| `policy_path()` | `<PREFIX>_POLICY_FILE` | `policy.toml` in the app's config directory |
| `audit_log_path()` | `<PREFIX>_AUDIT_LOG` | `audit.jsonl` in the state directory |
| `known_roots_path()` | `<PREFIX>_KNOWN_ROOTS` | `known-roots.json` in the app's config directory |
| `config_file(suffix, file)` | `<PREFIX>_<suffix>` | `file` in the app's config directory |
| `state_file(suffix, file)` | `<PREFIX>_<suffix>` | `file` in the state directory |

`known_roots_path()` is the file [`KnownRoots`](/concepts/approvals/#what-the-user-confirmed) reads. A [`TrustedFingerprints`](/concepts/approvals/#what-the-user-confirmed) file goes next to it through `config_file`: Quarry's is `config_file("TRUSTED_CONNECTIONS_FILE", "trusted-connections.json")`. Both are outside every workspace on purpose, so an agent that edits files in a workspace can't change them.

Dispatcher's identity, `DISPATCHER`, reproduces its old values exactly, so nothing changed for its users. The MCP server and client take the identity inside a `McpProduct`; see [MCP](/concepts/mcp/).

The protocol handshake carries the server's name, from its identity, and the protocol version, so a client can tell which app it reached. The [app mesh](/app-mesh/) checks both before a cross-app call.

## Open core

The `Entitlements` trait answers whether a named add-on feature is on. The open-source build installs `AllFeatures`, which says yes to everything. Kernel and app code must never branch on it: every local capability is free. Only optional add-on modules, kept in other repositories, may ask it before turning themselves on.
