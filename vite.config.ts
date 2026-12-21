import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Everything is inlined into one index.html, so it can be hosted anywhere.
export default defineConfig({ plugins: [react(), viteSingleFile()] });
