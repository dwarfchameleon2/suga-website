import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { buildRobotsTxt, buildSitemapXml, resolveSiteUrl } from './src/utils/seoBuilder';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const siteUrl = resolveSiteUrl(process.env);

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'serve-dev-seo-and-export',
        configureServer(server) {
          server.middlewares.use('/sitemap.xml', (req, res) => {
            const host = req.headers.host || 'localhost:3000';
            const proto = req.headers['x-forwarded-proto'] || 'http';
            const xml = buildSitemapXml(`${proto}://${host}`);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.end(xml);
          });

          server.middlewares.use('/robots.txt', (req, res) => {
            const host = req.headers.host || 'localhost:3000';
            const proto = req.headers['x-forwarded-proto'] || 'http';
            const txt = buildRobotsTxt(`${proto}://${host}`);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.end(txt);
          });

          server.middlewares.use('/__export/suga-ecosystem.zip', (_req, res, next) => {
            const zipPath = '/tmp/suga-ecosystem.zip';
            if (!fs.existsSync(zipPath)) {
              next();
              return;
            }
            const stat = fs.statSync(zipPath);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Length', stat.size);
            res.setHeader(
              'Content-Disposition',
              'attachment; filename="suga-ecosystem.zip"'
            );
            fs.createReadStream(zipPath).pipe(res);
          });
        },
      },
      {
        name: 'inject-site-url-html',
        transformIndexHtml(html, ctx) {
          const resolved = ctx.server ? 'http://localhost:3000' : siteUrl;
          return html.replaceAll('__SITE_URL__', resolved);
        },
      },
      {
        name: 'generate-seo-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(siteUrl), 'utf8');
            fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(siteUrl), 'utf8');
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
