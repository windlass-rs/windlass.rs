---
title: App mesh (planned)
description: How Windlass apps on the same computer will find each other and share one approvals inbox. Planned for wave 3.
---

:::note[Planned]
Nothing on this page is built yet. It is the convention the plan sets out for wave 3. What exists is the groundwork from wave 1: the protocol handshake carries the app's name, from its `AppIdentity`, and the protocol version, so a client can tell which app it reached.
:::

Several Windlass apps can run on the same computer: Dispatcher, Quarry, later others. Each keeps its own daemon, its own version and its own keychain items. There is no shared process. Windlass defines how they cooperate.

## Discovery

Each running daemon writes `~/.windlass/apps/<name>.json` with its name, version, socket and protocol version, and removes it on exit. Any client can list what's running.

## One approvals inbox

`approvals watch` and each app's approvals panel show and answer requests from every Windlass app. An agent working across your API and your database asks in one place.

## An optional single MCP entry

A `windlass mcp` proxy exposes every installed app's tools under one server config. Each app's own MCP server stays, and tool groups still apply.

## Cross-app policy

Rules about a caller that every app honors, like "Claude Code may read anywhere". An app's own rules take priority.

## Cross-app calls

One app calls another's actions through that app's daemon, so that app's approvals and audit still apply.
