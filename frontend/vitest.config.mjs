import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Run through `npm run test` (scripts/vitest.mjs) on Windows; see the note there.
const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [react()],
    resolve: { alias: { '@': root } },
    test: {
        environment: 'jsdom',
        setupFiles: [path.join(root, 'vitest.setup.js')],
        globals: true,
        exclude: ['node_modules/**', '.next/**'],
    },
});
