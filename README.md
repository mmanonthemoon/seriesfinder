# SeriesFinder

SeriesFinder, Nuvio için bir dizi yayını eklenti deposudur. Sağlayıcı, Nuvio'nun gönderdiği TMDB veya IMDb kimliğini sezon ve bölüm numarasıyla birlikte eşleştirir ve doğrudan video bağlantısını döndürür.

## Nuvio'ya ekleme

1. **Ayarlar → Eklentiler (Plugins) → Depo ekle** menüsünü aç.
2. [Geliştirme dalının manifest adresini](https://raw.githubusercontent.com/mmanonthemoon/seriesfinder/nuvio-starter/manifest.json) ekle. Gerekirse **SeriesFinder** sağlayıcısını etkinleştir.
3. **Pioneer One (2010)** dizisinde 1. sezonun 1. bölümünü aç. Yayın seçeneklerinde **SeriesFinder** kaynağını seç.

İlk sürümde **Pioneer One – Earthfall** örnek olarak kayıtlıdır. Bölüm Josh Bernhard ve Bracey Smith'in çalışmasıdır. [CC BY-NC-SA 3.0 lisansı](https://creativecommons.org/licenses/by-nc-sa/3.0/) · [Lisans kaydı](https://liris-accede.ec-lyon.fr/database.php) · [Video kaynağı](https://archive.org/details/pioneer-one-ep.-1-earthfall-pilot)

## Yeni bölüm ekleme

[`providers/seriesfinder.js`](providers/seriesfinder.js) dosyasındaki `series` listesine dizinin TMDB ve IMDb kimliğini ekle. `episodes` alanında bölümün anahtarını `sezon:bölüm` biçiminde yaz ve başlığını, doğrudan HTTPS video adresini ve dilini gir. İlgili dizinin kaydı varsa aynı kayda yeni bölüm ekle.

Node.js yüklüyse örnek eşleşmeyi yerelde kontrol edebilirsin.

```sh
node -e 'require("./providers/seriesfinder").getStreams("33050", "tv", 1, 1).then(console.log)'
```
