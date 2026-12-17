import { agentConfig } from "./eslint/agents.mjs";

export default [
  {
    // Flat config doesn't read .gitignore: skip build output, local samples and the generated rules file.
    ignores: ["dist/**", "out/**", "coverage/**", "samples/**", "eslint/agents.mjs"],
  },
  ...agentConfig({ tsconfigRootDir: import.meta.dirname }),
  // Legacy: files that already broke these rules when they were added. Files may only be
  // removed from these lists (fix the file, then delete its line); never add one. New files are always checked.
  {
    files: ["src/github.ts", "test/config.test.ts", "test/guestbook.test.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  {
    files: ["src/resolve.ts", "src/svg.ts", "src/theme.ts"],
    rules: { "agents/no-prototype-lookup": "off" },
  },
];
