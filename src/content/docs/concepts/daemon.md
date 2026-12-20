---
title: Daemon
description: One background process per app and user serves the desktop app, the CLI and MCP clients.
---

The daemon is two kernel crates: `windlass-protocol` (the wire protocol, the `Backend` trait, the client and the server loop) and `windlass-daemon` (the lifecycle). Every name and path comes from the app's [`AppIdentity`](/concepts/products/#appidentity), so Dispatcher, Quarry and the notes example each run their own daemon, on their own socket.

What the daemon serves, and what else it runs, is the app's: a `DaemonApp` gives it the registry and the backend, binds what the app serves besides the socket, and spawns the app's background tasks.

## `RegistryApp`: a daemon with no code

Most apps' daemons serve their registry and nothing else. `windlass_daemon::RegistryApp` is that `DaemonApp`, ready-made: `RegistryApp::new(registry)` serves it over a `RegistryBackend` on the current runtime (and returns an error, not a panic, outside one). With the `mcp-http` feature, `.with_mcp_http(product, config)` also serves MCP over streamable HTTP, bound before the socket so a bad address fails the start.

Apps on `windlass-cli`'s standard commands don't even write that: `<app> daemon run [--mcp-http [ADDR]]` is `windlass_cli::daemon::run_foreground`, which builds the app's `AppRuntime::daemon_registry()` on the daemon's runtime and runs it as a `RegistryApp`, with logging to stderr or the log file and the standard idle and upgrade rules. Quarry and the [notes example](/build-an-app/#9-the-daemon) work this way.

An app that runs more than its registry implements `DaemonApp` itself. Dispatcher's adds a file watcher, the browser bridge and the MCP HTTP endpoint.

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
- It keeps running while there are clients, jobs, pending approvals or app work, and exits after an idle timeout. Work that outlives the action that started it, such as Capstan's port forwards, is reported through the `BackgroundWork` registry service, which `RegistryApp` counts as busy: no idle exit and no replacement while it runs.
- A client of another build replaces an outdated, idle daemon. With the standard `daemon run`, only a daemon started on demand with default settings is replaced: one serving MCP over HTTP, or with its own idle timeout, is left alone.
- With the standard `daemon run`, MCP over HTTP turns the idle timeout off unless one is given, because HTTP clients hold no connection.
- A daemon that joins the [app mesh](/app-mesh/#discovery) writes a discovery entry once it listens and removes it when it exits.

The CLI side of this is in `windlass-cli`: spawning and connecting (`connect_or_start`), `daemon run|start|stop|restart|status`, and the approvals console (`approvals list|watch|allow|deny|grants|revoke`). With its `clap` feature these are ready-made subcommands.

## Embedded mode

A desktop app connects the same way, daemon first, through `windlass-ui`'s [`AppConnection`](/concepts/desktop-app/#appconnection-the-daemon-first), and falls back to its own embedded registry.

CI and one-off scripts shouldn't need a daemon. Clients program against one `Backend` trait with two implementations: in-process and remote. Both go through `Registry::invoke`, so behavior is the same. In embedded mode nobody can answer an approval, so asks are denied with the product's message.

## Protocol

- JSON-RPC 2.0, newline-delimited, over a Unix socket in a user-only directory (mode 0700). Windows support is later.
- `initialize` declares the client's name and kind, which becomes its `Caller`, and optionally its root (the workspace it works in), which actions read as `cx.client_root()`. It is also where the protocol is versioned.
- Methods list and invoke actions, manage jobs and subscribe to events. Events arrive as notifications.
