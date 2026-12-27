import react from "@vitejs/plugin-react";
import autoprefixer from "autoprefixer";
import { defineConfig, loadEnv } from "vite";

// Only public browser settings belong in the bundle. Keep staging and Pages separate.
const productionKeys = [
  "REACT_APP_PRODUCTION_TIMELINE_CSV",
  "REACT_APP_PRODUCTION_WORKER_ORIGIN",
  "REACT_APP_PRODUCTION_TURNSTILE_SITE_KEY",
];
const stagingKeys = [
  "REACT_APP_STAGE3_WORKER_ORIGIN",
  "REACT_APP_STAGE3_TURNSTILE_SITE_KEY",
];

export default defineConfig(({ command, mode }) => {
  const keys = command === "build" ? productionKeys : stagingKeys;
  const env = loadEnv(mode, process.cwd(), keys);
  const publicConfig = Object.fromEntries(keys.map(key => [key, env[key]]));
  return {
    plugins: [react({ jsxRuntime: "classic" })],
    envPrefix: [],
    define: {
      "import.meta.env.PUBLIC_CONFIG": JSON.stringify(publicConfig),
    },
    server: {
      host: "localhost",
      port: 3000,
      strictPort: true,
      fs: { allow: ["index.html", "src", "public", "node_modules"] },
    },
    build: { outDir: "build" },
    css: { postcss: { plugins: [autoprefixer()] } },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./src/setupTests.js"],
      include: ["src/**/*.test.{js,jsx}"],
    },
  };
});
