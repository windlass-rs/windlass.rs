---
title: MCP
description: An MCP server generated from the registry, and an MCP client whose tools become actions.
---

MCP is the `windlass-mcp` crate. An app configures it with a `McpProduct`: its [`AppIdentity`](/concepts/products/#appidentity) (the server name and version MCP clients see, and where the client's config file lives), the server instructions, the tool catalog (groups, hidden actions) and the approval hint. Dispatcher's `dispatch mcp`, Quarry's `quarry mcp` and the notes example's `notes mcp` all run on it.

## The server

The MCP server turns the registry into tools. The tool name is the action id, the tool's input schema is the action's, and every call goes through `Registry::invoke` as `Caller::Mcp { client }`. So MCP clients get the same validation, policy, approvals and audit as everyone else.

- **Few tools by default.** Tools are split into groups. Only the core group is listed unless the client asks for more. Fewer tools leave more of an agent's context for the work.
- **Hidden actions.** Actions MCP callers can't use are never listed: answering approvals, secrets, and anything only the user may do.
- **Compact.** Schemas are compact, there is no `outputSchema`, and results come back once, as compact JSON text.
- **Transports.** stdio, where the process proxies to the daemon (`windlass_cli::mcp::serve_stdio`), and streamable HTTP on `127.0.0.1`, served by the daemon, with a bearer token and an origin check against DNS rebinding. Every app on `windlass-cli`'s standard commands gets both: `<app> mcp` and `<app> daemon run --mcp-http [ADDR]` (`RegistryApp::with_mcp_http`, `windlass-daemon`'s `mcp-http` feature). Each app listens on a port of its own: Dispatcher 7377, Quarry 7378, the notes example 7379.
- **Hidden arguments.** An argument the client never needs to fill in can be hidden from a tool's schema, by action glob. The notes example hides `workspace` from every `note.*` tool, because the server knows the client's root.

## Client roots

One daemon serves every workspace of the user, so each call needs to say which one it is about. The client's root does that without a `workspace` argument on every call:

- **The CLI and `<app> mcp`** declare their directory as the client root in the protocol handshake. In-process, `RegistryBackend::with_client_root` does the same.
- **Over HTTP**, there is no connection to declare it on, so the client names it once in its endpoint URL: `http://127.0.0.1:7379/mcp?root=/Users/me/journal` (percent-encoded, absolute).
- **Actions** read it with `cx.client_root()`, and resolvers with the same method on their context. A root only names a default: the app's policy checks it like any workspace, so an agent may only use one the user approved.

## The client

The app can also be an MCP client. Servers listed in a config file connect in the background, and each of their tools becomes a run-time action named `mcp.<server>.<tool>`. Those actions go through the same policy and audit. The registry emits `ActionsChanged` when they come and go.

## One entry for every app

Each app has its own MCP server. With the [app mesh](/app-mesh/#one-mcp-entry), `windlass mcp` is one optional server in front of every running app's: tools are named `<app>.<tool>` (`quarry.query.run`), and each call still runs in its own app's daemon, as the real client, through that app's rules.

## Setup helpers

`windlass-cli` writes client configs for Claude Code, Codex, Cursor and others. `<app> mcp config --client <client>` prints the snippet, `--apply` merges it after showing a diff, and `<app> setup` finds the coding agents on the machine and offers to configure each. Dispatcher, Quarry and the notes example all have them.
