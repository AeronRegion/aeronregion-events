/// <reference types="astro/client" />
declare namespace App {
  interface Locals { user: import('./lib/server').User | null }
}
/** Build number (astro.config.mjs). */
declare const __BUILD__: string;
