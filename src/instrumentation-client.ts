import { initBotId } from "botid/client/core";

/**
 * Vercel BotID: protección anti-bots invisible (sustituye a Cloudflare Turnstile).
 * Adjunta las cabeceras de verificación a las rutas listadas; el servidor las valida
 * con `checkBotId()`. Toda ruta que llame a `checkBotId()` DEBE figurar aquí, o
 * rechazará también a los usuarios reales.
 */
initBotId({
  protect: [{ path: "/api/contact", method: "POST" }],
});
