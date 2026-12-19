---
title: Contributing
description: Windlass is developed in the dispatcher repository for now.
---

Until the kernel moves to its own repository in [wave 4](/roadmap/#wave-4-windlass-on-its-own), Windlass is developed in [windlass-rs/dispatcher](https://github.com/windlass-rs/dispatcher), under `crates/windlass-*`.

- Read `CONTRIBUTING.md`, `CLAUDE.md` and `ARCHITECTURE.md` (§1, §2, §4, §8b and §15) there first, then [`docs/plans/windlass.md`](https://github.com/windlass-rs/dispatcher/blob/main/docs/plans/windlass.md).
- Before each commit: `cargo fmt --all`, `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace`.
- Keep commits small and focused, with an imperative subject. Pull request titles are Conventional Commits: `refactor:` for moves, `feat:` for new behavior.
- A move must not change anything a Dispatcher user sees. If a test about user-visible behavior has to change to make a move compile, stop and ask in the pull request.
- Kernel crates name no product. If you need a product's name or path, it belongs in the app, or in `AppIdentity`.

Issues and discussion: [github.com/windlass-rs/dispatcher/issues](https://github.com/windlass-rs/dispatcher/issues).

## This website

The site is [windlass-rs/windlass.rs](https://github.com/windlass-rs/windlass.rs), built with Astro and Starlight. Every page has an edit link at the bottom.

## License

Windlass is MIT OR Apache-2.0, at your option.
