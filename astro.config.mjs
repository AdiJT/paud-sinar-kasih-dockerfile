// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';

import react from '@astrojs/react';

const isNodeRuntime = process.env.ASTRO_RUNTIME === 'node';
const siteUrl = isNodeRuntime && process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined;

/**
 * Plugin untuk memastikan tidak ada file rahasia (.dev.vars, .env)
 * yang tersalin atau tertinggal di dalam folder dist/ (dist/client maupun dist/server).
 */
function cleanDistSecretsIntegration() {
  return {
    name: 'clean-dist-secrets',
    hooks: {
      /** @param {{ dir: URL }} options */
      'astro:build:done': async ({ dir }) => {
        // Pindai dan bersihkan seluruh direktori dist/ (termasuk dist/server dan dist/client)
        const projectDist = path.resolve(process.cwd(), 'dist');
        const purgeSecrets = (dirPath) => {
          if (!fs.existsSync(dirPath)) return;
          for (const item of fs.readdirSync(dirPath, { withFileTypes: true })) {
            const fullPath = path.join(dirPath, item.name);
            if (item.isDirectory()) {
              purgeSecrets(fullPath);
            } else if (
              item.name === '.dev.vars' ||
              item.name === '.env' ||
              item.name.startsWith('.dev.vars.') ||
              item.name.startsWith('.env.')
            ) {
              fs.unlinkSync(fullPath);
              console.log('[clean-dist-secrets] Dihapus file rahasia:', fullPath);
            }
          }
        };
        purgeSecrets(projectDist);
      },
    },
  };
}

// https://astro.build/config
export default defineConfig({
  session: false,
  ...(isNodeRuntime ? {
    output: 'server',
    site: siteUrl?.origin,
    security: {
      allowedDomains: [
        { hostname: 'localhost' },
        { hostname: '127.0.0.1' },
        ...(siteUrl ? [{ hostname: siteUrl.hostname }] : []),
      ],
    },
  } : {}),
  adapter: isNodeRuntime ? node({ mode: 'standalone' }) : cloudflare({
    imageService: 'passthrough',
    prerenderEnvironment: 'node',
    platformProxy: {
      enabled: true,
      persist: true,
    },
  }),
  integrations: [cleanDistSecretsIntegration(), react()],
  vite: {
    plugins: [tailwindcss()],
    ...(isNodeRuntime ? {
      resolve: {
        alias: {
          'cloudflare:workers': fileURLToPath(new URL('./src/lib/node-env.ts', import.meta.url)),
        },
      },
    } : {}),
  },
});
