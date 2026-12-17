# bilet

[![test](https://github.com/yasarcelep/bilet/actions/workflows/test.yml/badge.svg)](https://github.com/yasarcelep/bilet/actions/workflows/test.yml)

TCDD ebilet'te **dolu** görünen bir trende yine de yer bulmak için bir userscript.

Bir tren Ankara → İstanbul arasında dolu görünebilir, ama Ankara → Eskişehir ve Eskişehir → İstanbul parçalarında boş koltuk olabilir. İki ayrı bilet alıp Eskişehir'de koltuk değiştirerek ya da orada bekleyip sonraki trene geçerek gidebilirsin. bilet bu parçaları senin yaptığın aramalardan toplar, gidilebilecek rotaları fiyatıyla sıralar.

Site: **[bilet.sarman.tools](https://bilet.sarman.tools/)**

> **Aktarma senin sorumluluğunda.** Her parça ayrı bir bilettir. Tren gecikir, aktarmayı kaçırır ya da koltuğuna geçemezsen bunun sorumluluğu bilet'te değil. İade ve değişiklik TCDD'nin kurallarına göre olur.

> TCDD Taşımacılık ile bağlantısı yoktur. Gönüllü, resmi olmayan bir araçtır.

## İçindekiler

- [Ne yapar, ne yapmaz](#ne-yapar-ne-yapmaz)
- [Kurulum](#kurulum)
- [Kullanım](#kullanım)
- [Ayarlar](#ayarlar)
- [Erişilebilirlik](#erişilebilirlik)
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

Önerilen yol konsol: hiçbir şey kurman gerekmez.

### Konsol (önerilen)

1. ebilet'i aç, geliştirici konsolunu aç: `F12`, Mac'te `⌥ ⌘ J`.
2. [Script dosyasının](src/ebilet-koltuk-bulucu.user.js) içeriğini yapıştır, Enter tuşuna bas. Panel sağ altta görünür.

Chrome ilk seferde yapıştırmayı engellerse konsola `allow pasting` yaz (yapıştırma değil, elle yaz), Enter tuşuna bas, sonra kodu yeniden yapıştır. Sayfa yenilenince kodu tekrar yapıştırman gerekir.

### Tampermonkey (isteğe bağlı)

ebilet her açıldığında kendiliğinden çalışsın istersen:

1. Tarayıcına [Tampermonkey](https://www.tampermonkey.net/) eklentisini kur.
2. Chrome, Edge ya da Brave'de `chrome://extensions` → Tampermonkey → Ayrıntılar → **Allow User Scripts**'i aç; bu seçenek yoksa **Geliştirici modu**'nu aç. Firefox'ta bu adım yok.
3. [Scripti kur](https://bilet.sarman.tools/ebilet-koltuk-bulucu.user.js) bağlantısını aç. Tampermonkey kurulum ekranını gösterir, **Yükle**'ye bas. Güncellemeler aynı siteden gelir: Tampermonkey yalnız küçük `ebilet-koltuk-bulucu.meta.js` dosyasına bakar, sürüm yeniyse scripti indirir. Hemen almak için Tampermonkey simgesi → **Kullanıcı betiği güncellemelerini kontrol et**. Çalışan sürüm panelin Ayarlar'ında yazar.
4. [ebilet](https://ebilet.tcddtasimacilik.gov.tr/)'i yeni sekmede aç.

Panel görünmüyorsa Tampermonkey ikonuna tıkla ve scriptin bu sitede açık olduğunu kontrol et. Listede hem eski "Bilet Bul" hem yeni "bilet" scripti görünürse "Bilet Bul"u sil; ikisi açıkken iki panel çıkar.

## Kullanım

1. ebilet'te yolculuğunu her zamanki gibi ara, ör. Ankara Gar → İstanbul(Söğütlüçeşme). Panel o günün **bütün hızlı trenlerine** bakar; saat seçmen gerekmez. Hepsi doluysa en az aramayla yer arar: önce yolculuk süresinin ortasına en yakın ana durağa bakar (Ankara–İstanbul'da Eskişehir; durak sayısına göre değil). Oraya yer varsa oradan sona, yoksa daha yakın bir durağa bakar; oraya yer yoksa oradan devamını hiç sormaz. Bir tren baştan sona gidebilir olunca, yani bir koltukta ya da aynı trende koltuk değiştirerek, aramalar durur. Yalnız başka trene aktarmalı bir rota çıkarsa aramaya devam eder. Ana duraklarda bir şey çıkmazsa küçük duraklara iner. ebilet'te kaç kişilik aradıysan her parçada en az o kadar boş koltuk arar (2 kişiyse 2); yan yana olacaklarını söyleyemez. Rotadaki fiyat bütün yolcuların toplamıdır; boş koltuklar iki sınıfa dağılmışsa (1 ekonomi + 1 business) ucuz sınıftan başlayarak hesaplar ve hangi sınıftan kaç koltuk olduğunu yazar. Bir parçada başka sınıfta da yer varsa (ör. Business) onun fiyatı ve boş koltuğu da altında yazar; Seferler sekmesi her sınıfı ayrı gösterir. Çocuk ya da indirimli yolcu varsa gerçek tutar daha düşük çıkabilir; ebilet'in arama sonucunda verdiği fiyat tam bilet fiyatıdır. Yer bulunca durur ve henüz bakmadığı trenleri kalkış saatleriyle yazar. Bulduğu tren sana uymuyorsa (ör. sabah gitmek istiyorsun) **Başka saatlere de bak**'a bas: yeri bulunan trenleri bir kenara koyar, öbür kalkışlara bakar; yapılmış aramaları tekrar istemez. Saat aralığını **kalkışa ya da varışa** göre seçebilirsin (aralık düzenlenirken Kalkış / Varış): varışa göreyse yalnız o saatlerde varan trenler aranır ve rotalar listelenir. Yavaş trenler aranmaz: o gün YHT varken ekspres ve bölgesel trenler (ebilet'in verdiği tren türüne göre), bir de aynı yolu en hızlı trenin 1,5 katı ya da daha uzun sürede gidenler; istersen Ayarlar'dan açarsın.
2. Paneldeki kutu sıradaki ara parçayı gösterir, forma yazar ve ebilet'in Ara düğmesini öne çıkarır (sayfanın geri kalanı kararır). **Enter tuşuna bas.** Sonuç kendiliğinden okunur, sıradaki arama gelir.
3. Aramalar sürerken panel yalnız sıradaki adımı gösterir. **Duraklat** ile istediğin an Rotalar, Seferler ve Geçmiş sekmelerine bakabilir, **Devam et** ile sürdürebilirsin.
4. Belirli saatlerde gitmek istiyorsan **Kalkış saati → Aralık seç** ile en erken ve en geç kalkışı gir. Yalnız o aralıkta kalkan ilk biletler sayılır ve yalnız o trenler için arama yapılır; **Tüm gün** ile geri alınır. Aralığı daraltmak yeni arama gerektirmez, genişletince yeni kalkışların eksik parçaları sorulur.
5. **Rotalar** sekmesi her aramadan sonra güncellenir. En ucuz, en erken varış ya da en az bilete göre sıralayabilirsin.
6. Almadan önce rotanın altındaki **Tekrar kontrol et** ile koltukların hâlâ boş olduğunu doğrula. 20 dakikadan eski bilgiler uyarıyla gösterilir.

Sayfa açılınca panel formu doldurmaz, kendiliğinden bir şey aramaz. Yarım kalan bir yolculuk, aynı aramayı yeniden yaptığında kaldığı yerden sürer; yapılmış aramalar tekrar istenmez.

**Geçmiş** sekmesi yapılan aramaları ve aradaki değişiklikleri gösterir (ör. "0 → 2 boş · yer açıldı"). Bir aramayı yapmak istemezsen **Atla**'ya bas.

**Hangi parçalar aranır.** Panel her istasyon çiftini tek tek denemez. Önce başlangıçtan en uzak ara durağa arar (ör. Ankara → Eskişehir); orada bir trende yer çıkarsa hemen o duraktan sona arar (Eskişehir → İstanbul). Sonra bir yakın durakla aynısını yapar. Yalnız hâlâ yeri olmayan trenlerin kendi durakları sorulur; başka tip bir trenin (ör. anahat treninin) durakları hızlı tren için aranmaz. ebilet'in satmadığı parçaları, sitenin tarayıcıda tuttuğu istasyon listesine bakarak atlar. "Sıradaki arama · 2 / 7" gibi sayaçtaki toplam, o ana kadarki plana göredir; parçalar geldikçe küçülebilir.

Bir ara istasyon ebilet'in istasyon listesinde çıkmazsa ya da ebilet bir aramaya sonuç yerine hata verirse (ör. HTTP 400), panel o aramayı beklemeden atlar; istasyon bulunamadıysa aynı istasyonun diğer aramalarını da denemeden geçer. Aramalar bitince neyin atlandığını yazar; **Tekrar dene** yalnız atlanan aramaları yeniden sıraya koyar.

Hiç yer yoksa ebilet'te seferin yanındaki 🔔 zil ile TCDD'nin boş yer bildirimini açabilir, bir süre sonra **Hepsini yeniden kontrol et**'e basabilirsin.

## Ayarlar

Paneldeki ⚙ ile açılır. Ayarlar tarayıcıda saklanır.

| Ayar | Varsayılan | Anlamı |
|---|---|---|
| En az aktarma süresi | 10 dk | Başka trene geçerken gereken en kısa süre |
| En çok bekleme | 240 dk | Bir istasyonda beklenebilecek en uzun süre |
| Sıradaki aramayı forma yaz | açık | Her aramadan sonra formu otomatik doldurur |
| Yavaş trenlere de bak | kapalı | YHT olmayan trenleri ve aynı yolu en hızlı trenin 1,5 katı ya da daha uzun sürede giden trenleri ve yalnız onların durduğu durakları da arar. Kapalıyken arama sayısı azalır |
| Sesli bildirim | kapalı | Arama sonuçlarını cihazdaki Türkçe sesle okur ([ayrıntı](#erişilebilirlik)) |
| Engelli koltuklarını da say | kapalı | Tekerlekli sandalye (DSB) koltuklarını da boş yer sayar. Bu koltuklar engelli yolcular ve refakatçileri içindir; bilet alırken belge istenebilir. Açıp kapatmak yeni arama gerektirmez |

**Tüm verileri sil** yolculuğu, aramaları ve geçmişi temizler.

## Erişilebilirlik

Panel klavyeyle, ekran okuyucuyla ve sesle kullanılabilir.

- **Klavye.** `Alt` + `Shift` + `K` paneli açar (küçültülmüşse de) ve odağı "Formu doldur"a getirir. Sekmeler arasında ok tuşları, `Home` ve `End` ile geçilir. Kalkış saati aralığı iki saat kutusuyla girilir. Panel her aramada yeniden çizilse de odak aynı düğmede kalır; ebilet formundaki odağı da çalmaz.
- **Ekran okuyucu.** Her aramanın sonucu sessizce duyurulur: "Ankara Gar → İstanbul(Söğütlüçeşme): 5 tren, hepsi dolu. Henüz rota yok. Sıradaki arama: …". Hatalar acil duyuru (`role="alert"`) olarak okunur. Sekmeler, ilerleme çubuğu ve saat aralığı grubu ARIA ile tanımlıdır.
- **Sesli bildirim.** Ayarlardan açılırsa aynı duyurular tarayıcının konuşma sentezi ile okunur. Yalnızca cihazda çalışan (`localService`) bir Türkçe ses kullanılır; metin hiçbir sunucuya gitmez. Böyle bir ses yoksa ayarlarda bunu söyler ve konuşmaz.
- **Sesle kontrol.** Düğmelerin erişilebilir adı ekranda yazanı içerir. macOS Sesle Denetim, Windows Sesli Erişim ya da Android Voice Access ile "Formu doldur'a tıkla" gibi komutlar çalışır. Script kendi ses tanıması yapmaz: tarayıcıların konuşma tanıma API'si sesi bir sunucuya gönderiyor.

Panel de tanıtım sayfası da WCAG 2.2 AA düzeyini hedefler. Sayfada dil, atlama bağlantısı, görsellerin metin karşılıkları, klavyeyle çalışan sekmeler, en az 4.5:1 yazı karşıtlığı (açık ve koyu temada) ve bir erişilebilirlik bölümü var. Testler bunları jsdom'da doğrular; gerçek bir ekran okuyucuyla (NVDA, VoiceOver) henüz denenmedi. Sorun görürsen [issue aç](https://github.com/yasarcelep/bilet/issues).

## Sınırlar

- Tekerlekli sandalye (DSB) koltukları varsayılan olarak hesaba katılmaz; [Ayarlar](#ayarlar)'dan açılabilir.
- Bir rota en çok 4 biletten oluşur.
- Fiyatlar ebilet'in arama sonucundaki en düşük fiyattır. Bilet alırken fiyat farklı çıkabilir.
- Testler sahte bir sunucuyla çalışır, canlı siteyi kapsamaz. TCDD yanıt yapısını ya da arama formunu değiştirirse testler geçmeye devam eder ama script gerçek sitede bozulabilir. Böyle bir durumda [issue aç](https://github.com/yasarcelep/bilet/issues).

## Geliştirme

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

### Yayın

Site [bilet.sarman.tools](https://bilet.sarman.tools/) adresinde (ebilet.sarman.tools ve biletbul.sarman.tools da aynı sayfayı açar), Cloudflare'de statik dosya sunan bir Worker olarak çalışır ([`wrangler.jsonc`](wrangler.jsonc)). Cloudflare tarafında elle bir şey kurulmaz ve derlenmez: main'e her push'ta [`deploy.yml`](.github/workflows/deploy.yml) testleri çalıştırır, `public/`'i derler, artifact olarak saklar ve `wrangler deploy` ile yayınlar.

Bunun için repoda iki secret gerekir (Settings → Secrets and variables → Actions):

| Secret | Nereden |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → "Edit Cloudflare Workers" şablonu |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare panelinde Workers & Pages sayfasının sağında |

Secret yoksa iş yine yeşil biter, yalnızca yayın adımını atlar.

### Yapı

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

## Lisans

Copyright (C) 2026 Yasar Celep. [Server Side Public License, sürüm 1 (SSPL-1.0)](LICENSE).

Kodu kullanabilir, değiştirebilir ve aynı lisansla dağıtabilirsin. bilet'i başkalarına hizmet olarak sunarsan, hizmeti
çalıştırmak için kullandığın bütün kaynak kodu da SSPL ile yayımlaman gerekir (madde 13).
