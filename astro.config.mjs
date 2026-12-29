import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://events.aeronregion.net',
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough', imagesBindingName: false }),
  security: { checkOrigin: true },
  vite: { define: { __BUILD__: JSON.stringify(String(Date.now())) } }, // names this build's saved lists (api/dex/events)
  session: false, // we keep our own sessions in D1; no KV namespace needed
});
