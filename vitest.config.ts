import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    test: {
        environment: 'node',
        globals: false,
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 30_000,
        include: ['tests/**/*.test.ts'],
    },
});
