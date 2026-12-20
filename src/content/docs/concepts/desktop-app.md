---
title: Desktop app
description: windlass-ui, the GPUI app shell, the daemon-first AppConnection, the settings frame, the data grid, the diff view and the approval cards.
---

A Windlass desktop app is one more client of the app's actions, next to the CLI and MCP. `windlass-ui` is the shell every app's window shares, on GPUI. Dispatcher's app and the Quarry and Capstan desktop apps run on it. Nothing in it names a product.

## `AppConnection`: the daemon first

`windlass_ui::connection::AppConnection` is the window's handle on the app's actions. At startup, `AppConnection::connect` picks the backend, in order:

1. `<PREFIX>_NO_DAEMON` is set (to anything but `0`): the embedded registry.
2. A daemon answers on the app's socket: use it.
3. Start one with `<cli> --socket <socket> daemon start`, using the app's CLI next to its executable or on `PATH`, and wait for it.
4. Fall back to the embedded registry the app supplies.

The daemon comes first because every client shares it: an agent's call through `<cli> mcp` that needs approval raises its card in the app's window. A daemon of another build is checked right after the handshake. An outdated, idle one is replaced through the bundled CLI, and a busy one is kept with a notice.

```rust
let options = ConnectOptions::new(NOTES, "notes", env!("CARGO_PKG_VERSION"), || {
    // the app's embedded backend, used when no daemon can be reached
});
let api = AppConnection::connect(options, &format!("app-{}", std::process::id()))?;
```

Every call runs as the window's `Caller::Ui` and returns a `'static` future that GPUI's `cx.spawn` can await: `invoke` (JSON), `call` (typed output), `spawn_job`, `subscribe` for events. Clones share one connection, so after `reconnect` every view talks to the new backend. `ConnectOptions::forward_secret_env` sends the app's `<PREFIX>_SECRET_*` variables with daemon calls, as the CLI does.

GPUI has its own executor, and most of the kernel's I/O needs tokio. `windlass_ui::runtime` bridges the two: `RuntimeBackend` wraps the embedded registry so every call runs on a small tokio runtime the app owns.

## The settings frame

`windlass_ui::settings::Settings` is the settings view every app starts from:

- **Where actions run.** Daemon or embedded, with buttons to switch (a switch emits `SettingsEvent::Reconnect`, and the app calls `AppConnection::reconnect`), the daemon's socket and the CLI binary.
- **Files.** The policy file and the audit log, from the app's `AppIdentity`, plus the paths the app adds.
- **The app's own sections** (`SettingsSection`: rows and a note).

Quarry's adds its approved-workspaces file and where passwords live. That second row comes from `windlass_keychain::SecretsChoice`: `<PREFIX>_SECRETS` picks the store (`keychain`, the default, then the `<PREFIX>_SECRET_*` variables; `env` for the variables only; `memory` for tests), and `product_secret_store` builds it the same way in the CLI, the daemon and the app.

Dispatcher's app runs on the same `AppConnection` but keeps its own Settings window. The plan's other settings sections (MCP clients, harness setup) and the brand theme are still planned. Today the shell uses gpui-component's dark theme.

## The rest of the shell

| Module | What it is |
|---|---|
| `approvals` | The approval cards: one per pending approval, from `ApprovalRequested` events and `approval.list`, gone on `ApprovalResolved` whoever answered. The buttons call `approval.respond` as the window's caller. The app's `ApprovalPresenter` adds what only it knows: caller labels, labelled details from the target (a connection, a statement kind, a production tag in the warning color), confirmations, and with `diff` a unified diff of what the call would change, drawn on the card. |
| `diff` | A read-only unified diff view: lines classified (headers, hunks, additions in green, removals in red) and drawn in a scrolling monospace box. The text is the app's own, so whatever it masked stays masked. `ui::open_diff_confirm_dialog` shows a diff in a confirm dialog. |
| `palette` | The command palette: the registry's actions plus the app's UI-only commands, behind a fuzzy filter. |
| `grid` | A data grid's model (columns and rows of JSON values, copies as TSV or JSON) and a virtualized grid widget for it. |
| `status` | Status-bar pieces: the lamp that says where actions run, the pending-approvals badge. |
| `ui` | The wrapper around gpui-component: widgets, dialogs (JSON, secret, text, confirm), notifications. It is the only module that imports gpui-component, which churns weekly. |

Shell views reach the backend through the `ActionClient` trait, which `AppConnection` implements. Code that reads events without knowing the app's event type, such as the approval cards, reads the kernel's events through `windlass_core::events::KernelEventView`.

The kernel also has `workspace.list` (`windlass_core::known_roots`): the workspaces the user approved, for a tree of workspaces in the app. It is for the user's own clients only.

## Every change is an action

The desktop app doesn't change state itself. Running a query, saving one or answering an approval is an action, so the CLI and agents can do the same through the same policy and audit. If the window needs something no action does, the app adds the action first.

[Build an app](/build-an-app/#12-a-desktop-app-optional) shows the connection and the settings for Notes. Quarry's app is the full example: [`crates/quarry-app`](https://github.com/windlass-rs/dispatcher/tree/main/crates/quarry-app). Capstan's, [`crates/capstan-app`](https://github.com/windlass-rs/dispatcher/tree/main/crates/capstan-app), uses the diff view twice: an agent's `resource.apply` shows its masked diff on the approval card, and the user's own apply shows the dry run's diff first, then confirms with the same diff.
