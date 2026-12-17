import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		withPwa(
			{
				compilerOptions: {
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter()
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
					scope: '/',
					start_url: '/',
					icons: [
						{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
						{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
					],
					shortcuts: [
						{ name: 'Избранные города', short_name: 'Избранное', url: '/favorites' },
						{ name: 'Обзор погоды', short_name: 'Обзор', url: '/' }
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
								cacheName: 'WeatherReport-forecast',
								networkTimeoutSeconds: 5,
								expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 },
								cacheableResponse: { statuses: [0, 200] }
							}
						},
						{
							urlPattern: /^https:\/\/geocoding-api\.open-meteo\.com\/.*/i,
							handler: 'StaleWhileRevalidate',
							options: {
								cacheName: 'WeatherReport-geocoding',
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