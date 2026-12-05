const cinemas = "https://v3-cinemeta.strem.io";
const google = "https://google.serper.dev/search";
const webpage = "https://scrape.serper.dev";
const timeout = 4500;

async function readJson(url, options, fetchJson) {
  const response = await fetchJson(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
  });
  if (response.status === 404 && !options) return {};
  if (!response.ok) throw new Error(`Kaynak HTTP ${response.status} döndürdü.`);
  return response.json();
}

function normalize(value) {
  return String(value ?? "")
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function publicUrl(value, base) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value, base);
    if (
      url.protocol === "https:" && !url.username && !url.password && !url.port &&
      url.hostname.includes(".") && !/^(?:[\d.]+)$/.test(url.hostname) &&
      !/\.(?:local|localhost|internal|test)$/i.test(url.hostname)
    ) return url;
  } catch {
    return undefined;
  }
}

function playableUrl(value, base) {
  const url = publicUrl(value, base);
  if (url && /\.(?:m3u8|mp4|webm)$/i.test(url.pathname)) return url.href;
}

async function localizedName(type, item, upstream) {
  if (item.originalName) return item.originalName;
  if (!/^\d+$/.test(String(item.moviedb_id))) return item.name;
  const path = type === "movie" ? "movie" : "tv";
  try {
    const response = await upstream(
      `https://www.themoviedb.org/${path}/${item.moviedb_id}?language=tr-TR`,
      { signal: AbortSignal.timeout(2500) },
    );
    if (!response.ok) return item.name;
    const title = (await response.text()).match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1];
    return title?.replace(/&quot;/g, '"').replace(/&#(?:39|x27);/gi, "'").replace(/&amp;/g, "&") || item.name;
  } catch {
    return item.name;
  }
}

function matches(result, names, season, episode) {
  const title = normalize(result.title);
  const text = `${title} ${normalize(result.snippet)}`;
  const inText = ` ${text} `;
  if (!names.some(name => inText.includes(` ${name} `))) return false;
  if (/\b(fragman\w*|trailer\w*|teaser\w*|ozet\w*|kesit\w*|klip\w*|inceleme\w*|reaction\w*)\b/.test(title)) {
    return false;
  }
  if (/\b(kirala|satin al|ucretli abonelik|rent|buy)\b/.test(text) &&
      !/\b(ucretsiz|bedava|free)\b/.test(text)) return false;
  if (!/\b(izle|izleyin|watch|full|tek parca|bolum|episode)\b/.test(text)) return false;
  if (episode === undefined) return true;
  const explicitSeason = text.match(/\b(?:0*(\d+) sezon|season 0*(\d+)|s0*(\d+)e\d+)\b/);
  if (explicitSeason && Number(explicitSeason[1] ?? explicitSeason[2] ?? explicitSeason[3]) !== season) {
    return false;
  }
  if (!explicitSeason && season !== 1) return false;
  return new RegExp(`\\b(?:0*${episode} bolum|(?:bolum|episode) 0*${episode}|s0*${season}e0*${episode})\\b`).test(text);
}

function createSearch({ apiKey, upstream = fetch }) {
  const cache = new Map();
  const post = (endpoint, body) => readJson(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-KEY": apiKey },
    body: JSON.stringify(body),
  }, upstream);

  async function catalog(type, query) {
    if (!query) return [];
    const payload = await readJson(
      `${cinemas}/catalog/${type}/top/search=${encodeURIComponent(query)}.json`, null, upstream,
    );
    return (payload.metas ?? []).filter(item => /^tt\d+$/.test(item.id)).slice(0, 25);
  }

  async function meta(type, id) {
    const payload = await readJson(`${cinemas}/meta/${type}/${id}.json`, null, upstream);
    const item = payload.meta;
    if (!Array.isArray(item?.videos)) return item;
    return {
      ...item,
      videos: item.videos.map(video => ({
        ...video,
        title: video.title || video.name || `${video.episode}. Bölüm`,
      })),
    };
  }

  async function findStreams(type, id, season, episode) {
    const item = await meta(type, id);
    if (!item?.name) return [];
    if (type === "series" && !item.videos?.some(video =>
      Number(video.season) === season && Number(video.episode) === episode
    )) return [];

    const name = await localizedName(type, item, upstream);
    const names = [name, item.name].map(normalize).filter(Boolean);
    const year = String(item.year ?? item.releaseInfo ?? "").match(/^\d{4}/)?.[0];
    const query = type === "movie"
      ? `${name} ${year ?? ""} film ücretsiz full izle`
      : `${name} ${season}. sezon ${episode}. bölüm full izle`;
    const search = await post(google, { q: query.replace(/\s+/g, " "), gl: "tr", hl: "tr", num: 10 });
    const seen = new Set();
    const results = (search.organic ?? []).filter(result => {
      const url = publicUrl(result.link);
      if (!url || seen.has(url.href) || !matches(result, names, season, episode)) return false;
      seen.add(url.href);
      return true;
    }).slice(0, 6);

    return Promise.all(results.map(async (result, index) => {
      const url = publicUrl(result.link);
      const display = { name: url.hostname, title: result.title };
      let direct = playableUrl(url.href);
      if (!direct && index < 2) {
        try {
          const page = await post(webpage, { url: url.href, includeVideos: true });
          const videos = page.videos ?? [];
          // A single media candidate avoids selecting a trailer, ad or another episode.
          if (Array.isArray(videos) && videos.length === 1) {
            const [video] = videos;
            direct = playableUrl(video?.src ?? video?.url ?? video, url);
          }
        } catch {
          // The published watch page is still available as a result from the search.
        }
      }
      if (direct) return { ...display, url: direct };
      return { ...display, title: `${result.title} · Sitede aç`, externalUrl: url.href };
    }));
  }

  async function streams(type, id, season, episode) {
    const key = `${type}:${id}:${season}:${episode}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.result;
    const result = findStreams(type, id, season, episode).catch(error => {
      if (cache.get(key)?.result === result) cache.delete(key);
      throw error;
    });
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    cache.set(key, { result, expiresAt: Date.now() + 10 * 60 * 1000 });
    return result;
  }

  return { catalog, meta, streams };
}

module.exports = { createSearch };
