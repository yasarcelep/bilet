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

### Konsol (önerilen, kurulum gerekmez)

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

1. ebilet'te yolculuğunu her zamanki gibi ara, ör. Ankara Gar → İstanbul(Söğütlüçeşme). Panel o günün hızlı trenlerini not alır.
2. Panel sıradaki ara parçayı forma yazar ve Ara düğmesini öne çıkarır. **Enter tuşuna bas.** Sonuç kendiliğinden okunur, sıradaki arama gelir. Yapmak istemediğin aramayı **Atla**.
3. Bir trende baştan sona yer bulununca aramalar durur. **Rotalar** sekmesi en ucuz, en erken varış ya da en az bilete göre sıralar. **Duraklat** ile istediğin an bakabilirsin.
4. Saati uymuyorsa **Başka saatlere de bak**: panel henüz bakmadığı trenleri saatleriyle yazar, onları da arar; yapılmış aramaları tekrar istemez.
5. Almadan önce rotanın altındaki **Tekrar kontrol et** ile koltukların hâlâ boş olduğunu doğrula.

Ayrıca:

- **Saat aralığı:** Kalkış ya da varış saatine göre bir aralık seçersen yalnız o trenler aranır.
- **Kişi sayısı:** ebilet'te kaç kişilik aradıysan her parçada en az o kadar koltuk arar; yan yana olacaklarını bilemez. Fiyat bütün yolcuların toplamıdır (tam bilet; indirimli yolcuyla daha düşük çıkabilir).
- **Yavaş trenler** (YHT varken ekspres, bölgesel) varsayılan aranmaz; Ayarlar'dan açılır.
- Hiç yer yoksa ebilet'teki 🔔 zil ile boş yer bildirimini aç, bir süre sonra **Hepsini yeniden kontrol et**.

Panelin hangi aramaları hangi sırayla istediği [DEVELOPMENT.md](DEVELOPMENT.md#arama-sırası)'de.

## Ayarlar

Paneldeki ⚙ ile açılır. Ayarlar tarayıcıda saklanır.

| Ayar | Varsayılan | Anlamı |
|---|---|---|
| En az aktarma süresi | 10 dk | Başka trene geçerken gereken en kısa süre |
| En çok bekleme | 240 dk | Bir istasyonda beklenebilecek en uzun süre |
| Sıradaki aramayı forma yaz | açık | Her aramadan sonra formu otomatik doldurur |
| Yavaş trenlere de bak | kapalı | YHT olmayan trenleri ve aynı yolu en hızlı trenin 1,5 katı ya da daha uzun sürede giden trenleri ve yalnız onların durduğu durakları da arar. Kapalıyken arama sayısı azalır |
| Sesli bildirim | kapalı | Arama sonuçlarını cihazdaki Türkçe sesle okur |
| Engelli koltuklarını da say | kapalı | Tekerlekli sandalye (DSB) koltuklarını da boş yer sayar. Bu koltuklar engelli yolcular ve refakatçileri içindir; bilet alırken belge istenebilir. Açıp kapatmak yeni arama gerektirmez |

**Tüm verileri sil** yolculuğu, aramaları ve geçmişi temizler.

## Erişilebilirlik

Panel klavyeyle, ekran okuyucuyla ve sesle kullanılabilir; panel de site de WCAG 2.2 AA hedefler.

- `Alt` + `Shift` + `K` paneli açar ve odağı panele getirir.
- Her aramanın sonucu ekran okuyucuya duyurulur. **Sesli bildirim** açılırsa cihazdaki Türkçe sesle okunur; metin hiçbir yere gitmez.
- Düğme adları ekranda yazanla aynı, sesle kontrol komutları çalışır.

Gerçek bir ekran okuyucuyla henüz denenmedi. Sorun görürsen [bildir](https://github.com/yasarcelep/bilet/issues).

## Sınırlar

- Tekerlekli sandalye (DSB) koltukları varsayılan olarak hesaba katılmaz; [Ayarlar](#ayarlar)'dan açılabilir.
- Bir rota en çok 4 biletten oluşur.
- Fiyatlar ebilet'in arama sonucundaki en düşük fiyattır. Bilet alırken fiyat farklı çıkabilir.
- Testler sahte bir sunucuyla çalışır, canlı siteyi kapsamaz. TCDD yanıt yapısını ya da arama formunu değiştirirse testler geçmeye devam eder ama script gerçek sitede bozulabilir. Böyle bir durumda [bildir](https://github.com/yasarcelep/bilet/issues).

## Geliştirme

Test, build, yayın ve dosya yapısı: [DEVELOPMENT.md](DEVELOPMENT.md).

## Lisans

Copyright (C) 2026 Yasar Celep. [Server Side Public License, sürüm 1 (SSPL-1.0)](LICENSE).

Kodu kullanabilir, değiştirebilir ve aynı lisansla dağıtabilirsin. bilet'i başkalarına hizmet olarak sunarsan, hizmeti
çalıştırmak için kullandığın bütün kaynak kodu da SSPL ile yayımlaman gerekir (madde 13).
