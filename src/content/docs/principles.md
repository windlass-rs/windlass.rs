---
title: Principles
description: Two rules for what goes in the kernel and what goes in an app. Apps are their domain; extensions are not obligations.
---

Two rules decide where code goes. Both are from the plan, [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md).

## Apps are their domain

Anything that isn't about the app's subject belongs in Windlass. For Dispatcher that subject is requests, HTTP and the browser. For Quarry it's connections, SQL, engines and its rules. For Capstan it's contexts, Kubernetes objects and its rules. When a second app would need the same code, the code goes into a kernel crate (or an opt-in extension), not into both apps.

The measure is how much of each app is not domain code, and every wave should shrink it. In wave 3 the [notes example](/build-an-app/)'s CLI, daemon and MCP glue went from 572 lines to 231, most of them its own note commands, and Quarry's from 1,374 to 395. Then the desktop app's daemon connection, settings frame and runtime bridge moved into `windlass-ui`, which took Quarry's desktop app from 3,213 lines to 2,790.

## Extensions are not obligations

A Windlass app needs nothing but its registry. Everything built on top of it is an extension the app opts into, as a separate crate, a cargo feature or one builder call, never a kernel requirement. This is now how the kernel is built, not only a rule for later:

- **Generated docs** ([#114](https://github.com/windlass-rs/dispatcher/pull/114)). `<app> actions export` writes every action's id, side effect and JSON Schemas to one file, from which anyone can generate clients with existing tools. Reference pages come from a separate crate, [`windlass-docs`](/concepts/generated-docs/), that Notes and Quarry depend on and an app without docs leaves out.
- **The app mesh** ([#117](https://github.com/windlass-rs/dispatcher/pull/117)). An app joins with `CliApp::with_mesh(true)`; one that doesn't is invisible to it. The `windlass` command is its own crate, `windlass-mesh`, and every app keeps its own daemon, MCP server and approvals console. The typed client the mesh's cross-app calls use, `Client::call::<A>`, is a method on the protocol's client, not a code generator.
- **What already existed** works the same way: `windlass-cli`'s standard commands are its `clap` feature, MCP over HTTP is `windlass-daemon`'s `mcp-http` feature, a desktop app is `windlass-ui`, and an app with no secrets leaves `windlass-keychain` out. Notes uses neither `windlass-ui` nor `windlass-keychain`.

SDKs in other languages or an OpenAPI document come only once a real consumer asks for one, and then as an extension too.
