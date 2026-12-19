---
title: Daemon
description: One background process per app and user serves the desktop app, the CLI and MCP clients.
---

The daemon is two kernel crates: `windlass-protocol` (the wire protocol, the `Backend` trait, the client and the server loop) and `windlass-daemon` (the lifecycle). Every name and path comes from the app's [`AppIdentity`](/concepts/products/#appidentity), so Dispatcher and Quarry each run their own daemon, on their own socket.

What the daemon serves, and what else it runs, is the app's: a `DaemonApp` gives it the registry and the backend, binds what the app serves besides the socket, and spawns the app's background tasks. Dispatcher's adds a file watcher, the browser bridge and the MCP HTTP endpoint. Quarry's adds nothing yet.

## One daemon, many clients

A long-lived per-user daemon owns the registry, background jobs and the event bus. App windows, CLI processes and MCP clients are all its clients:

```
 app window(s) ─┐
 CLI ───────────┤  JSON-RPC 2.0 over a local socket   ┌──────── daemon ────────┐
 MCP stdio ─────┼────────────────────────────────────▶│ registry · jobs ·      │
                │                                     │ events · approvals     │
 MCP clients ───┴── streamable HTTP on 127.0.0.1 ────▶└────────────────────────┘
```

- Every change is an event, so every window updates live.
- Approvals wait in the daemon, and any connected window or approvals console can answer them.
- Session grants last until the daemon restarts.

## Lifecycle

- The app or CLI starts the daemon on demand when its socket doesn't answer.
- A lock file keeps it to one per user and app.
- It keeps running while there are clients, jobs, pending approvals or app work, and exits after an idle timeout.
- A client of another build replaces an outdated, idle daemon.

The CLI side of this (spawning, connecting, `daemon start|stop|status`, the approvals console) is still in each app's CLI. Moving it into `windlass-cli` is in progress ([#102](https://github.com/windlass-rs/dispatcher/pull/102)).

## Embedded mode

CI and one-off scripts shouldn't need a daemon. Clients program against one `Backend` trait with two implementations: in-process and remote. Both go through `Registry::invoke`, so behavior is the same. In embedded mode nobody can answer an approval, so asks are denied with the product's message.

## Protocol

- JSON-RPC 2.0, newline-delimited, over a Unix socket in a user-only directory (mode 0700). Windows support is later.
- `initialize` declares the client's name and kind, which becomes its `Caller`. It is also where the protocol is versioned.
- Methods list and invoke actions, manage jobs and subscribe to events. Events arrive as notifications.
