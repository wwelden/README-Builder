import { agentConfig } from "./eslint/agents.mjs";

export default [
  {
    // Flat config doesn't read .gitignore: skip build output, local samples and the generated rules file.
    ignores: ["dist/**", "out/**", "coverage/**", "samples/**", "eslint/agents.mjs"],
  },
  ...agentConfig({ tsconfigRootDir: import.meta.dirname }),
];
