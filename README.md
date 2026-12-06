# ebilet için Koltuk Bulucu

TCDD ebilet'te uçtan uca **dolu** görünen trenler için, ara istasyonlardaki boş koltukları birleştirip gidilebilecek rotaları fiyatlarıyla gösteren bir userscript.

Örnek: Ankara → Bozüyük treni dolu görünür, ama Ankara → Polatlı ve Polatlı → Bozüyük parçalarında yer vardır. Aynı trende Polatlı'da koltuk değiştirerek, ya da bir istasyonda bekleyip başka trene geçerek gidilebilir. Panel bu seçenekleri bulur, sıralar ve takip eder.

> TCDD Taşımacılık ile bağlantısı yoktur. Gönüllü, resmi olmayan bir araçtır.

## Nasıl çalışır

- **Siteye kendisi istek atmaz, Ara butonuna basmaz.** ebilet aramaları Cloudflare Turnstile ile korur; script bunu aşmaya çalışmaz. Yalnızca senin ebilet'te yaptığın aramaların yanıtlarını okur.
- Bir arama, iki istasyon arasındaki **bütün trenleri** kapsar. Script bilinen parçaları birleştirip rotaları çıkarır: aynı trende koltuk değiştirme ya da bekleyip aktarma.
- Sıradaki aramayı ebilet'in formuna yazar ve Ara butonuna odaklanır. Aramayı her seferinde **sen Enter'a basarak** başlatırsın.
- Tekerlekli sandalye (DSB) koltukları hesaba katılmaz.
- Veriler yalnızca tarayıcının `localStorage`'ında, 6 saat tutulur.

## Kurulum

**Kalıcı (önerilen): Tampermonkey**

1. Tarayıcına Tampermonkey eklentisini kur.
2. Chrome'da `chrome://extensions` → Tampermonkey → Ayrıntılar → **Allow User Scripts**'i aç.
3. Tampermonkey'de yeni bir script oluştur, içini silip [`src/ebilet-koltuk-bulucu.user.js`](src/ebilet-koltuk-bulucu.user.js) dosyasını yapıştır, kaydet.
4. ebilet'i yeni sekmede aç; panel sağ altta görünür.

**Hızlı: konsol**

ebilet'te geliştirici konsolunu aç (`F12` ya da Mac'te `⌥⌘J`), kodu yapıştır, Enter. Sayfa yenilenince tekrar yapıştırman gerekir.

## Kullanım

1. ebilet'te yolculuğunu ara (ör. Ankara Gar → Bozüyük YHT).
2. Paneldeki **Seferler** sekmesinde gitmek istediğin kalkış saatlerine tik at.
3. Üstteki kutu sıradaki aramayı gösterir ve forma yazar; Enter'a bas.
4. **Rotalar** sekmesi her aramadan sonra güncellenir: en ucuz, en erken varış, en az bilet.
5. **Geçmiş** sekmesi aramaları ve değişiklikleri gösterir ("0 → 2 boş · yer açıldı").

Ayarlar (⚙): saat penceresi, en az aktarma süresi, en çok bekleme süresi, otomatik form doldurma.

## Geliştirme

```bash
npm install
npm test
npm run build   # src/ değişince: index.html'deki kopyalanan kodu günceller
```

Testler Node 20 ve üstünü ister.

Testler (`test/`) scripti değiştirmeden çalıştırır: yerel bir sunucu ebilet'in `train-availability` uç noktasını taklit eder, script jsdom'daki bir sayfaya yüklenir, aramalar gerçek `XMLHttpRequest` ile yapılır ve panel Shadow DOM içinden okunur.

| Dosya | Kapsam |
|---|---|
| `capture.test.js` | Yanıtların yakalanması, DSB koltukları, fiyatlar, "sefer yok" (HTTP 400 / 604), hatalar, fetch |
| `routes.test.js` | Aynı trende koltuk değiştirme, aktarma ve bekleme, sıralama, ayarların etkisi, birden çok hedef |
| `flow.test.js` | Arama sırası, siteye istek atmaması, Atla, yenileme sonrası kalıcılık, tekrar kontrol, değişiklik takibi |
| `prefill.test.js` | Forma yazma, Ara'ya odaklanma ama basmama, sıradakine geçme, sıfırlanan formu yeniden doldurma |
| `ui.test.js` | Boş durumlar, tik atma, küçültme, ayarların kalıcılığı, veri silme, hata olmaması |
| `index.test.js` | `index.html`'deki kodun `src/` ile aynı olması |

Testler canlı siteyi kapsamaz. TCDD yanıt şemasını ya da form yapısını değiştirirse testler geçmeye devam eder ama script gerçek sitede bozulabilir.

## Yapı

```
src/ebilet-koltuk-bulucu.user.js   userscript (tek dosya, bağımlılık yok)
index.html                         tanıtım sayfası; kodu içinde taşır (npm run build)
scripts/build-index.js             src/ → index.html
test/                              node:test + jsdom testleri
.github/workflows/test.yml         her push'ta testler (Node 20, 22, 24)
```
