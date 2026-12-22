import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { CLASS_URL } from './src/class/config';

/** Only in the built site: blocks every request to other companies' servers, except the class database. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: (_, { command, mode }) => command === 'build' && mode !== 'preview-link',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ${CLASS_URL}; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`,
      },
    },
  ],
};

/** For a private preview on claude.ai, which adds its own security policy. */
const previewLink: Plugin = {
  name: 'preview-link',
  apply: (_, { mode }) => mode === 'preview-link',
  transformIndexHtml: (html) =>
    html.replace(
      '</title>',
      '</title>\n    <meta name="claude:search" content="Robot Quest, a browser game that teaches coding with blocks and Python. The player programs a robot through eight worlds, from a toy workshop to a robotics championship. 48 missions, read-aloud, stars and hints. An educational coding puzzle game for ages 5 to 17.">',
    ),
};

/** Serves Python from this site: /pyodide/… comes from the installed package. */
const pythonFiles: Plugin = {
  name: 'python-files',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const name = PYTHON.find((f) => req.url?.split('?')[0]!.endsWith(`/pyodide/${f}`));
      if (!name || req.url!.includes('node_modules')) return next();
      res.setHeader('Content-Type', name.endsWith('.mjs') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
      res.end(readFileSync(`node_modules/pyodide/${name}`));
    });
  },
  generateBundle() {
    if (this.environment.name === 'client') for (const f of PYTHON) this.emitFile({ type: 'asset', fileName: `pyodide/${f}`, source: readFileSync(`node_modules/pyodide/${f}`) });
  },
};
const PYTHON = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

export default defineConfig({
  base: './', // relative, so the site works from any subfolder
  plugins: [react(), contentSecurityPolicy, previewLink, pythonFiles],
  optimizeDeps: { exclude: ['pyodide'] },
  worker: { format: 'es' },
});
