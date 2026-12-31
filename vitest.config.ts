import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    // app.css is applied, so the tests see whether it hides bb's own elements.
    css: true,
  },
});
