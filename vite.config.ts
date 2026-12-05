import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import cloudflare from '@sveltejs/adapter-cloudflare';
import node from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

// Cloudflare by default (the public dashboard on D1). `ADAPTER=node` builds the Node server hal
// runs for the tracker's /road and /trends: they read ruststeve's insight store, an embedded
// SurrealDB through a native addon, which only Node can load.
const adapter = process.env.ADAPTER === 'node' ? node : cloudflare;

export default defineConfig({
	// Vendored steve imports `typecraft` as a bare specifier (33 files); map it to
	// the copy living in src/lib/typecraft so we don't rewrite every import.
	resolve: {
		alias: {
			typecraft: fileURLToPath(new URL('./src/lib/typecraft/index.ts', import.meta.url))
		}
	},
	server: {
		host: '0.0.0.0'
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			adapter: adapter(),
			typescript: {
				config: (config) => ({
					...config,
					include: [...config.include, '../drizzle.config.ts']
				})
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
