---
title: Generated docs
description: The action schema export every app gets, and windlass-docs, an opt-in crate that turns it into reference pages.
---

The registry already knows every action's id, title, description, side effect and JSON Schemas. Two pieces turn that into files other tools can use. Neither is a requirement: an app needs nothing but its registry (see [Principles](/principles/#extensions-are-not-obligations)).

## `actions export`

Every app on `windlass-cli`'s standard commands has `<program> actions export`. It writes one JSON document, format 1, with the spec of every action the app registers:

```sh
notes actions export --out actions.json
notes actions export | jq '.actions[].id'
```

```json
{
  "format": 1,
  "app": { "name": "notes", "display_name": "Notes", "program": "notes", "version": "0.0.1" },
  "actions": [
    {
      "id": "note.create",
      "title": "New Note",
      "description": "Creates a note; its id is made from the title.",
      "side_effect": "write",
      "long_running": false,
      "input_schema": { "...": "JSON Schema 2020-12" },
      "output_schema": { "...": "JSON Schema 2020-12" }
    }
  ]
}
```

- The export describes the build, not whatever runs: it comes from the app's own registry, built in-process, never from a daemon, whose run-time actions (such as `mcp.<server>.<tool>`) come and go.
- It is deterministic: actions sorted by id, keys sorted, no paths or timestamps. When it is committed for reference docs, `app.version` is left out, so a release doesn't change it.
- Fields may be added within a format. A removed or changed field bumps `format`, so readers check it first.

From it, anyone can generate clients with existing JSON Schema tools. The code is `windlass_cli::export`.

## `windlass-docs`

`windlass-docs` is an opt-in crate that turns an app's code into reference docs: Starlight-ready Markdown and the JSON it was made from. It reads three inputs, all but the first optional:

- the action schema export,
- the app's CLI as a clap command tree (feature `cli-tree`), hidden commands skipped,
- JSON Schemas of the app's own files (`FileSchema`), such as Notes' `notes.toml`.

It writes `actions.json`, `cli.json` and `schemas/<name>.json`, and under `reference/` one page per action plus an overview, one per top-level command, and one per file. The generator is Rust, so there is no Node step. The output is deterministic, so it can be committed and checked for drift in CI.

With the feature `command`, an app on the standard commands gets `docs export --out DIR` as a subcommand. Notes adds it as a hidden command, with its manifest's schema:

```rust
Command::Docs(args) => {
    return windlass_docs::command::run::<_, Cli>(&NotesApp, &docs(), args);
}
```

[Build an app](/build-an-app/#11-reference-docs-optional) shows the whole step.

## In the dispatcher repository

- `docs/generated/notes/` and `docs/generated/quarry/` are the output of `notes docs export` and `quarry docs export`.
- `docs/generated/windlass/` documents the kernel's own actions, `approval.*` and `policy.*`, from `windlass-docs`' `kernel-reference` example.
- `scripts/generated-docs.sh --check` regenerates all three in CI and fails when the committed copy differs.
- Dispatcher takes its CLI tree and file schemas from `windlass-docs`, byte for byte as before. It keeps its own `actions.json` shape and its TypeScript pages for [dispatche.rs](https://dispatche.rs).

This site doesn't render those pages yet. Reading them into windlass.rs, and into Quarry's own site later, is planned.

## Later, only for a real consumer

A typed Rust client exists: `Client::call::<A>` in `windlass-protocol`, built for the [app mesh](/app-mesh/#cross-app-calls), for any `RemoteAction`. An app can publish its actions' types as a small contract crate of `RemoteAction`s, as Capstan does with `capstan-api`, so callers needn't link its handlers. SDKs in other languages or an OpenAPI document come only once something real needs them (an editor extension, a web UI, CI), each as its own optional extension on top of the schema export.
