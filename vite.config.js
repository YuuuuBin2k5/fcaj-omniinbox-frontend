import { defineConfig, loadEnv, mergeConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function awsDevConfig({ command, mode, isPreview }) {
  if (command !== "serve" || isPreview || mode !== "aws") return {};
  const env = loadEnv(mode, process.cwd());
  const url = new URL(env.VITE_REST_API_URL);
  if (!/^https:\/\/[a-z0-9-]+\.cloudfront\.net\/prod\/?$/.test(url.href)) {
    throw new Error("VITE_REST_API_URL phải là HTTPS CloudFront /prod");
  }
  return {
    define: {
      "import.meta.env.VITE_USE_MOCK": JSON.stringify("false"),
      "import.meta.env.VITE_SIMULATOR_WEBHOOK_AUTH": JSON.stringify("true"),
      "import.meta.env.VITE_REST_API_URL": JSON.stringify("/prod"),
    },
    server: {
      host: "127.0.0.1",
      cors: false,
      proxy: {
        // Giữ nguyên stage /prod. WebSocket vẫn kết nối trực tiếp bằng ticket.
        "^/prod/": { target: url.origin, changeOrigin: true, secure: true },
      },
    },
  };
}

const base = {
  plugins: [react(), tailwindcss()],
  define: {
    global: "globalThis",
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-motion": ["motion"],
          "vendor-icons": ["lucide-react"],
          "vendor-cognito": ["amazon-cognito-identity-js"],
        },
      },
    },
  },
};

export default defineConfig((config) => mergeConfig(base, awsDevConfig(config)));
