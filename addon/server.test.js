const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { createAddon } = require("./server");

test("seçili bölümü Google'da arar ve ilgisiz sonuçları eler", async t => {
  let googleRequests = 0;
  const title = {
    id: "tt1534360", name: "Ezel", type: "series",
    videos: [{ id: "tt1534360:2:3", season: 2, episode: 3, title: "3. Bölüm" }],
  };
  const server = createAddon({
    apiKey: "test-key",
    async upstream(url, options) {
      const { hostname, pathname } = new URL(url);
      if (hostname === "v3-cinemeta.strem.io") {
        return Response.json(pathname.startsWith("/catalog") ? { metas: [title] } : { meta: title });
      }
      assert.equal(options.headers["X-API-KEY"], "test-key");
      if (hostname === "google.serper.dev") {
        googleRequests++;
        const query = JSON.parse(options.body);
        assert.equal(query.gl, "tr");
        assert.equal(query.hl, "tr");
        assert.equal(query.q, "Ezel 2. sezon 3. bölüm full izle");
        return Response.json({
          organic: [
            { title: "Ezel 2. Sezon 3. Bölüm İzle", link: "https://publisher.example/episode" },
            { title: "Ezel S02E03 izle", link: "https://archive.example/episode" },
            { title: "Ezel 1. Sezon 3. Bölüm İzle", link: "https://publisher.example/wrong-season" },
            { title: "Ezel 2. Sezon 30. Bölüm İzle", link: "https://publisher.example/wrong-episode" },
            { title: "Ezel 2. Sezon 3. Bölüm Fragmanı İzle", link: "https://publisher.example/trailer" },
          ],
        });
      }
      assert.equal(hostname, "scrape.serper.dev");
      const { url: watchUrl } = JSON.parse(options.body);
      if (watchUrl.startsWith("https://publisher.example/")) {
        return Response.json({ videos: [{ src: "https://media.example/episode.mp4" }] });
      }
      return Response.json({});
    },
  }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = async path => {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    return response.json();
  };
  assert.equal((await get("/manifest.json")).name, "SeriesFinder TR");
  assert.equal((await get("/catalog/series/seriesfinder-tr/search=Ezel.json")).metas[0].id, title.id);
  assert.equal((await get("/meta/series/tt1534360.json")).meta.videos[0].id, title.videos[0].id);
  const path = "/stream/series/tt1534360%3A2%3A3.json";
  const payload = await get(path);
  assert.equal(payload.streams.length, 2);
  assert.equal(payload.streams[0].url, "https://media.example/episode.mp4");
  assert.equal(payload.streams[1].externalUrl, "https://archive.example/episode");
  assert.deepEqual(await get(path), payload);
  assert.equal(googleRequests, 1);
});
