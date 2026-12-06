# ebilet için Koltuk Bulucu

[![test](https://github.com/yasarcelep/bilet-bul/actions/workflows/test.yml/badge.svg)](https://github.com/yasarcelep/bilet-bul/actions/workflows/test.yml)

TCDD ebilet'te **dolu** görünen bir trende yine de yer bulmak için bir userscript.

Bir tren Ankara → Bozüyük arasında dolu görünebilir, ama Ankara → Polatlı ve Polatlı → Bozüyük parçalarında boş koltuk olabilir. İki ayrı bilet alıp Polatlı'da koltuk değiştirerek ya da orada bekleyip sonraki trene geçerek gidebilirsin. Koltuk Bulucu bu parçaları senin yaptığın aramalardan toplar, gidilebilecek rotaları fiyatıyla sıralar.

> TCDD Taşımacılık ile bağlantısı yoktur. Gönüllü, resmi olmayan bir araçtır.

## İçindekiler

- [Ne yapar, ne yapmaz](#ne-yapar-ne-yapmaz)
- [Kurulum](#kurulum)
- [Kullanım](#kullanım)
- [Ayarlar](#ayarlar)
- [Sınırlar](#sınırlar)
- [Geliştirme](#geliştirme)
- [Lisans](#lisans)

## Ne yapar, ne yapmaz

| Yapar | Yapmaz |
|---|---|
| ebilet'te **senin** yaptığın aramaların yanıtlarını okur | Siteye kendisi istek atmaz |
| Sıradaki aramayı forma yazar, Ara butonuna odaklanır | Ara butonuna basmaz; her aramayı sen Enter ile başlatırsın |
| Parçaları birleştirip rotaları çıkarır: aynı trende koltuk değiştirme, bekleyip aktarma | Cloudflare Turnstile korumasını aşmaya çalışmaz |
| Verileri tarayıcının `localStorage`'ında 6 saat tutar | Hiçbir yere veri göndermez |

Bir arama, iki istasyon arasındaki **bütün trenleri** kapsar. Bu yüzden birkaç arama, bütün rotaları çıkarmaya yeter.

## Kurulum

İki yol var. Denemek için konsol yeterli; sürekli kullanacaksan Tampermonkey kur.

### Tampermonkey (kalıcı, önerilen)

1. Tarayıcına [Tampermonkey](https://www.tampermonkey.net/) eklentisini kur.
2. Chrome'da `chrome://extensions` → Tampermonkey → Ayrıntılar → **Allow User Scripts**'i aç.
3. Tampermonkey → **Yeni script**. İçini sil, [`src/ebilet-koltuk-bulucu.user.js`](src/ebilet-koltuk-bulucu.user.js) dosyasının içeriğini yapıştır, kaydet (`Ctrl/⌘ S`).
4. [ebilet](https://ebilet.tcddtasimacilik.gov.tr/)'i yeni sekmede aç. Panel sağ altta görünür.

Panel görünmüyorsa Tampermonkey ikonuna tıkla ve scriptin bu sitede açık olduğunu kontrol et.

### Konsol (hızlı deneme)

1. ebilet'i aç, geliştirici konsolunu aç: `F12`, Mac'te `⌥ ⌘ J`.
2. Script dosyasının içeriğini yapıştır, Enter'a bas.

Chrome ilk seferde yapıştırmayı engellerse `allow pasting` yaz, Enter'a bas. Sayfa yenilenince kodu tekrar yapıştırman gerekir.

## Kullanım

1. ebilet'te yolculuğunu her zamanki gibi ara, ör. Ankara Gar → Bozüyük YHT.
2. Panelde **Seferler** sekmesini aç, gitmek istediğin kalkış saatlerine tik at. "Dolu olanların hepsini seç" tüm dolu seferleri birden ekler.
3. Paneldeki kutu sıradaki aramayı gösterir ve forma yazar. **Enter'a bas.** Sonuç kendiliğinden okunur, sıradaki arama gelir.
4. **Rotalar** sekmesi her aramadan sonra güncellenir. En ucuz, en erken varış ya da en az bilete göre sıralayabilirsin.
5. Almadan önce rotanın altındaki **Tekrar kontrol et** ile koltukların hâlâ boş olduğunu doğrula. 20 dakikadan eski bilgiler uyarıyla gösterilir.

**Geçmiş** sekmesi yapılan aramaları ve aradaki değişiklikleri gösterir (ör. "0 → 2 boş · yer açıldı"). Bir aramayı yapmak istemezsen **Atla**'ya bas.

Hiç yer yoksa ebilet'te seferin yanındaki 🔔 zil ile TCDD'nin boş yer bildirimini açabilir, bir süre sonra **Hepsini yeniden kontrol et**'e basabilirsin.

## Ayarlar

Paneldeki ⚙ ile açılır. Ayarlar tarayıcıda saklanır.

| Ayar | Varsayılan | Anlamı |
|---|---|---|
| Saat penceresi | 120 dk | Tik attığın kalkışın bu kadar öncesindeki ve sonrasındaki trenler de ilk bilet olabilir |
| En az aktarma süresi | 10 dk | Başka trene geçerken gereken en kısa süre |
| En çok bekleme | 240 dk | Bir istasyonda beklenebilecek en uzun süre |
| Sıradaki aramayı forma yaz | açık | Her aramadan sonra formu otomatik doldurur |

**Tüm verileri sil** yolculuğu, aramaları ve geçmişi temizler.

## Sınırlar

- Tekerlekli sandalye (DSB) koltukları hesaba katılmaz.
- Bir rota en çok 4 biletten oluşur.
- Fiyatlar ebilet'in arama sonucundaki en düşük fiyattır. Bilet alırken fiyat farklı çıkabilir.
- Testler sahte bir sunucuyla çalışır, canlı siteyi kapsamaz. TCDD yanıt yapısını ya da arama formunu değiştirirse testler geçmeye devam eder ama script gerçek sitede bozulabilir. Böyle bir durumda [issue aç](https://github.com/yasarcelep/bilet-bul/issues).

## Geliştirme

Node 20 ya da üstü gerekir.

```bash
npm install
npm test        # bütün testler
npm run build   # src/ değişince index.html'deki kodu günceller
```

Testler scripti değiştirmeden çalıştırır. Yerel bir sunucu ebilet'in `train-availability` uç noktasını taklit eder, script jsdom'daki bir sayfaya yüklenir. Aramalar gerçek `XMLHttpRequest` ile yapılır, panel Shadow DOM içinden okunur.

| Dosya | Kapsam |
|---|---|
| `capture.test.js` | Yanıtların yakalanması, DSB koltukları, fiyatlar, "sefer yok" (HTTP 400 / 604), hatalar, fetch |
| `routes.test.js` | Aynı trende koltuk değiştirme, aktarma ve bekleme, sıralama, ayarların etkisi, birden çok hedef |
| `flow.test.js` | Arama sırası, siteye istek atmaması, Atla, yenileme sonrası kalıcılık, tekrar kontrol, değişiklik takibi, ilerleme sayacı |
| `prefill.test.js` | Forma yazma, Ara'ya odaklanma ama basmama, sıradakine geçme, sıfırlanan formu yeniden doldurma |
| `ui.test.js` | Boş durumlar, tik atma, küçültme, ayarların kalıcılığı, veri silme, hata olmaması |
| `index.test.js` | `index.html`'deki kodun `src/` ile aynı olması |

Scripti değiştirdiğinde:

1. `src/ebilet-koltuk-bulucu.user.js` içinde `@version`'ı ve sondaki `console.info` satırını, `package.json`'daki sürümü artır.
2. `npm run build` ile tanıtım sayfasını güncelle.
3. `npm test`. Her push'ta GitHub Actions testleri Node 20, 22 ve 24'te çalıştırır.

### Yapı

```
src/ebilet-koltuk-bulucu.user.js   userscript (tek dosya, bağımlılık yok)
index.html                         tanıtım sayfası; "Kodu kopyala" için scriptin kopyasını taşır
scripts/build-index.js             src/ → index.html
test/                              node:test + jsdom testleri
.github/workflows/test.yml         CI
```

## Lisans

[GPL-3.0](LICENSE)
