---
title: Secrets
description: Secret values never go into files, logs, Debug output or action outputs.
---

Secrets never appear in workspace files, logs, `Debug` output or action outputs. The kernel gives apps the types to keep it that way.

## `Secret`

`Secret` wraps a string. Its `Debug` output doesn't show the value; read it with `expose()` only where it is used.

## `SecretStore`

A store implements `get`, `set`, `delete` and `contains` for a `SecretKey`. A key names one value: a workspace id, a scope and a name. What the scope means is the app's: an environment (`dev`) in Dispatcher, a kind (`connections`) in Quarry. In an OS keychain that is service `<app>:<workspace_id>` and account `<scope>/<name>`.

`windlass-core` has:

- the `SecretStore` trait
- `MemorySecretStore`, for tests
- `EnvSecretStore<P>`, read-only, for CI: it reads `<SECRET_ENV_PREFIX><NAME>` (`QUARRY_SECRET_APP` for the connection `app`). An empty variable counts as missing.
- `ChainSecretStore`, which reads from several stores in order and writes to the first writable one

The OS keychain is its own crate, `windlass-keychain`, so `windlass-core` stays free of OS dependencies. `KeychainSecretStore` uses the macOS login keychain, the Secret Service on Linux and the Credential Manager on Windows, under the identity's `keychain_service`. Tests inject a mock store instead of touching a real keychain.

Dispatcher and Quarry both use these stores. Quarry chains the keychain with its environment store, so `QUARRY_SECRET_*` variables work in CI.

Handlers get the store with `cx.secret_store()`.

## Forwarded variables

A daemon serves many shells, each with its own environment. A client may forward its secret variables with a call (`CallerSecretEnv`). Only variables starting with the app's `SECRET_ENV_PREFIX` are kept; the registry drops the rest before any handler sees them. A store that reads the environment then reads the caller's variables instead of the daemon's.

## Agents and secrets

The policies of Dispatcher, Quarry and Capstan deny agents and MCP clients every `secret.*` action: only the user sets secrets. Approvals and audit lines mask inputs (see [Callers and approvals](/concepts/approvals/#approvals)).

Keeping a secret out of an agent's view isn't enough if the agent can choose where it is sent. A secret that belongs to something a workspace file describes, such as a database password and the connection file that names the server, should be bound to what the user confirmed. The kernel's [`TrustedFingerprints`](/concepts/approvals/#what-the-user-confirmed) does that, and Quarry uses it for passwords and Neon API keys. See the [threat model](/security/).

## Where a secret may go

Dispatcher binds each workspace secret to the origins (scheme, host and port) the user's own sends took it to, recorded in `secret-hosts.json` in its state directory, outside every workspace, through `TrustedFingerprints` ([#130](https://github.com/windlass-rs/dispatcher/pull/130)).

- **The user's sends** never ask; each one records where its secrets went. The first send of a secret binds it.
- **An agent's or MCP client's send** that would take a secret to an origin it isn't bound to asks the user, one prompt per secret and origin, naming the secret, the new origin and the bound ones (rule `fixed:secret-hosts`). "Allow once" covers that send. "Allow for session" is an ordinary session grant: in memory, gone when Dispatcher restarts, never written to the file. Nobody to answer is a denial.
- **A host for good** comes only from the user's own send or `dispatch secret hosts NAME --env ENV --add ORIGIN`; `--revoke` removes one. Agents can't run either: `TrustedFingerprints` refuses agent callers, and the fixed rules deny them `secret.*` writes.
- The check uses the URL the transport will contact, after the policy and before the transport is picked, so it covers every send mode. It also covers a `[network]` proxy's credentials, bound to the proxy's origin.
- For a cluster service reached through a [Capstan forward](/app-mesh/#working-together), the origin is the service's identity (`capstan://kind-dev/shop/service/api:8080`), not the forward's local port.

The fix is on Dispatcher's `main` and isn't in a release yet.
