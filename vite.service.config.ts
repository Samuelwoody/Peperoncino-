import {defineConfig} from 'vite'
export default defineConfig({build:{ssr:'src/sites.ts',outDir:'dist/server',emptyOutDir:true,
  rollupOptions:{output:{entryFileNames:'index.js',format:'es'}}},ssr:{noExternal:['hono']}})
