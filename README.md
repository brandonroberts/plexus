# Plexus

Universal server framework rewritten in [Blood](https://blood-lang.org) (`v0.0.23`), based on **Nitro `v3.0.26122300`**.

## Highlights

- **Pure Blood-Native (934 KiB single binary):** Zero Node.js/JS runtime required. Covers config (`plexus.toml` + `.env` + `NITRO_*`/`PLEXUS_*`), filesystem scanning, specificity-ordered compiled routing (`@budget(max_heap_allocs: 0)` static fast-path), AOT virtual module codegen, HTTP/1.1 + WebSocket frame codecs, static assets (RFC 1952 gzip, ETag/304, Range/206/416, traversal guard), KV (`std.SecureMap` + atomic FS + RESP2), SWR single-flight cache, parameterized SQL, cron tasks, W3C OTel tracing, dev server + `DevAccessGuard`, loopback HTML prerenderer, SSR Service Bridge, and all **28 Nitro v3 deployment presets**.
- **Tiny WebAssembly Edge Target:** Compiles freestanding (`wasm32-unknown-unknown --emit cdylib --opt z`, zero WASI syscalls) to **16.6 KiB gzipped** + a **1.0 KiB gzipped** Web Fetch shim for Cloudflare Workers, Vercel, Netlify, Deno, and other edge runtimes.
- **Verified by Construction:** Zero `allow_ffi`, zero `std.Unsafe`, HashDoS-safe `std.SecureMap`, linear socket/process handles, `SimDisk`/`SimFs` EIO fault injection, `std.Tape` property tests, and **3 `pkg/verify` finite-state proofs**.
- **Production TLS Boundary:** Native deployments terminate TLS at a reverse proxy or edge load balancer (ready-to-use `Caddyfile` and `nginx.conf` emitted under `.output/tls-proxy/`).

## Workspace Structure

- `pkg/plexus_types` — Core HTTP, config, route-rule, preset, refinement, and `CompatDate` types (`caps: []`)
- `pkg/plexus_config` — TOML + `.env` parser, provenance tracking, secret redaction, and config resolvers
- `pkg/plexus_scan` — Nitro v3 convention scanner (`routes/`, `api/`, `middleware/`, `plugins/`, `tasks/`, `public/`)
- `pkg/plexus_router` — Compiled specificity router (`@budget(max_heap_allocs: 0)`), `HEAD`-from-`GET`, `405 Allow`, `RouteRulesMatcher`
- `pkg/plexus_assets` — Static serving, ETag/304, Range/206/416, RFC 1952 gzip compression, traversal guard
- `pkg/plexus_codegen` — AOT `gen_*.blood` emitters, HTML template compiler, OpenAPI 3.1 JSON generator
- `pkg/plexus_runtime` — HTTP/1.1 & WebSocket wire codecs, `PlexusApp` pipeline, `server_fetch`, TCP server/client
- `pkg/plexus_kv` — `std.SecureMap` memory KV, atomic FS KV (fault-tested), prefix mount router, Redis RESP2 codec
- `pkg/plexus_cache` — TTL/SWR/negative-backoff LRU cache + `pkg/verify` single-flight proof
- `pkg/plexus_db` — Parameterized SQL binding and transactional `MemSqlDb`
- `pkg/plexus_task` — Deduplicated task runner, 5-field cron parser, and `pkg/verify` shutdown proof
- `pkg/plexus_trace` — W3C `traceparent`, `tracingLogger` formatter, OTLP/HTTP JSON encoder
- `pkg/plexus_dev` — `DevAccessGuard` (`pkg/verify` security proof), `/_vfs/**` inspector, error auto-reload page
- `pkg/plexus_prerender` — Loopback crawler, HTML link extraction, ignore patterns, atomic gzipped outputs
- `pkg/plexus_presets` — All 28 deployment presets, WASM Edge Fetch ABI shim, and SSR Service Bridge
- `apps/plexus` — 10-command native CLI (`create`, `dev`, `approve`, `build`, `serve`, `preview`, `fetch`, `task`, `deploy`, `docs`)
- [`examples/`](examples/README.md) — 9 runnable common usage examples (`hello-world`, `api-routes`, `cloudflare-wasm`, `vite-ssr`, `cached-handler`, `kv-and-database`, `runtime-config`, `tasks-and-cron`, `tracing-and-ssr`)

## Verify Everything

```sh
./spikes/verify-all.sh
./scripts/verify-phase7.sh
./examples/verify-examples.sh
```

See [`docs/plan.md`](docs/plan.md), [`docs/migration.md`](docs/migration.md), [`docs/benchmarks.md`](docs/benchmarks.md), and [`examples/README.md`](examples/README.md).
