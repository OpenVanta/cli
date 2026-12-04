import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/cli.ts"],
  format: ["esm"],
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  loader: { ".md": "text" },
  banner: {
    js: "#!/usr/bin/env node",
  },
  define: {
    __VANTA_VERSION__: JSON.stringify(process.env.VANTA_VERSION ?? "dev"),
  },
});
