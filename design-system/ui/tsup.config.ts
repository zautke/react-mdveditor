import { defineConfig } from "tsup"

export default defineConfig({
  entry: {
    "new-tab-dropdown": "src/components/new-tab-dropdown/index.tsx",
    "code-block": "src/components/code-block/index.ts",
    "utils": "src/utils.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  splitting: true,
  treeshake: true,
  clean: true,
  external: [
    "react",
    "react-dom",
    "motion",
    "motion/react",
    "lucide-react",
  ],
})
