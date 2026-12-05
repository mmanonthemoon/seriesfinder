const providerName = "SeriesFinder";

const series = [
  {
    tmdbId: "33050",
    imdbId: "tt1748166",
    episodes: {
      "1:1": {
        title: "Pioneer One · Earthfall (S01E01) · CC BY-NC-SA 3.0",
        url: "https://archive.org/download/pioneer-one-ep.-1-earthfall-pilot/PIONEER%20ONE%20Ep.1%20Earthfall-Pilot.mp4",
        language: "en",
      },
    },
  },
];

async function getStreams(id, type, season, episode) {
  if (type !== "tv" && type !== "series") return [];

  const mediaId = String(id).trim().toLowerCase().replace(/^tmdb:/, "");
  const show = series.find(({ tmdbId, imdbId }) =>
    mediaId === tmdbId || mediaId === imdbId
  );
  const stream = show?.episodes[`${season}:${episode}`];

  return stream ? [{ name: providerName, ...stream }] : [];
}

module.exports = { getStreams };
