---
title: Principles
description: Two rules for what goes in the kernel and what goes in an app. Apps are their domain; extensions are not obligations.
---

Two rules decide where code goes. Both are from the plan, [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md).

## Apps are their domain

Anything that isn't about the app's subject belongs in Windlass. For Dispatcher that subject is requests, HTTP and the browser. For Quarry it's connections, SQL, engines and its rules. When a second app would need the same code, the code goes into a kernel crate (or an opt-in extension), not into both apps.

The measure is how much of each app is not domain code, and every wave should shrink it. In wave 3 the [notes example](/build-an-app/)'s CLI, daemon and MCP glue went from 572 lines to 231, most of them its own note commands, and Quarry's from 1,374 to 395.

## Extensions are not obligations

A Windlass app needs nothing but its registry. Everything generated from the registry's specs is an extension the app opts into, as a separate crate or a cargo feature, never a kernel requirement:

- a schema export of every action's id, side effect and input and output schemas, from which anyone can generate clients with existing tools
- reference docs generated from the registry, like Dispatcher's
- a typed Rust client, if the [app mesh](/app-mesh/)'s cross-app calls need one
- SDKs in other languages or an OpenAPI document, only once a real consumer asks

None of these is built yet. The same goes for what exists: `windlass-cli`'s standard commands are its `clap` feature, MCP over HTTP is `windlass-daemon`'s `mcp-http` feature, and an app with no secrets leaves `windlass-keychain` out.
