---
title: App mesh
description: How Windlass apps on the same computer find each other, share one approvals inbox and one optional MCP entry, and call each other's actions.
---

:::note[Built, not released]
The mesh is on `main` in the [dispatcher repository](https://github.com/windlass-rs/dispatcher) ([#117](https://github.com/windlass-rs/dispatcher/pull/117)), and so are the [integrations between the three apps](#working-together) ([#133](https://github.com/windlass-rs/dispatcher/pull/133)). The `windlass` tool is the `windlass-mesh` crate, which isn't released: build it from source. Quarry and Capstan aren't released either, so the integrations aren't in any release yet. Cross-app policy is still a design.
:::

Several Windlass apps can run on the same computer: Dispatcher, Quarry, Capstan, the notes example, later others. Each keeps its own daemon, socket, version, keychain items, policy and audit log. There is no shared process. The mesh is a convention on top, and every part of it is opt-in:

- **Discovery.** A running daemon writes a small file saying where it is.
- **One approvals inbox.** `windlass approvals` answers every app's approvals in one place.
- **One MCP entry.** `windlass mcp` serves every running app's tools under one server config.
- **Cross-app calls.** One app calls another's actions, typed, through that app's daemon.

An app that never joins is invisible to the mesh, and nothing in the protocol depends on it.

## Joining

An app on `windlass-cli`'s standard commands opts in with one call on its `CliApp`:

```rust
static APP: LazyLock<CliApp> =
    LazyLock::new(|| CliApp::new(NOTES, "notes", env!("CARGO_PKG_VERSION")).with_mesh(true));
```

Its `daemon run` then writes a discovery entry once it listens, and offers `<program> mcp` to `windlass mcp`. An app with its own daemon sets `DaemonConfig::discoverable` in `windlass-daemon` instead. Quarry, Capstan, Notes and Dispatcher all join. For Dispatcher, nothing its users see changes: the entry is a file nothing of Dispatcher's reads.

## Discovery

Entries live in the **windlass home**: `$WINDLASS_HOME` if set, else `~/Library/Application Support/windlass` on macOS and `$XDG_STATE_HOME/windlass` (`~/.local/state/windlass`) on Linux. Each running app has `apps/<name>.json` there, in format 1:

```json
{
  "format": 1,
  "name": "quarry",
  "display_name": "Quarry",
  "version": "0.0.1",
  "protocol_version": 1,
  "socket": "/Users/me/Library/Application Support/quarry/quarry.sock",
  "pid": 4242,
  "started_ms": 1766150000000,
  "exe": "/opt/homebrew/bin/quarry",
  "mcp": ["/opt/homebrew/bin/quarry", "--socket", "/Users/me/Library/Application Support/quarry/quarry.sock", "mcp"]
}
```

- The daemon writes it atomically (a temp file, then a rename), in a 0700 directory with mode 0600, and removes it on a clean exit, but only if the file still names its pid.
- `exe` and `mcp` are optional. `mcp` is the command that serves the app's tools on stdio against this daemon.
- Only a daemon on its app's per-user socket is advertised. One on a socket of its own (`--socket`, `<PREFIX>_SOCKET`) stays private unless `$WINDLASS_HOME` is set, so test and private daemons don't replace the user's entry.
- Readers skip files of another format or whose name doesn't match, and treat an entry as stale (skipped and deleted) when its process is gone or its socket refuses a connection. App names are `[a-z][a-z0-9-]*`.

The code is `windlass_protocol::mesh`: `register`, `discover`, `find`, `connect`.

## The `windlass` command

```console
$ windlass apps
APP     NAME    VERSION  PID   MCP  SOCKET
------  ------  -------  ----  ---  --------------------------------------------------------
notes   Notes   0.0.1    4180  yes  /Users/me/Library/Application Support/notes/notes.sock
quarry  Quarry  0.0.1    4242  yes  /Users/me/Library/Application Support/quarry/quarry.sock
```

`windlass apps --json` prints the entries as they are.

### One approvals inbox

```sh
windlass approvals                       # every app's pending approvals; ids are <app>:<id>
windlass approvals watch                 # prompt for each one as it comes, until Ctrl-C
windlass approvals allow quarry:01JF...  # --session: also allow what its grant covers
windlass approvals deny notes:01JF... --reason "not that one"
```

The same inbox is `<program> approvals --all-apps` for any app on the standard commands. It connects to every live app as the user's CLI, lists each one's `approval.list`, and answers with `approval.respond` on the approval's own daemon, so each app's policy and audit apply. `watch` subscribes to every app, so it counts as each one's approval responder, picks up apps that start later (every 3 seconds) and drops apps that stop. Grants stay per app: `grants` and `revoke` don't work across apps. `windlass approvals` is for the user only; a coding agent running it is refused.

### One MCP entry

```sh
windlass mcp                                          # every running app's tools, over stdio
windlass mcp --tools quarry=all --app quarry --app notes
windlass mcp config --client claude-code --apply      # or codex, cursor, ...
```

Each app's own MCP server stays. `windlass mcp` is an optional proxy in front of them:

- **Tool names** are `<app>.<tool>`: `quarry.query.run`, `notes.note.get`. App names have no dots, so the first `.` splits the name back. Each description starts with the app's display name, and the server's instructions are each app's own, under a heading.
- **It runs each app's own server.** It learns its client's name at `initialize`, then starts each app's `mcp` command as a child with that name. Calls run in each daemon as `Caller::Mcp { client: <the real client> }`, so each app's rules see Claude Code or Cursor, not a proxy. Each app's tool groups (`--tools APP=GROUPS` passes that app its `--tools`), hidden tools and schemas apply because its own server produces them.
- **Apps come and go.** New apps are linked every 3 seconds and the client gets `notifications/tools/list_changed`. Children run in their own process group and exit with the proxy.

## Cross-app calls

An app's action handler can call another app's actions, typed, through that app's daemon:

```rust
use notes::actions::{ListInput, NoteList};
use windlass_protocol::mesh;

// In one of Quarry's action handlers: connect as app "quarry".
let notes = mesh::connect("notes", &QUARRY).await?;
let listed = notes
    .call::<NoteList>(ListInput { at: Default::default(), tag: Some("sql".into()) })
    .await?; // notes::actions::ListOutput
```

`mesh::connect(name, &from)` finds the entry, connects as an app (`ClientKind::App`) named `from.name`, and checks that the handshake's server name and protocol version are the ones the entry promised. `Client::call::<A>` serializes `A::Input` and decodes `A::Output`, so a caller that links the other app's action types gets compile-time checks. `Client::invoke` takes JSON for one that doesn't.

`Client::call` takes any `windlass_protocol::RemoteAction`: an action id with its input and output types. Every `Action` is one, and an app can also publish a small contract crate of `RemoteAction`s, so its callers needn't link its handlers and their dependencies. Capstan does: `capstan-api` holds the types of `context.list`, `port.list` and `port.forward` and the service identity, and Dispatcher and Quarry depend on it, not on `capstan-core`.

For calls made again and again, `mesh::Link` keeps one connection: it connects on first use, reconnects when the callee restarts, and retries once a call that never ran.

```rust
let capstan = mesh::Link::new("capstan", &DISPATCHER);
```

Only an app's advertised daemon may call as `app:<name>` (see [Security](#security)). A copy of the app running in-process, such as a CLI with no daemon, is refused, unless the link was built with `unverified_as`, which connects it as an `other:<name>` client: the least trusted caller there is.

The callee sees `Caller::Mcp { client: "app:quarry" }`. Its rules match that as `mcp:app:quarry`, `mcp` and `any-agent`, so a call from another app is asked and audited like any agent's, in the callee.

## Security

A caller's name is normally self-reported: an MCP client's `clientInfo.name`, a protocol client's name. So the kernel reserves the `app:` prefix and checks who may use it:

- **Self-reported names can't start with `app:`.** Every self-reported name starting with `app:` is rewritten to `app_`: in the protocol handshake, in `windlass-mcp`'s server over stdio and HTTP, and in the `windlass mcp` proxy. A client calling itself `app:quarry` runs as `mcp:app_quarry`, which no `mcp:app:quarry` rule matches.
- **Only the advertised daemon can be `app:<name>`.** A daemon accepts an app connection only from the process that `<name>`'s discovery entry names: the socket peer's pid, read from the OS (`SO_PEERCRED` on Linux, `LOCAL_PEERPID` on macOS), must equal the entry's `pid`. Otherwise the handshake fails with `-32005` (`APP_NOT_VERIFIED`). Where the peer can't be identified, app connections are refused. So cross-app calls come from an app's daemon, through its action handlers, not from its CLI or another program.

**Residual risk.** The discovery directory and every socket belong to the user (0700). A process running as the same user can still write a false entry naming its own pid, or start a daemon under an app's name, and then pass as that app. That is the trust boundary the sockets already have: such a process can connect as the user's own CLI (`Caller::Cli`, which skips the rules entirely) anyway. Rules for `mcp:app:<name>` protect against agents and MCP clients, not against code running as the user.

## Working together

Three integrations use the mesh today ([#133](https://github.com/windlass-rs/dispatcher/pull/133)). In each, Capstan opens a port forward to a cluster service, and the calling app reaches the service through it. Each one is opt-in, written in the calling app's own files.

**Dispatcher: an environment's `[forwards]`.** An environment names cluster services, and a request's URL begins with the variable:

```toml
# environments/dev.toml
[forwards]
api = { capstan = "svc/api", context = "kind-dev", namespace = "shop", port = 8080 }
```

```toml
# requests/cluster/users.toml
url = "{{api}}/users"
```

`dispatch run cluster/users` asks Capstan for a forward, then sends to it. If Capstan isn't running, the send fails with a hint to start it. `{{api}}` must begin the URL; anywhere else (`{{api}}@evil.example`, a header, a body) is an error.

**Quarry: a connection's `via`.** A Postgres or MySQL connection names a service in place of `host` and `port`:

```toml
# connections/pg.toml
engine = "postgres"
database = "app"
user = "app"
via = { capstan = "svc/postgres", context = "eks-production", namespace = "shop", port = 5432 }
```

**Quarry inherits prod from Capstan.** Before an agent's call on that connection is decided, Quarry asks Capstan's `context.list` whether the context is prod. If Capstan says prod, or can't say (it isn't running, or doesn't know the context), the connection counts as prod. One tag in `capstan.toml` governs both apps, and an unknown answer fails safe.

### Why this doesn't weaken either app

**Service identity, no loopback laundering.** A forward ends on `127.0.0.1:<some port>`, and both apps' built-in rules are generous with loopback. So neither app ever decides on the forward's address. They decide on the service's identity:

```
capstan://<context>/<namespace>/<kind>/<name>:<port>
capstan://kind-dev/shop/service/api:8080
```

It is canonical (`svc`, `deploy`, `po` and the plurals fold to one spelling), and it is what Dispatcher's policy, approvals, session grants and [secret bindings](/concepts/secrets/#where-a-secret-may-go) see as the host, and what Quarry's trust fingerprint names (`postgres app@capstan://kind-dev/shop/service/postgres:5432/app`). Host patterns other than `*` never match an identity, so a forward is never `builtin:loopback`; a rule names services with `host = "capstan://kind-dev/*"`. A forward that moves to another local port keeps its bindings. An environment or connection an agent repoints at another cluster, namespace or service has a new identity: Dispatcher asks before the token goes there, and Quarry doesn't send the password.

**Nothing reaches Capstan for a call the calling app would refuse.** Dispatcher checks its policy on the identity, re-checks the files and checks the secret bindings, and only then asks Capstan for the forward. Quarry decides an agent's call, prod included, before any forward.

**Capstan sees the app, never the agent behind it.** A call from Dispatcher's daemon arrives as `app:dispatcher`, from Quarry's as `app:quarry`; an in-process copy with no daemon arrives as `other:<app>`, which no `app:` rule matches. Nothing about the original caller is passed on, so an agent can't borrow the user's standing in Capstan. Capstan treats an app like an agent: it asks about every forward, and on prod every time. An agent's call always goes through `port.forward`, so Capstan's policy decides even when the user's own forward to that service is running. Only the user's own calls reuse a running forward.

**Trusting an app is your choice, and stops at prod.** The documented sample rule, in Capstan's `policy.toml`, lets Dispatcher open forwards off prod without asking:

```toml
[[rule]]
caller = "mcp:app:dispatcher"   # one rule per app (`mcp:app:quarry`)
action = "port.forward"
prod = false
decision = "allow"
note = "Dispatcher may forward to non-prod services"
```

A forward to a prod context still asks every time, whatever that rule says; a test covers it.

**Agents stop only their own forwards.** `port.stop` is allowed for forwards the caller started (`builtin:port-stop`). Stopping one someone else started, the user's included, asks (`builtin:port-stop-others`).

**Other checks.** A forward address that isn't loopback is refused. The integrations are tested against real daemons on a fake Kubernetes API, with a real Postgres in CI, and by hand on a kind cluster.

## Cross-app policy (design only)

Not built. The plan sets out rules about a caller that every app honors, such as "Claude Code may read anywhere" or "Cursor never writes", without repeating them in each app's `policy.toml`:

- One file, `<windlass home>/policy.toml`, in the format of an app's rule file but without conditions, since conditions (a host, a connection tag) are each app's own.
- A new tier between the user's own rules and the app's built-in ones, so the app's fixed rules and the user's own still win.
- A shared rule may tighten anything, but may loosen only as far as the app allows. `secret.*`, `approval.*` and `policy.*` are never matched, and a shared `allow` of a `write` or `external` action is refused unless the app opts in.
- Calls from another app arrive as `mcp:app:<name>`, so "Notes may read Quarry" would be written once.

The full design is in [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md), under "Cross-app policy".
