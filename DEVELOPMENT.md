# bilet: geliştirme

Kullanım için [README](README.md).

## Kurulum ve test

Node 20 ya da üstü gerekir.

```bash
npm install
npm test        # bütün testler
npm run build   # public/: tanıtım sayfası + kurulabilir script
```

Testler scripti değiştirmeden çalıştırır. Yerel bir sunucu ebilet'in `train-availability` uç noktasını taklit eder, script jsdom'daki bir sayfaya yüklenir. Aramalar gerçek `XMLHttpRequest` ile yapılır, panel Shadow DOM içinden okunur.

| Dosya | Kapsam |
|---|---|
| `capture.test.js` | Yanıtların yakalanması, DSB koltukları ve ayarı, fiyatlar, "sefer yok" (HTTP 400 / 604), hatalar, fetch |
| `routes.test.js` | Aynı trende koltuk değiştirme, aktarma ve bekleme, sıralama, ayarların etkisi, kalkış saati aralığı |
| `flow.test.js` | Arama sırası (ara duraklar, tren başına duraklar, ebilet'in satmadığı parçalar), HTTP 400'de atlama, siteye istek atmaması, Atla, yenileme sonrası kalıcılık, tekrar kontrol, değişiklik takibi, yanlış tarih uyarısı, ilerleme sayacı |
| `prefill.test.js` | Forma yazma, Ara'ya odaklanma ama basmama, Ara'yı öne çıkaran karartma, sıradakine geçme, sıfırlanan formu yeniden doldurma, listede olmayan istasyonu atlayıp sonda söyleme ve Tekrar dene |
| `ui.test.js` | Adımlar (başla, arama, duraklat, bitti), açılışta hiçbir şey yapmaması, yolculuk değiştirme, küçültme, ayarlar, veri silme, hata olmaması |
| `a11y.test.js` | Duyurular, yeniden çizimde odak, sekmelerde ok tuşları, düğme adları, Alt+Shift+K, sesli bildirim |
| `site.test.js` | Build çıktısı, tanıtım sayfasının dili, metin karşılıkları, sekmeleri, altbilgi |

Scripti değiştirdiğinde:

1. `src/ebilet-koltuk-bulucu.user.js` içinde `@version`'ı ve baştaki `const VERSION`'ı, `package.json`'daki sürümü artır (`npm test` ikisinin aynı olduğunu kontrol eder).
2. `npm test`. Her push'ta GitHub Actions testleri Node'un güncel LTS sürümünde çalıştırır.
3. main'e gelince site yeniden kurulur; Tampermonkey `ebilet-koltuk-bulucu.meta.js`'te yeni sürümü görünce kullanıcılara kendiliğinden gider.

## Yayın

Site [bilet.sarman.tools](https://bilet.sarman.tools/) adresinde (ebilet.sarman.tools ve biletbul.sarman.tools da aynı sayfayı açar), Cloudflare'de statik dosya sunan bir Worker olarak çalışır ([`wrangler.jsonc`](wrangler.jsonc)). Cloudflare tarafında elle bir şey kurulmaz ve derlenmez: main'e her push'ta [`deploy.yml`](.github/workflows/deploy.yml) testleri çalıştırır, `public/`'i derler, artifact olarak saklar ve `wrangler deploy` ile yayınlar.

Bunun için repoda iki secret gerekir (Settings → Secrets and variables → Actions):

| Secret | Nereden |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → "Edit Cloudflare Workers" şablonu |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare panelinde Workers & Pages sayfasının sağında |

Secret yoksa iş yine yeşil biter, yalnızca yayın adımını atlar.

## Yapı

```
src/ebilet-koltuk-bulucu.user.js   userscript (tek dosya, bağımlılık yok)
site/llms.txt, robots.txt, sitemap.xml  LLM'ler ve arama motorları için, olduğu gibi kopyalanır
site/index.html                    tanıtım sayfası (kod bloğuna build ilk satırları koyar; tamamı açılınca ya da kopyalanınca script dosyasından çekilir)
scripts/build.js                   site/ + src/ → public/
wrangler.jsonc                     Cloudflare: public/'i sunan Worker
test/                              node:test + jsdom testleri
.github/workflows/test.yml         CI: Node güncel LTS
.github/workflows/deploy.yml       main → build → Cloudflare
```

## Arama sırası

Panel en az aramayla yer bulmaya çalışır. Bir arama, iki istasyon arasındaki **bütün trenleri** kapsar.

- Önce yolculuk süresinin ortasına en yakın ana durağa bakar (Ankara–İstanbul'da Eskişehir; durak sayısına göre değil). Oraya yer varsa oradan sona, yoksa daha yakın bir durağa bakar; oraya yer yoksa oradan devamını sormaz.
- Bir tren baştan sona gidebilir olunca (tek koltukta ya da aynı trende koltuk değiştirerek) durur ve bakmadığı trenleri yazar. Yalnız başka trene aktarmalı bir rota çıkarsa devam eder. Ana duraklarda bir şey çıkmazsa küçük duraklara iner.
- Yalnız hâlâ yeri olmayan trenlerin kendi durakları sorulur; ebilet'in satmadığı parçalar, sitenin tarayıcıda tuttuğu istasyon listesine bakılarak atlanır. "Sıradaki arama · 2 / 7" sayacındaki toplam o anki plana göredir, küçülebilir.
- Yavaş trenler: o gün YHT varken ekspres ve bölgesel trenler (ebilet'in `type` alanı), bir de aynı yolu en hızlı trenin 1,5 katı ya da daha uzun sürede gidenler.
- Fiyat: koltuklar sınıflara dağılmışsa (1 ekonomi + 1 business) ucuzdan başlayarak toplanır. Başka sınıfta da yer varsa fiyatı parçanın altında yazar.
- Saat aralığı: daraltmak yeni arama gerektirmez, genişletince yeni kalkışların eksik parçaları sorulur.
- Listede olmayan istasyon ya da HTTP 400: arama beklemeden atlanır, sonda yazılır; **Tekrar dene** yalnız atlananları yeniden sorar.
- Sayfa açılınca panel kendiliğinden bir şey yapmaz. Yarım kalan yolculuk, aynı aramayı yeniden yapınca kaldığı yerden sürer. 20 dakikadan eski bilgiler uyarıyla gösterilir.

## Erişilebilirlik ayrıntısı

- **Klavye.** `Alt` + `Shift` + `K` paneli açar (küçültülmüşse de) ve odağı "Formu doldur"a getirir. Sekmeler arasında ok tuşları, `Home` ve `End` ile geçilir. Kalkış saati aralığı iki saat kutusuyla girilir. Panel her aramada yeniden çizilse de odak aynı düğmede kalır; ebilet formundaki odağı da çalmaz.
- **Ekran okuyucu.** Her aramanın sonucu sessizce duyurulur: "Ankara Gar → İstanbul(Söğütlüçeşme): 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: …". Hatalar acil duyuru (`role="alert"`) olarak okunur. Sekmeler, ilerleme çubuğu ve saat aralığı grubu ARIA ile tanımlıdır.
- **Sesli bildirim.** Ayarlardan açılırsa aynı duyurular tarayıcının konuşma sentezi ile okunur. Yalnızca cihazda çalışan (`localService`) bir Türkçe ses kullanılır; metin hiçbir sunucuya gitmez. Böyle bir ses yoksa ayarlarda bunu söyler ve konuşmaz.
- **Sesle kontrol.** Düğmelerin erişilebilir adı ekranda yazanı içerir. macOS Sesle Denetim, Windows Sesli Erişim ya da Android Voice Access ile "Formu doldur'a tıkla" gibi komutlar çalışır. Script kendi ses tanıması yapmaz: tarayıcıların konuşma tanıma API'si sesi bir sunucuya gönderiyor.

Sitede dil, atlama bağlantısı, görsellerin metin karşılıkları, klavyeyle çalışan sekmeler ve en az 4.5:1 yazı karşıtlığı (açık ve koyu temada) var; testler bunları jsdom'da doğrular.
