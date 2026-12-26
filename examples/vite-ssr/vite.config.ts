import { defineConfig } from "vite";

const NITROX_API_ORIGIN = process.env.NITROX_ORIGIN ?? "http://127.0.0.1:3000";

/**
 * Minimal Vite plugin bridging SSR fragment rendering with a Nitrox Blood server:
 * - Proxies `/api/**` and `/_openapi.json` to Nitrox during `vite dev`
 * - Exposes `/__ssr` so Nitrox's `[services.ssr]` bridge can fetch rendered HTML fragments
 */
function nitroxSsrPlugin() {
  return {
    name: "nitrox-ssr-bridge",
    configureServer(server) {
      server.middlewares.use("/__ssr", async (req, res, next) => {
        try {
          const mod = await server.ssrLoadModule("/src/entry-server.ts");
          const url = new URL(req.url ?? "/", "http://127.0.0.1");
          const html = await mod.render(url.searchParams.get("path") ?? "/");
          res.statusCode = 200;
          res.setHeader("content-type", "text/html; charset=utf-8");
          res.end(html);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [nitroxSsrPlugin()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": { target: NITROX_API_ORIGIN, changeOrigin: true },
      "/_openapi.json": { target: NITROX_API_ORIGIN, changeOrigin: true },
    },
  },
});
