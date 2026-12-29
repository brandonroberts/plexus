# Plexus Examples

Runnable usage examples covering the most common Plexus patterns (based on Nitro v3).

| Example | What It Demonstrates | How to Try |
|---|---|---|
| [`hello-world`](hello-world/) | Minimal server, single route, static build & `plexus fetch` | `plexus fetch GET / --dir examples/hello-world` |
| [`api-routes`](api-routes/) | Filesystem routing (`[id]`, `[...slug]`, `.get`/`.post`), CORS, route rules, OpenAPI 3.1 (`/_openapi.json`) | `plexus fetch GET /api/users/42 --dir examples/api-routes` |
| [`cloudflare-wasm`](cloudflare-wasm/) | Cloudflare Workers WASM Edge build (`wrangler.json` + `_plexus_wasm_shim.mjs`), redirects, prerendering | `plexus build examples/cloudflare-wasm --preset cloudflare` |
| [`cached-handler`](cached-handler/) | Response caching with TTL, stale-while-revalidate (SWR), negative-cache backoff, and single-flight coalescing | `blood run example.cache.main` |
| [`kv-and-database`](kv-and-database/) | Prefix-mounted KV (`cache:*` atomic FS + `data:*` `std.SecureMap`) and parameterized transactional SQL | `blood run example.kv_db.main` |
| [`runtime-config`](runtime-config/) | Layered `plexus.toml` + `.env` + `PLEXUS_*` env expansion with `std.Redacted<str>` secrets | `blood run example.runtime_config.main` |
| [`tasks-and-cron`](tasks-and-cron/) | Background tasks (`tasks/db/migrate.blood`), cron schedules, deduplicated `TaskRunner`, graceful shutdown | `blood run example.tasks.main` |
| [`tracing-and-ssr`](tracing-and-ssr/) | W3C `traceparent`, `tracingLogger`, OTLP JSON export, AOT HTML templates (`<!--ssr-outlet-->`), and SSR Service Bridge | `blood run example.tracing_ssr.main` |
| [`vite-ssr`](vite-ssr/) | Full Vite frontend (`vite.config.ts`, client hydration, SSR entry) paired with a Plexus Blood API & `[services.ssr]` loopback bridge | `node examples/vite-ssr/verify.mjs` |

## Verify All Examples

```sh
./examples/verify-examples.sh
```
