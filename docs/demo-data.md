# Geliştirme ortamı örnek verileri

`SampleDataSeeder`, Development ortamında `DemoCatalogSeeder` üzerinden restoran
ve menü örneklerini tamamlar. Yeni bir migration gerektirmez.

## Katalog

Boş bir örnek katalogda mevcut iki demo restoranla birlikte 10 restoran,
40 kategori ve 133 ürün hazırlanır. Ana yemekler, yan lezzetler, tatlılar ve
içecekler bulunur. Ürünlere göre porsiyon/boyut, protein veya acı tercihleri ve
ücretli eklentiler sunulur. Fiyatlar ve adresler gösterim amaçlıdır.

| Restoran | Kategori | Ürün |
| --- | ---: | ---: |
| Demo Burger House | 4 | 14 |
| Demo Pizza House | 4 | 14 |
| Anadolu Kebap | 4 | 13 |
| Çıtır Tavuk Mutfağı | 4 | 13 |
| Ege Bowl ve Salata | 4 | 13 |
| Sakura Sushi | 4 | 13 |
| Wok Sokağı | 4 | 13 |
| Dürüm Atölyesi | 4 | 13 |
| Tatlı Durağı | 4 | 13 |
| Mola Kahve | 4 | 14 |

## Yeni restoran sahibi hesapları

Aşağıdaki örnek hesapların rolü `restaurant_owner` ve ilk oluşturma parolası
**`DemoMenu2026!`** değeridir.

| Restoran | E-posta |
| --- | --- |
| Anadolu Kebap | `demo.kebap@example.test` |
| Çıtır Tavuk Mutfağı | `demo.chicken@example.test` |
| Ege Bowl ve Salata | `demo.bowl@example.test` |
| Sakura Sushi | `demo.sushi@example.test` |
| Wok Sokağı | `demo.wok@example.test` |
| Dürüm Atölyesi | `demo.durum@example.test` |
| Tatlı Durağı | `demo.dessert@example.test` |
| Mola Kahve | `demo.coffee@example.test` |

`DemoAccounts:CatalogOwnerPassword` yapılandırması verilirse yeni katalog
hesapları o parolayla oluşturulur. Yukarıdaki varsayılan parola yalnızca örnek
geliştirme hesapları içindir. Katalog seeder'ı mevcut hesapların parolalarını
veya güvenlik damgalarını değiştirmez. Önceden bulunan demo owner, admin ve
courier hesaplarının parolaları kendi mevcut yapılandırmalarına bağlıdır.

## Tekrar çalıştırma

Uygulamayı Development ortamında başlatmak yeterlidir:

```powershell
dotnet run --project API --launch-profile https
```

Katalog seeder'ı restoranı sahibi üzerinden, kategoriyi ve ürünü adları
üzerinden bulur; yalnızca eksik kayıtları ekler. Mevcut ürünlerin fiyatlarını,
kimliklerini ve seçeneklerini değiştirmez. Bu yüzden aynı veri ikinci kez
çoğalmaz; sonradan elle eklenen ürünler de korunur. Kullanıcı, rol ve katalog
eklemeleri tek transaction içinde kaydedilir.

## Doğrulama

Yerel veritabanında katalog iki kez çalıştırıldı; ikinci çalışmada kayıt
sayıları değişmedi. Sekiz yeni hesabın parola doğrulaması, rolü ve restoran
bağlantısı kontrol edildi. On restoranın menüleri servis üzerinden okundu;
her birinden gerekli seçenekler seçilerek sepete ürün eklendi ve kaldırıldı.
Sepet doğrulamasındaki geçici müşteri ve sepet kayıtları transaction sonunda
geri alındı. Önceden bulunan dört hesap ve beş ürünün alanlarının korunduğu
ayrıca doğrulandı.
