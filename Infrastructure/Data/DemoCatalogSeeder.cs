using Domain.Entities;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Infrastructure.Data;

// Called only by the Development sample-data pipeline.
public static class DemoCatalogSeeder
{
    public const string DefaultOwnerPassword = "DemoMenu2026!";

    public static async Task SeedAsync(
        UserManager<ApplicationUser> userManager,
        AppDbContext dbContext,
        IConfiguration configuration)
    {
        var password = configuration["DemoAccounts:CatalogOwnerPassword"]
            ?? DefaultOwnerPassword;

        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        foreach (var sample in CreateCatalog())
        {
            var owner = await userManager.FindByEmailAsync(sample.Email);
            if (owner is null)
            {
                owner = new ApplicationUser
                {
                    UserName = sample.Email,
                    Email = sample.Email,
                    FirstName = sample.OwnerFirstName,
                    LastName = "Demo"
                };
                EnsureSucceeded(await userManager.CreateAsync(owner, password), sample.Email);
            }

            // Existing users retain their passwords and security stamps.
            if (!await userManager.IsInRoleAsync(owner, RoleNames.RestaurantOwner))
                EnsureSucceeded(
                    await userManager.AddToRoleAsync(owner, RoleNames.RestaurantOwner),
                    sample.Email);

            var restaurant = await dbContext.Restaurants
                .AsSplitQuery()
                .Include(r => r.Menu)
                    .ThenInclude(m => m.Categories)
                        .ThenInclude(c => c.CategoryItems)
                .SingleOrDefaultAsync(r => r.UserId == owner.Id);

            if (restaurant is null)
            {
                restaurant = new Restaurant
                {
                    UserId = owner.Id,
                    Name = sample.Name,
                    Address = sample.Address,
                    PhoneNumber = sample.Phone,
                    Menu = new Menu()
                };
                dbContext.Restaurants.Add(restaurant);
            }

            restaurant.Menu ??= new Menu();
            // Once the sample catalog has been added, leave the owner's edits in place.
            if (restaurant.Menu.HasDemoCatalog)
                continue;

            foreach (var sampleCategory in sample.Categories)
            {
                var category = restaurant.Menu.Categories.FirstOrDefault(
                    c => string.Equals(c.Name, sampleCategory.Name,
                        StringComparison.OrdinalIgnoreCase));

                if (category is null)
                {
                    restaurant.Menu.Categories.Add(sampleCategory);
                    continue;
                }

                foreach (var item in sampleCategory.CategoryItems)
                {
                    // Add missing products without replacing prices, selections or IDs
                    // that may already be referenced by carts and historical orders.
                    if (!category.CategoryItems.Any(existing =>
                        string.Equals(existing.Name, item.Name,
                            StringComparison.OrdinalIgnoreCase)))
                    {
                        category.CategoryItems.Add(item);
                    }
                }
            }

            restaurant.Menu.HasDemoCatalog = true;
            await dbContext.SaveChangesAsync();
        }

        await transaction.CommitAsync();
    }

    private static void EnsureSucceeded(IdentityResult result, string email)
    {
        if (!result.Succeeded)
            throw new InvalidOperationException(
                $"Demo catalog account could not be prepared ({email}): " +
                string.Join(", ", result.Errors.Select(e => e.Description)));
    }

    private sealed record SampleRestaurant(
        string Email, string OwnerFirstName, string Name, string Address,
        string Phone, params Category[] Categories);

    private enum Choices { None, Burger, Pizza, Grill, Chicken, Bowl, Sushi, Wok, Wrap, Sweet, Coffee }

    private static Category Category(string name, params CategoryItem[] items) =>
        new() { Name = name, CategoryItems = items.ToList() };

    private static CategoryItem Product(
        string name, decimal price, string description, Choices choices = Choices.None)
    {
        var item = new CategoryItem
        {
            Name = name, Price = price, ProductDescription = description,
            PhotoUrl = choices switch
            {
                Choices.Burger => "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400",
                Choices.Pizza => "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400",
                Choices.Chicken => "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=400",
                Choices.Bowl => "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400",
                Choices.Sweet => "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=400",
                _ => null
            }
        };

        if (choices == Choices.None)
            return item;

        var (groupName, names, modifiers) = choices switch
        {
            Choices.Pizza => ("Pizza Boyutu", new[] { "Orta", "Büyük", "Aile Boyu" }, new[] { 0m, 65m, 120m }),
            Choices.Burger => ("Boyut", new[] { "Normal", "Büyük" }, new[] { 0m, 45m }),
            Choices.Grill or Choices.Chicken or Choices.Wrap => ("Porsiyon", new[] { "Standart", "Doyurucu" }, new[] { 0m, 70m }),
            Choices.Bowl => ("Protein", new[] { "Falafel", "Izgara Tavuk", "Izgara Hellim" }, new[] { 0m, 40m, 35m }),
            Choices.Sushi => ("Porsiyon", new[] { "8 Parça", "16 Parça" }, new[] { 0m, 190m }),
            Choices.Wok => ("Porsiyon", new[] { "Normal", "Büyük" }, new[] { 0m, 55m }),
            Choices.Coffee => ("Bardak Boyutu", new[] { "Küçük", "Orta", "Büyük" }, new[] { 0m, 15m, 30m }),
            _ => ("Servis", new[] { "Standart", "Dondurmalı" }, new[] { 0m, 35m })
        };

        item.OptionGroups.Add(new OptionGroup
        {
            Name = groupName, IsRequired = true, MinSelect = 1, MaxSelect = 1,
            Options = names.Select((name, index) => new Option
                { Name = name, PriceModifier = modifiers[index] }).ToList()
        });

        if (choices is Choices.Grill or Choices.Chicken or Choices.Wok or Choices.Wrap)
        {
            item.OptionGroups.Add(new OptionGroup
            {
                Name = "Acı Tercihi", IsRequired = false, MinSelect = 0, MaxSelect = 1,
                Options = new List<Option>
                {
                    new() { Name = "Acısız" }, new() { Name = "Az Acılı" },
                    new() { Name = "Bol Acılı" }
                }
            });
        }

        var extras = choices switch
        {
            Choices.Burger => new[] { ("Ekstra Peynir", 25m), ("Ekstra Köfte", 80m), ("Karamelize Soğan", 20m) },
            Choices.Pizza => new[] { ("Ekstra Mozzarella", 40m), ("Mantar", 20m), ("Zeytin", 15m) },
            Choices.Grill or Choices.Chicken or Choices.Wrap => new[] { ("Ekstra Lavaş", 15m), ("Patates Kızartması", 45m), ("Közlenmiş Biber", 20m) },
            Choices.Bowl => new[] { ("Avokado", 40m), ("Ekstra Kinoa", 25m), ("Ceviz", 20m) },
            Choices.Sushi => new[] { ("Ekstra Soya Sosu", 10m), ("Zencefil", 15m), ("Wasabi", 10m) },
            Choices.Wok => new[] { ("Ekstra Sebze", 25m), ("Mantar", 20m), ("Susam", 10m) },
            Choices.Coffee => new[] { ("Ekstra Espresso", 25m), ("Yulaf Sütü", 20m), ("Vanilya Şurubu", 15m) },
            _ => new[] { ("Çikolata Sosu", 20m), ("Fındık", 20m), ("Çilek", 25m) }
        };
        foreach (var (extraName, modifier) in extras)
            item.Addons.Add(new Addon { Name = extraName, PriceModifier = modifier });

        return item;
    }

    private static Category Drinks() => Category("İçecekler",
        Product("Kola", 45m, "Soğuk servis edilen 330 ml kutu içecek."),
        Product("Ayran", 30m, "Geleneksel ayran, 300 ml."),
        Product("Ev Yapımı Limonata", 65m, "Taze limon ve nane ile hazırlanan limonata."),
        Product("Su", 15m, "500 ml içme suyu."));

    private static IReadOnlyList<SampleRestaurant> CreateCatalog() =>
    [
        new("demo.owner@example.test", "Demo", "Demo Burger House", "Örnek adres, Adana", "0000000000",
            Category("Burgerler",
                Product("Klasik Burger", 180m, "Dana köfte, marul, domates ve özel burger sosu.", Choices.Burger),
                Product("Tavuk Burger", 155m, "Çıtır tavuk, turşu ve ballı hardal sos.", Choices.Burger),
                Product("Double Cheeseburger", 285m, "Çift dana köfte ve iki kat cheddar peyniri.", Choices.Burger),
                Product("BBQ Burger", 260m, "Dana köfte, barbekü sos ve karamelize soğan.", Choices.Burger),
                Product("Mantarlı Burger", 245m, "Sote mantar, dana köfte ve eritilmiş peynir.", Choices.Burger)),
            Category("Yan Lezzetler",
                Product("Baharatlı Patates", 85m, "Özel baharat karışımlı çıtır patates."),
                Product("Soğan Halkası", 90m, "8 adet çıtır soğan halkası ve dip sos."),
                Product("Mozzarella Çubukları", 115m, "6 adet peynir çubuğu, marinara sos ile.")),
            Category("Tatlılar",
                Product("Çikolatalı Brownie", 120m, "İçi yumuşak yoğun çikolatalı brownie.", Choices.Sweet),
                Product("San Sebastian", 145m, "Kremamsı cheesecake ve çikolata sosu.", Choices.Sweet)),
            Drinks()),
        new("demo.owner2@example.test", "Demo", "Demo Pizza House", "Örnek adres, Adana", "0000000001",
            Category("Pizzalar",
                Product("Margherita Pizza", 220m, "Domates sosu, mozzarella ve taze fesleğen.", Choices.Pizza),
                Product("Karışık Pizza", 295m, "Sucuk, mantar, zeytin, biber ve mozzarella.", Choices.Pizza),
                Product("Dört Peynirli Pizza", 310m, "Mozzarella, cheddar, parmesan ve beyaz peynir.", Choices.Pizza),
                Product("BBQ Tavuk Pizza", 285m, "Izgara tavuk, mısır, soğan ve barbekü sos.", Choices.Pizza),
                Product("Sebzeli Pizza", 255m, "Mantar, kabak, biber, zeytin ve mısır.", Choices.Pizza)),
            Category("Fırından Yan Lezzetler",
                Product("Sarımsaklı Ekmek", 75m, "Sarımsaklı tereyağı ve maydanozlu fırın ekmeği."),
                Product("Peynirli Ekmek", 95m, "Mozzarella ile fırınlanmış çıtır ekmek."),
                Product("Fırın Patates", 80m, "Kekik ve zeytinyağıyla fırınlanmış patates.")),
            Category("Tatlılar",
                Product("Tiramisu", 140m, "Kahve aromalı mascarpone tatlısı.", Choices.Sweet),
                Product("Çikolatalı Sufle", 130m, "Sıcak servis edilen akışkan çikolatalı sufle.", Choices.Sweet)),
            Drinks()),
        new("demo.kebap@example.test", "Emre", "Anadolu Kebap", "Demo Mahallesi, Kebap Sokak No: 10, Seyhan / Adana", "0000000010",
            Category("Kebaplar",
                Product("Adana Kebap", 290m, "Zırh kıymasıyla hazırlanan kebap, köz sebze ve lavaş.", Choices.Grill),
                Product("Urfa Kebap", 285m, "Acısız kebap, sumaklı soğan ve köz domates.", Choices.Grill),
                Product("Tavuk Şiş", 240m, "Marine edilmiş tavuk şiş, bulgur pilavı ile.", Choices.Grill),
                Product("Karışık Izgara", 430m, "Adana kebap, tavuk şiş ve köfteden oluşan tabak.", Choices.Grill)),
            Category("Mezeler",
                Product("Humus", 85m, "Nohut, tahin ve zeytinyağı ile hazırlanan meze."),
                Product("Acılı Ezme", 70m, "Domates, biber ve nar ekşili günlük ezme."),
                Product("Haydari", 75m, "Süzme yoğurt, sarımsak ve dereotu.")),
            Category("Tatlılar",
                Product("Künefe", 160m, "Peynirli sıcak künefe ve fıstık.", Choices.Sweet),
                Product("Fırın Sütlaç", 110m, "Geleneksel fırın sütlaç.", Choices.Sweet)), Drinks()),
        new("demo.chicken@example.test", "Ece", "Çıtır Tavuk Mutfağı", "Demo Mahallesi, Lezzet Caddesi No: 12, Çukurova / Adana", "0000000011",
            Category("Tavuk Menüler",
                Product("Çıtır Tavuk Menü", 225m, "Çıtır tavuk parçaları ve patates kızartması.", Choices.Chicken),
                Product("Buffalo Kanat", 265m, "8 adet kanat, buffalo sos ve yoğurtlu dip sos.", Choices.Chicken),
                Product("Izgara Tavuk Tabak", 245m, "Izgara tavuk göğsü, pilav ve mevsim salata.", Choices.Chicken),
                Product("Tavuk Şnitzel", 235m, "Pane tavuk, limon ve patates kızartması.", Choices.Chicken)),
            Category("Atıştırmalıklar",
                Product("Nugget", 105m, "8 adet çıtır tavuk nugget."),
                Product("Patates Kızartması", 80m, "Klasik çıtır patates ve ketçap."),
                Product("Coleslaw", 65m, "Lahana, havuç ve hafif yoğurtlu sos.")),
            Category("Tatlılar",
                Product("Brownie", 115m, "Yoğun çikolatalı brownie.", Choices.Sweet),
                Product("Cheesecake", 135m, "Frambuaz soslu cheesecake.", Choices.Sweet)), Drinks()),
        new("demo.bowl@example.test", "Deniz", "Ege Bowl ve Salata", "Demo Mahallesi, Yeşil Sokak No: 8, Çukurova / Adana", "0000000012",
            Category("Bowl Çeşitleri",
                Product("Akdeniz Bowl", 220m, "Bulgur, yeşillik, domates, salatalık ve zeytin.", Choices.Bowl),
                Product("Kinoa Bowl", 255m, "Kinoa, avokado, haşlanmış nohut ve renkli sebzeler.", Choices.Bowl),
                Product("Falafel Bowl", 230m, "Falafel, humus, mor lahana ve tahinli sos.", Choices.Bowl),
                Product("Protein Bowl", 265m, "Esmer pirinç, edamame ve taze mevsim sebzeleri.", Choices.Bowl)),
            Category("Salatalar",
                Product("Mevsim Salata", 125m, "Günlük yeşillikler, domates ve limonlu sos."),
                Product("Hellim Salata", 195m, "Izgara hellim, roka ve kuru domates."),
                Product("Sezar Salata", 205m, "Izgara tavuk, marul, parmesan ve kruton.")),
            Category("Hafif Atıştırmalıklar",
                Product("Humus ve Sebze", 110m, "Humus, havuç ve salatalık çubukları."),
                Product("Yoğurtlu Granola", 125m, "Yoğurt, yulaf granola ve mevsim meyvesi.")), Drinks()),
        new("demo.sushi@example.test", "Selin", "Sakura Sushi", "Demo Mahallesi, Sakura Sokak No: 5, Seyhan / Adana", "0000000013",
            Category("Roll Çeşitleri",
                Product("California Roll", 320m, "Surimi, avokado, salatalık ve susam.", Choices.Sushi),
                Product("Somon Roll", 350m, "Somon, krem peynir ve salatalık.", Choices.Sushi),
                Product("Tempura Roll", 365m, "Çıtır karides, avokado ve özel sos.", Choices.Sushi),
                Product("Veggie Roll", 275m, "Avokado, havuç, salatalık ve susam.", Choices.Sushi)),
            Category("Sushi Tabakları",
                Product("Somon Nigiri", 230m, "4 adet somon nigiri."),
                Product("Avokado Maki", 195m, "6 adet avokado maki."),
                Product("Sakura Paylaşım Tabağı", 590m, "California, somon roll ve makiden 20 parça.")),
            Category("Başlangıçlar",
                Product("Edamame", 115m, "Deniz tuzlu buharda soya fasulyesi."),
                Product("Sebzeli Gyoza", 165m, "6 adet sebzeli Japon mantısı.")), Drinks()),
        new("demo.wok@example.test", "Mert", "Wok Sokağı", "Demo Mahallesi, Uzak Doğu Caddesi No: 16, Seyhan / Adana", "0000000014",
            Category("Noodle Çeşitleri",
                Product("Tavuklu Noodle", 245m, "Tavuk, sebze ve soya soslu yumurtalı noodle.", Choices.Wok),
                Product("Etli Noodle", 295m, "Dana eti, biber, mantar ve özel wok sosu.", Choices.Wok),
                Product("Sebzeli Noodle", 210m, "Brokoli, havuç, kabak ve mantar.", Choices.Wok),
                Product("Teriyaki Noodle", 260m, "Teriyaki soslu tavuk ve susam.", Choices.Wok)),
            Category("Pilav ve Kaseler",
                Product("Sebzeli Kızarmış Pilav", 185m, "Sebze, yumurta ve soya sosuyla wok pilavı."),
                Product("Tavuklu Teriyaki Kase", 250m, "Buharda pirinç üzerinde teriyaki tavuk."),
                Product("Tatlı Ekşi Tavuk", 265m, "Tatlı ekşi soslu çıtır tavuk ve pilav.")),
            Category("Başlangıçlar",
                Product("Sebzeli Spring Roll", 115m, "4 adet sebzeli çıtır börek."),
                Product("Çıtır Karides", 185m, "6 adet çıtır karides ve dip sos.")), Drinks()),
        new("demo.durum@example.test", "Can", "Dürüm Atölyesi", "Demo Mahallesi, Lavaş Sokak No: 22, Yüreğir / Adana", "0000000015",
            Category("Dürümler",
                Product("Et Döner Dürüm", 235m, "Yaprak et döner, domates ve sumaklı soğan.", Choices.Wrap),
                Product("Tavuk Döner Dürüm", 175m, "Tavuk döner, turşu ve özel sos.", Choices.Wrap),
                Product("Adana Dürüm", 220m, "Adana kebap, köz biber ve sumaklı soğan.", Choices.Wrap),
                Product("Falafel Dürüm", 180m, "Falafel, humus, yeşillik ve tahin sos.", Choices.Wrap)),
            Category("Yan Lezzetler",
                Product("Bulgur Pilavı", 65m, "Domatesli ve biberli bulgur pilavı."),
                Product("Patates Kızartması", 75m, "Çıtır patates kızartması."),
                Product("Çoban Salata", 85m, "Domates, salatalık, biber ve nar ekşisi.")),
            Category("Tatlılar",
                Product("Sütlaç", 95m, "Geleneksel sütlü tatlı.", Choices.Sweet),
                Product("Kazandibi", 110m, "Karamelize tabanlı sütlü tatlı.", Choices.Sweet)), Drinks()),
        new("demo.dessert@example.test", "Duru", "Tatlı Durağı", "Demo Mahallesi, Pastane Caddesi No: 7, Çukurova / Adana", "0000000016",
            Category("Pasta ve Cheesecake",
                Product("Çikolatalı Pasta", 150m, "Yoğun çikolata kremalı dilim pasta.", Choices.Sweet),
                Product("Frambuazlı Cheesecake", 155m, "Frambuaz soslu fırın cheesecake.", Choices.Sweet),
                Product("San Sebastian", 165m, "Kremamsı dokulu sade cheesecake.", Choices.Sweet),
                Product("Limonlu Cheesecake", 150m, "Taze limon aromalı cheesecake.", Choices.Sweet)),
            Category("Geleneksel Tatlılar",
                Product("Fıstıklı Baklava", 190m, "4 dilim Antep fıstıklı baklava.", Choices.Sweet),
                Product("Künefe", 170m, "Peynirli sıcak künefe.", Choices.Sweet),
                Product("Fırın Sütlaç", 110m, "Fındık ile servis edilen sütlaç.", Choices.Sweet)),
            Category("Sıcak Tatlılar",
                Product("Çikolatalı Sufle", 140m, "Akışkan çikolatalı sıcak sufle.", Choices.Sweet),
                Product("Waffle", 185m, "Muz, çilek ve çikolata soslu waffle.", Choices.Sweet)), Drinks()),
        new("demo.coffee@example.test", "Ada", "Mola Kahve", "Demo Mahallesi, Kahve Sokak No: 3, Seyhan / Adana", "0000000017",
            Category("Sıcak Kahveler",
                Product("Americano", 85m, "Taze çekilmiş espresso ve sıcak su.", Choices.Coffee),
                Product("Caffe Latte", 105m, "Espresso, sıcak süt ve ince süt köpüğü.", Choices.Coffee),
                Product("Cappuccino", 105m, "Espresso ve yoğun süt köpüğü.", Choices.Coffee),
                Product("Mocha", 120m, "Espresso, çikolata ve sıcak süt.", Choices.Coffee)),
            Category("Soğuk İçecekler",
                Product("Iced Latte", 115m, "Espresso, soğuk süt ve buz.", Choices.Coffee),
                Product("Cold Brew", 110m, "Soğuk demlenmiş kahve.", Choices.Coffee),
                Product("Ev Yapımı Limonata", 75m, "Taze limon, nane ve buz."),
                Product("Çilekli Smoothie", 120m, "Çilek, muz ve yoğurtlu smoothie.")),
            Category("Sandviç ve Tost",
                Product("Kaşarlı Tost", 110m, "Ekşi maya ekmeğinde erimiş kaşar."),
                Product("Hindi Fümeli Sandviç", 155m, "Hindi füme, kaşar ve taze yeşillik."),
                Product("Mozzarella Sandviç", 150m, "Mozzarella, domates ve pesto sos.")),
            Category("Tatlı Molası",
                Product("Havuçlu Kek", 105m, "Cevizli ve tarçınlı havuçlu kek.", Choices.Sweet),
                Product("Çikolatalı Cookie", 80m, "Büyük boy çikolata parçalı kurabiye.", Choices.Sweet),
                Product("Brownie", 115m, "Yoğun çikolatalı brownie.", Choices.Sweet)))
    ];
}
