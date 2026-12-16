import { createServer } from "vite";

// Không đọc .env.local của dev hoặc bật proxy AWS.
for (const key of Object.keys(process.env)) {
  if (key.startsWith("VITE_")) delete process.env[key];
}
Object.assign(process.env, {
  VITE_USE_MOCK: "true",
  VITE_AGENT_LIST: "qa.alpha,qa.bravo",
  VITE_REST_API_URL: "/prod",
  VITE_WS_URL: "ws://127.0.0.1:5189/ws",
  VITE_SIMULATOR_WEBHOOK_AUTH: "true",
});

const server = await createServer({
  mode: "e2e",
  envDir: "e2e",
  cacheDir: "node_modules/.vite-e2e",
  server: { host: "127.0.0.1", port: 5189, strictPort: true, hmr: false },
  plugins: [{
    name: "local-transport",
    enforce: "pre",
    // Dùng nhánh tạo requestId và fetch/WebSocket. Đăng nhập và dữ liệu vẫn dùng mock.
    resolveId(id, importer) {
      if (id.endsWith("/auth.js") && /\/src\/(services\/apiClient|hooks\/useInbox)\.js$/.test(importer)) {
        return "\0local-transport";
      }
    },
    load(id) {
      if (id === "\0local-transport") {
        return 'export { getIdToken, getAgentName } from "/src/services/auth.js"; export const USE_MOCK = false;';
      }
    },
  }],
});
await server.listen();
