# windlass.rs

The website for [Windlass](https://github.com/windlass-rs/dispatcher/tree/main/crates/windlass-core), a Rust kernel for local-first apps where every capability is a typed action. Built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build).

Windlass is pre-release. The kernel lives in [windlass-rs/dispatcher](https://github.com/windlass-rs/dispatcher) for now; this repository is only the site.

## Run it

Needs Node 24 or newer and pnpm (the version is pinned in `package.json`).

```sh
pnpm install
pnpm dev         # http://localhost:4321
pnpm typecheck   # astro check + tsc
pnpm build       # writes dist/
```

Run `pnpm typecheck` and `pnpm build` before you commit. CI runs both on every pull request.

## Layout

```
src/pages/index.astro        the landing page (no Starlight, plain CSS)
src/content/docs/            the docs (Starlight, Markdown)
src/components/              logo, site title, theme provider
src/styles/tokens.css        colors, type and spacing, shared with the landing page
src/styles/starlight.css     the tokens mapped onto Starlight
src/assets/, public/         logo marks and favicon
```

The design is the same family as [dispatche.rs](https://dispatche.rs): near-black, hairlines, Geist and Geist Mono, signal yellow `#F2B705` as the only accent.

Keep every claim checkable against the code in the dispatcher repository. Mark what isn't built yet as planned.

## Deploy

The site is Cloudflare Workers static assets serving `dist/`, attached to `windlass.rs` and `www.windlass.rs` as custom domains (`wrangler.jsonc`). Every push to `main` deploys it (the `deploy` job in `.github/workflows/ci.yml`, using the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` org secrets). To deploy by hand: `pnpm build && npx wrangler deploy`.

## License

MIT OR Apache-2.0, at your option. See `LICENSE-MIT` and `LICENSE-APACHE`.
