import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { app } from './server/app.ts';
import { hydrateFromSupabaseIfConfigured } from './server/store.ts';

async function startServer() {
  await hydrateFromSupabaseIfConfigured();
  const port = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 still serves /@vite/client with a fallback WebSocket to port 24678
    // even when hmr/ws are false in middleware mode; stub out its socket calls
    // while keeping all real exports (updateStyle, removeStyle, createHotContext, etc.).
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll('await wsTransport.disconnect();', 'return;')
          .replaceAll('wsTransport.send(data);', 'return;');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) res.sendFile(indexFile);
      else res.status(404).send('Build output not found.');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

if (!process.env.VERCEL && !process.env.AWS_LAMBDA_FUNCTION_NAME) {
  void startServer();
}

export default app;
