import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const APP_BUILD_ID = 'IRM-PRO-2026.11.29-OFFLINE-E';

export default defineConfig(({ command }) => {
  const isBuild = command === 'build';
  return {
    define: {
      __IRM_APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(isBuild
        ? [
            VitePWA({
              injectRegister: 'auto',
              registerType: 'autoUpdate',
              includeAssets: [
                'Images/App_Icon.jpg',
                'Images/App_Header_Banner.jpg',
              ],
              manifest: {
                id: '/',
                name: 'مدير الحجوزات الفردية IRM | Individual Reservations Manager',
                short_name: 'IRM Pro',
                description:
                  'نظام تجاري متكامل لإدارة الوساطة وإعادة بيع الحجوزات الفندقية، العقود، والمخزون الليلي بنمط Offline-First.',
                theme_color: '#0F1D3A',
                background_color: '#FAF8F5',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                dir: 'rtl',
                lang: 'ar',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              devOptions: {
                enabled: false,
                suppressWarnings: true,
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                navigateFallback: '/index.html',
                maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
                runtimeCaching: [],
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: false as const,
      ws: false as const,
      forwardConsole: false as const,
      host: true,
      port: 3000,
      watch: null,
    },
  };
});

