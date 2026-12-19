import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { siteConfig } from './src/config/site.ts';
import { normalizeBase } from './src/config/base.ts';

const base = normalizeBase(process.env.VITE_BASE);
const siteOrigin = (process.env.VITE_SITE_URL ?? 'https://tan-rafael.github.io').replace(/\/+$/, '');
const pageUrl = `${siteOrigin}${base}`;

/** Menyuntikkan URL absolut ke index.html dan membuat robots.txt serta sitemap.xml. */
function seoPlugin(): Plugin {
  return {
    name: 'seo-meta',
    transformIndexHtml(html) {
      return html
        .replaceAll('__PAGE_URL__', pageUrl)
        .replaceAll('__SEO_TITLE__', siteConfig.seo.title)
        .replaceAll('__SEO_DESCRIPTION__', siteConfig.seo.description)
        .replaceAll('__SEO_KEYWORDS__', siteConfig.seo.keywords.join(', '))
        .replaceAll('__NAME__', siteConfig.name)
        .replaceAll('__HANDLE__', siteConfig.handle)
        .replaceAll('__GITHUB_URL__', siteConfig.githubUrl);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${pageUrl}sitemap.xml\n` });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${pageUrl}</loc></url>\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), seoPlugin()],
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 800 },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    css: false,
  },
});
