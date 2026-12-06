# Bilet Bul

İki şehir arasındaki parçalı bilet seçeneklerini bulmak için hafif, istemci tarafında çalışan bir arama demosu.

## Kullanım

Node.js 18 veya üzeri ile testleri çalıştırın:

```sh
npm test
```

Arayüzü yerel olarak açmak için:

```sh
python3 -m http.server 8000
```

Ardından `http://localhost:8000` adresini ziyaret edin. Arama şu anda örnek sefer verileriyle çalışır; gerçek bilet fiyatı veya müsaitliği sağlamaz. Sonuçlar en fazla bir aktarmalı, en az 30 ve en fazla 360 dakika beklemeli rotalarla sınırlıdır.