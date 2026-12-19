---
title: Daemon
description: One background process per app and user serves the desktop app, the CLI and MCP clients. Moving into the kernel.
---

:::note[Moving in]
The daemon and its protocol are in Dispatcher today, as `dispatcher-daemon` and `dispatcher-protocol`. They no longer hard-code Dispatcher's names and paths: the app passes in an [`AppIdentity`](/concepts/products/#appidentity). Moving them into the kernel as `windlass-daemon` and `windlass-protocol` is in progress ([wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel)). What follows is how they work in Dispatcher.
:::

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
- A lock file keeps it to one per user.
- It keeps running while there are jobs or clients, and exits after an idle timeout.
- A client of another build replaces an outdated, idle daemon.

## Embedded mode

CI and one-off scripts shouldn't need a daemon. Clients program against one `Backend` trait with two implementations: in-process and remote. Both go through `Registry::invoke`, so behavior is the same. In embedded mode nobody can answer an approval, so asks are denied with the product's message.

## Protocol

- JSON-RPC 2.0, newline-delimited, over a Unix socket in a user-only directory (mode 0700). Windows support is later.
- `initialize` declares the client's name and kind, which becomes its `Caller`. It is also where the protocol is versioned.
- Methods list and invoke actions, manage jobs and subscribe to events. Events arrive as notifications.
