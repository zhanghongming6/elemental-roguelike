import { defineConfig } from "vite";

export default defineConfig({
  base: "/pixelfx/",
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
});
