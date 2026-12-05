const { createServer } = require("node:http");
const manifest = require("./manifest.json");
const { createSearch } = require("./search");

function createAddon({ apiKey, upstream } = {}) {
  const search = createSearch({ apiKey, upstream });
  return createServer(async (request, response) => {
    function send(status, body, maxAge = 0) {
      response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
      });
      response.end(body ? JSON.stringify(body) : undefined);
    }

    if (request.method === "OPTIONS") return send(204);
    if (request.method !== "GET") return send(405, { error: "Yalnızca GET desteklenir." });

    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (pathname === "/manifest.json") return send(200, manifest, 300);

      const catalog = pathname.match(/^\/catalog\/(movie|series)\/seriesfinder-tr(?:\/([^/]+))?\.json$/);
      if (catalog) {
        const query = new URLSearchParams(catalog[2]).get("search")?.trim().slice(0, 160);
        return send(200, { metas: await search.catalog(catalog[1], query) }, 60);
      }

      const resource = pathname.match(/^\/(meta|stream)\/(movie|series)\/([^/]+)\.json$/);
      if (!resource) return send(404, { error: "Kaynak bulunamadı." });
      const [, kind, type, rawId] = resource;
      const id = decodeURIComponent(rawId);

      if (kind === "meta") {
        if (!/^tt\d{7,12}$/.test(id)) return send(404, { error: "Yapım bulunamadı." });
        const meta = await search.meta(type, id);
        return meta ? send(200, { meta }, 300) : send(404, { error: "Yapım bulunamadı." });
      }

      const pattern = type === "movie" ? /^(tt\d{7,12})$/ : /^(tt\d{7,12}):(\d{1,3}):(\d{1,4})$/;
      const video = id.match(pattern);
      if (!video) return send(200, { streams: [] });
      if (!apiKey) return send(503, { error: "Sunucuda SERPER_API_KEY ayarlanmamış." });
      const [, titleId, season, episode] = video;
      const streams = await search.streams(
        type, titleId, season === undefined ? undefined : Number(season),
        episode === undefined ? undefined : Number(episode),
      );
      return send(200, { streams }, 60);
    } catch (error) {
      if (error instanceof URIError) return send(400, { error: "Geçersiz adres." });
      console.error("SeriesFinder kaynak hatası:", error.message);
      return send(502, { error: "Kaynak şu anda yanıt vermiyor." });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createAddon({ apiKey: process.env.SERPER_API_KEY?.trim() }).listen(port, "0.0.0.0", () => {
    console.log(`SeriesFinder TR manifesti http://localhost:${port}/manifest.json`);
  });
}

module.exports = { createAddon };
