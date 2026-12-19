---
title: MCP
description: An MCP server generated from the registry, and an MCP client whose tools become actions. Moving into the kernel.
---

:::note[Moving in]
The MCP server and client are in Dispatcher today, as the `dispatcher-mcp` crate. Their names and rules are already configuration the app passes in: a `McpProduct` holds the identity the server and client report (`McpIdentity`), the server instructions, the tool catalog (groups, hidden actions) and where the client's config file is (`ClientConfigLocation`). Moving the crate into the kernel as `windlass-mcp` is in progress ([wave 2](/roadmap/#wave-2-kernel-crates-and-quarry-on-the-kernel)). What follows is how it works in Dispatcher.
:::

## The server

The MCP server turns the registry into tools. The tool name is the action id, the tool's input schema is the action's, and every call goes through `Registry::invoke` as `Caller::Mcp { client }`. So MCP clients get the same validation, policy, approvals and audit as everyone else.

- **Few tools by default.** Tools are split into groups. Only the core group is listed unless the client asks for more. Fewer tools leave more of an agent's context for the work.
- **Hidden actions.** Actions MCP callers can't use are never listed: answering approvals, secrets, and anything only the user may do.
- **Compact.** Schemas are compact, there is no `outputSchema`, and results come back once, as compact JSON text.
- **Transports.** stdio, where the process proxies to the daemon, and streamable HTTP on `127.0.0.1`, served by the daemon, with a bearer token and an origin check against DNS rebinding.

## The client

The app can also be an MCP client. Servers listed in a config file connect in the background, and each of their tools becomes a run-time action named `mcp.<server>.<tool>`. Those actions go through the same policy and audit. The registry emits `ActionsChanged` when they come and go.

## Setup helpers

Dispatcher writes client configs for Claude Code, Codex, Cursor and others (`dispatch mcp config`, `dispatch setup`). How much of that becomes kernel code is open.
