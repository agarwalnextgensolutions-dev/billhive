import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { runGeminiExtraction } from './api/extract-bill';
import { fetchInvoicePdfBinary } from './api/invoice-pdf';

function localExtractBillApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'local-billhive-api',
    configureServer(server) {
      server.middlewares.use('/api/invoice-pdf', async (req, res, next) => {
        if (req.method !== 'GET') return next();
        try {
          const reqUrl = new URL(req.url || '/', 'http://localhost');
          const id = reqUrl.searchParams.get('id') || '';
          const download = reqUrl.searchParams.get('download') === '1';
          const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL || '';
          const supabaseKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';

          const { buffer, filename } = await fetchInvoicePdfBinary({
            id,
            download,
            supabaseUrl,
            supabaseKey,
          });
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader(
            'Content-Disposition',
            `${download ? 'attachment' : 'inline'}; filename="${filename}"`
          );
          res.setHeader('Cache-Control', 'no-store');
          res.end(buffer);
        } catch (err: any) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Could not serve invoice PDF.' }));
        }
      });

      server.middlewares.use('/api/extract-bill', async (req, res, next) => {
        if (req.method !== 'POST') {
          return next();
        }
        try {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const body = rawBody ? JSON.parse(rawBody) : {};

          const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || '';
          const defaultModel = env.GEMINI_MODEL || env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite';

          const result = await runGeminiExtraction({
            apiKey,
            base64Data: body.base64Data,
            mimeType: body.mimeType,
            modelOverride: body.modelOverride,
            defaultModel,
          });

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result));
        } catch (err: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Local extraction failed.' }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), localExtractBillApiPlugin(env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâ€”file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
