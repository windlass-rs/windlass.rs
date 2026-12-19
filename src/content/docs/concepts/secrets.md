---
title: Secrets
description: Secret values never go into files, logs, Debug output or action outputs.
---

Secrets never appear in workspace files, logs, `Debug` output or action outputs. The kernel gives apps the types to keep it that way.

## `Secret`

`Secret` wraps a string. Its `Debug` output doesn't show the value; read it with `expose()` only where it is used.

## `SecretStore`

A store implements `get`, `set`, `delete` and `contains` for a `SecretKey`. A key names one value of one environment of one workspace: in an OS keychain that is service `<app>:<workspace_id>` and account `<environment>/<name>`.

The kernel has:

- the `SecretStore` trait
- `MemorySecretStore`, for tests
- `ChainSecretStore`, which reads from several stores in order and writes to the first writable one

Handlers get the store with `cx.secret_store()`.

**Keychain stores are in the apps today.** Dispatcher's keychain store is in `dispatcher-host`, and Quarry has its own. Its environment-variable store reads `QUARRY_SECRET_<CONNECTION>` for CI. Moving a keychain store and an environment store into the kernel is open (friction item F12).

## Forwarded variables

A daemon serves many shells, each with its own environment. A client may forward its secret variables with a call (`CallerSecretEnv`). Only variables starting with the app's `SECRET_ENV_PREFIX` are kept; the registry drops the rest before any handler sees them. A store that reads the environment then reads the caller's variables instead of the daemon's.

## Agents and secrets

Policies in both apps deny agents and MCP clients every `secret.*` action: only the user sets secrets. Approvals and audit lines mask inputs (see [Callers and approvals](/concepts/approvals/#approvals)).
