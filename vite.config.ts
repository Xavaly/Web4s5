import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vite';

// BASE_PATH пустой для корневого домена (Netlify, Cloudflare Pages, username.github.io)
// и равен '/имя-репозитория' для проектного сайта GitHub Pages.
const base ='' //(process.env.BASE_PATH ?? '').replace(/\/+$/, '');
const asset = (path: string) => `${base}${path}`;

export default defineConfig({
	plugins: [
		withPwa(
			{
				compilerOptions: {
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter(),
				paths: { base }
			},
			{
				registerType: 'autoUpdate',
				manifest: {
					name: 'WeatherReport — погода офлайн',
					short_name: 'WeatherReport',
					description:
						'Прогноз погоды с почасовой детализацией, избранными городами и работой без интернета.',
					lang: 'ru',
					dir: 'ltr',
					categories: ['weather', 'utilities', 'productivity'],
					theme_color: '#04060f',
					background_color: '#04060f',
					display: 'standalone',
					display_override: ['window-controls-overlay', 'standalone', 'browser'],
					orientation: 'any',
					scope: asset('/'),
					start_url: asset('/'),
					icons: [
						{ src: asset('/icon.svg'), sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
						{ src: asset('/icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: asset('/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' }
					],
					shortcuts: [
						{ name: 'Избранные города', short_name: 'Избранное', url: asset('/favorites') },
						{ name: 'Обзор погоды', short_name: 'Обзор', url: asset('/') }
					]
				},
				generateSW: {
					cleanupOutdatedCaches: true,
					navigateFallback: null,
					runtimeCaching: [
						{
							urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
							handler: 'NetworkFirst',
							options: {
								cacheName: 'weatherreport-forecast',
								networkTimeoutSeconds: 5,
								expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 },
								cacheableResponse: { statuses: [0, 200] }
							}
						},
						{
							urlPattern: /^https:\/\/geocoding-api\.open-meteo\.com\/.*/i,
							handler: 'StaleWhileRevalidate',
							options: {
								cacheName: 'weatherreport-geocoding',
								expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 7 },
								cacheableResponse: { statuses: [0, 200] }
							}
						}
					]
				}
			}
		)
	]
});