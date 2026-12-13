import { defineConfig } from 'vite';

// Design playground for the replacement UI (`pnpm playground`). Separate from
// vite.config.ts so the userscript build (monkey plugin) is untouched.
export default defineConfig({
  root: 'playground',
  server: { port: 5199, strictPort: true },
});
