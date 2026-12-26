# Nitrox + Vite SSR Example

Demonstrates pairing a **Vite** frontend (client hydration + SSR entry) with a **Nitrox** Blood backend via Nitrox's **External SSR Service Bridge** (`[services.ssr]` + `<!--ssr-outlet-->`).

## How It Works

1. **API & Static Assets stay native in Blood (`nitrox`):** `/api/health`, `/api/items`, `/_openapi.json`, and `public/*` are served directly by Nitrox with zero Node.js overhead.
2. **HTML Page Rendering bridges to Vite SSR:** Requests for pages forward to `[services.ssr]` (`upstream_url`) via `nitrox.presets.render_via_ssr_service`, which injects the SSR fragment into `index.html`'s `<!--ssr-outlet-->` using Nitrox's AOT HTML template renderer.
3. **In Development (`vite.config.ts`):** Vite proxies `/api/**` and `/_openapi.json` to `nitrox dev` (`http://127.0.0.1:3000`) while serving HMR assets and SSR fragments.

## Quick Start

```sh
# 1. Start the Nitrox API backend
nitrox dev examples/vite-ssr --port 3000

# 2. Start Vite frontend (in another terminal)
cd examples/vite-ssr && npm install && npm run dev

# Or run the live loopback Blood <-> Vite SSR bridge verification:
node examples/vite-ssr/verify.mjs
```
