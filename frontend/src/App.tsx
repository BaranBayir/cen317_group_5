import { useCallback, useEffect, useMemo, useState } from "react";
import AuthControls, { type AuthUser } from "./AuthControls";
import RestaurantDashboard from "./RestaurantDashboard";
import CourierDashboard from "./CourierDashboard";
import AdminDashboard from "./AdminDashboard";
import MenuItemCard from "./MenuItemCard";
import CartCheckout from "./CartCheckout";
import OrderHistory from "./OrderHistory";
import { apiRequest } from "./api";
import "./App.css";

type Restaurant = {
  id: number;
  name: string;
  cuisine: string;
  rating: string;
  time: string;
  price: string;
  category: string;
  image: string;
  badge: string;
  dish: string;
  dishPrice: string;
  address?: string;
  phoneNumber?: string;
};

type ApiRestaurant = {
  id: number;
  name: string;
  address: string;
  phoneNumber: string;
};

type RestaurantMenu = {
  restaurantId: number;
  restaurantName: string;
  categories: MenuCategory[];
};

type MenuCategory = {
  id: number;
  name: string;
  items: MenuItem[];
};

type MenuItem = {
  id: number;
  name: string;
  price: number;
  photoUrl: string | null;
  productDescription: string | null;
  optionGroups: MenuOptionGroup[];
  addons: MenuAddon[];
};

type MenuOptionGroup = {
  id: number;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
};

type MenuOption = {
  id: number;
  name: string;
  priceModifier: number;
};

type MenuAddon = {
  id: number;
  name: string;
  priceModifier: number;
};

const categories = [
  { id: "all", name: "Tümü", emoji: "✨" },
  { id: "burger", name: "Burger", emoji: "🍔" },
  { id: "pizza", name: "Pizza", emoji: "🍕" },
  { id: "chicken", name: "Tavuk", emoji: "🍗" },
  { id: "dessert", name: "Tatlı", emoji: "🍰" },
  { id: "healthy", name: "Sağlıklı", emoji: "🥗" },
];

const demoRestaurants: Restaurant[] = [
  {
    id: 1,
    name: "Burger House",
    cuisine: "Burger • Amerikan",
    rating: "4.9",
    time: "20-30 dk",
    price: "₺₺",
    category: "burger",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=700",
    badge: "Çok sevilen",
    dish: "Double Cheeseburger",
    dishPrice: "₺245",
  },
  {
    id: 2,
    name: "Pizza Napoli",
    cuisine: "Pizza • İtalyan",
    rating: "4.8",
    time: "25-35 dk",
    price: "₺₺",
    category: "pizza",
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=700",
    badge: "Popüler",
    dish: "Karışık Pizza",
    dishPrice: "₺290",
  },
  {
    id: 3,
    name: "Chicken Time",
    cuisine: "Tavuk • Fast Food",
    rating: "4.7",
    time: "15-25 dk",
    price: "₺",
    category: "chicken",
    image: "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=700",
    badge: "Hızlı teslimat",
    dish: "Çıtır Tavuk Menü",
    dishPrice: "₺210",
  },
  {
    id: 4,
    name: "Sweet Dreams",
    cuisine: "Tatlı • Pastane",
    rating: "4.9",
    time: "20-30 dk",
    price: "₺₺",
    category: "dessert",
    image: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=700",
    badge: "Tatlı molası",
    dish: "Çikolatalı Pasta",
    dishPrice: "₺165",
  },
  {
    id: 5,
    name: "Green Bowl",
    cuisine: "Salata • Sağlıklı",
    rating: "4.6",
    time: "15-25 dk",
    price: "₺₺",
    category: "healthy",
    image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=700",
    badge: "Hafif ve lezzetli",
    dish: "Akdeniz Bowl",
    dishPrice: "₺185",
  },
  {
    id: 6,
    name: "Urban Pizza",
    cuisine: "Pizza • Fast Food",
    rating: "4.8",
    time: "20-30 dk",
    price: "₺₺",
    category: "pizza",
    image: "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=700",
    badge: "Favori",
    dish: "Margarita Pizza",
    dishPrice: "₺230",
  },
];

function App() {
  const [activeCategory, setActiveCategory] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [cartCount, setCartCount] = useState(0);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isRestaurantDashboardOpen, setIsRestaurantDashboardOpen] = useState(false);
  const [menuRevision, setMenuRevision] = useState(0);
  const [isCourierDashboardOpen, setIsCourierDashboardOpen] = useState(false);
  const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [isLoadingRestaurants, setIsLoadingRestaurants] = useState(true);
  const [restaurantError, setRestaurantError] = useState("");
  const [selectedMenu, setSelectedMenu] = useState<RestaurantMenu | null>(null);
  const [isLoadingMenu, setIsLoadingMenu] = useState(false);
  const [menuError, setMenuError] = useState("");

  const handleAuthUserChange = useCallback((user: AuthUser | null) => {
    setAuthUser(user);

    if (!user?.roles.includes("restaurant_owner")) {
      setIsRestaurantDashboardOpen(false);
    }

    if (!user?.roles.includes("courier")) {
      setIsCourierDashboardOpen(false);
    }
    if (!user?.roles.includes("admin")) {
      setIsAdminDashboardOpen(false);
    }
  }, []);
  const refreshCartCount = useCallback(async () => {
    try {
      const cart = await apiRequest<{ items?: { quantity: number }[] } | null>(
        "/api/cart"
      );

      const count = (cart?.items ?? []).reduce(
        (total, item) => total + item.quantity,
        0
      );

      setCartCount(count);
    } catch {
      setCartCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshCartCount();
  }, [refreshCartCount]);

  useEffect(() => {
    let isActive = true;

    const loadRestaurants = async () => {
      try {
        const response = await fetch("/api/restaurants");

        if (!response.ok) {
          throw new Error("Restoranlar yüklenemedi.");
        }

        const data: ApiRestaurant[] = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("API beklenmeyen bir veri döndürdü.");
        }

        const mappedRestaurants = data.map((item) => {
          const fallback = demoRestaurants.find(
            (restaurant) => restaurant.id === item.id
          );

          const presentation: Restaurant = fallback ?? {
            id: item.id,
            name: item.name,
            cuisine: "Restoran",
            rating: "",
            time: "",
            price: "",
            category: "all",
            image: "https://images.unsplash.com/photo-1547592180-85f173990554?w=900",
            badge: "",
            dish: "",
            dishPrice: "",
          };

          return {
            ...presentation,
            id: item.id,
            name: item.name,
            cuisine: "Restoran",
            rating: "",
            time: "",
            price: "",
            badge: "",
            dish: "",
            dishPrice: "",
            address: item.address,
            phoneNumber: item.phoneNumber,
          };
        });

        if (isActive) {
          setRestaurants(mappedRestaurants);
        }
      } catch (error) {
        if (isActive) {
          setRestaurantError(
            error instanceof Error
              ? error.message
              : "Restoranlar yüklenirken bir hata oluştu."
          );
        }
      } finally {
        if (isActive) {
          setIsLoadingRestaurants(false);
        }
      }
    };

    void loadRestaurants();

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedRestaurant) {
      setSelectedMenu(null);
      setIsLoadingMenu(false);
      setMenuError("");
      return;
    }

    let isActive = true;

    setSelectedMenu(null);
    setMenuError("");
    setIsLoadingMenu(true);

    const loadMenu = async () => {
      try {
        const response = await fetch(
          `/api/restaurants/${selectedRestaurant.id}/menu`
        );

        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? "Bu restoran için menü bulunamadı."
              : "Restoran menüsü yüklenemedi."
          );
        }

        const data: RestaurantMenu = await response.json();

        if (isActive) {
          setSelectedMenu(data);
        }
      } catch (error) {
        if (isActive) {
          setMenuError(
            error instanceof Error
              ? error.message
              : "Menü yüklenirken bir hata oluştu."
          );
        }
      } finally {
        if (isActive) {
          setIsLoadingMenu(false);
        }
      }
    };

    void loadMenu();

    return () => {
      isActive = false;
    };
  }, [selectedRestaurant, menuRevision]);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((restaurant) => {
      const matchesCategory =
        activeCategory === "all" ||
        restaurant.category === activeCategory;

      const search = searchTerm.toLocaleLowerCase("tr-TR");
      const matchesSearch =
        restaurant.name.toLocaleLowerCase("tr-TR").includes(search) ||
        restaurant.cuisine.toLocaleLowerCase("tr-TR").includes(search) ||
        (restaurant.address ?? "").toLocaleLowerCase("tr-TR").includes(search) ||
        (restaurant.phoneNumber ?? "").includes(search);

      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchTerm, restaurants]);

  return (
    <div className="app">
      <header className="navbar">
        <a className="brand" href="#">
          <span className="brand-icon">🍽️</span>
          <span>lezzet<span className="brand-accent">kapında</span></span>
        </a>

        <nav className="nav-links">
          <a href="#restaurants">Restoranlar</a>
          <a href="#how-it-works">Nasıl Çalışır?</a>
          <a href="#orders" onClick={(event) => { event.preventDefault(); setIsOrdersOpen(true); }}>Siparişlerim</a>
                  {authUser?.roles.includes("restaurant_owner") && (
            <a
              href="#restaurant-dashboard"
              onClick={(event) => {
                event.preventDefault();
                setIsRestaurantDashboardOpen(true);
              }}
            >
              Restoran Yönetimi
            </a>
          )}
          {authUser?.roles.includes("courier") && (
            <a href="#courier-dashboard" onClick={(event) => {
              event.preventDefault();
              setIsCourierDashboardOpen(true);
            }}>
              Kurye Paneli
            </a>
          )}
          {authUser?.roles.includes("admin") && (
            <a href="#admin-dashboard" onClick={(event) => {
              event.preventDefault();
              setIsAdminDashboardOpen(true);
            }}>
              Admin Paneli
            </a>
          )}
        </nav>

        <AuthControls onUserChange={handleAuthUserChange} />
  <button
          className="cart-button"
          type="button"
          onClick={() => {
            setIsCartOpen(true);
            void refreshCartCount();
          }}
        >
          🛒 Sepetim
          <span className="cart-count">{cartCount}</span>
        </button>
      </header>
      {isCartOpen && (
        <CartCheckout
          onClose={() => setIsCartOpen(false)}
          onOrderCreated={refreshCartCount}
        />
      )}

      {isOrdersOpen && (
        <OrderHistory onClose={() => setIsOrdersOpen(false)} />
      )}

      {isRestaurantDashboardOpen && authUser?.roles.includes("restaurant_owner") && (
        <RestaurantDashboard
          onClose={() => setIsRestaurantDashboardOpen(false)}
          onMenuChanged={() => setMenuRevision((revision) => revision + 1)}
        />
      )}
      {isCourierDashboardOpen && authUser?.roles.includes("courier") && (
        <CourierDashboard onClose={() => setIsCourierDashboardOpen(false)} />
      )}
      {isAdminDashboardOpen && authUser?.roles.includes("admin") && (
        <AdminDashboard onClose={() => setIsAdminDashboardOpen(false)} />
      )}
      <main>
        <section className="hero">
          <div className="hero-content">
            <span className="eyebrow">✨ LEZZETLİ ANLARIN ADRESİ</span>
            <h1>
              En sevdiğin lezzetler,
              <span> kapına gelsin!</span>
            </h1>
            <p>
              Şehrindeki en güzel restoranları keşfet.
              Siparişini kolayca ver, lezzetin tadını çıkar.
            </p>

            <form
              className="search-box"
              onSubmit={(event) => event.preventDefault()}
            >
              <span>🔍</span>
              <input
                type="text"
                placeholder="Restoran veya mutfak ara..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  document.getElementById("restaurants")?.scrollIntoView({
                    behavior: "smooth",
                  });
                }}
              />
              <button type="submit">Ara</button>
            </form>

            <div className="hero-points">
              <span>✓ Kolay sipariş</span>
              <span>✓ Güvenli ödeme</span>
              <span>✓ Hızlı teslimat</span>
            </div>
          </div>

          <div className="hero-visual">
            <img
              src="https://images.unsplash.com/photo-1547592180-85f173990554?w=900"
              alt="Lezzetli yemekler"
            />
            <div className="floating-card">
              <span className="floating-icon">⭐</span>
              <div>
                <strong>4.9 / 5</strong>
                <small>Müşteri memnuniyeti</small>
              </div>
            </div>
            <div className="delivery-tag">🛵 Lezzet kapında!</div>
          </div>
        </section>

        <section className="categories-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">NE YEMEK İSTERSİN?</span>
              <h2>Kategorileri keşfet</h2>
            </div>
            <p>Canın ne çekiyorsa burada!</p>
          </div>

          <div className="categories">
            {categories.map((category) => (
              <button
                key={category.id}
                className={`category-card ${
                  activeCategory === category.id ? "active" : ""
                }`}
                onClick={() => {
                  setActiveCategory(category.id);
                  document.getElementById("restaurants")?.scrollIntoView({
                    behavior: "smooth",
                  });
                }}
              >
                <span className="category-emoji">{category.emoji}</span>
                <span>{category.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="restaurants-section" id="restaurants">
          <div className="section-heading">
            <div>
              <span className="eyebrow">SENİN İÇİN SEÇTİK</span>
              <h2>Popüler restoranlar</h2>
            </div>
            <span className="restaurant-count">
              {filteredRestaurants.length} restoran bulundu
            </span>
          </div>

          {isLoadingRestaurants && <p>Restoranlar yükleniyor...</p>}
          {restaurantError && <p>{restaurantError}</p>}

          <div className="restaurant-grid">
            {filteredRestaurants.map((restaurant) => (
              <article className="restaurant-card" key={restaurant.id}>
                <div className="restaurant-image">
                  <img src={restaurant.image} alt={restaurant.name} />
                  {restaurant.badge && <span className="restaurant-badge">{restaurant.badge}</span>}
                </div>

                <div className="restaurant-info">
                  <div className="restaurant-title">
                    <h3>{restaurant.name}</h3>
                    {restaurant.rating && <span className="rating">⭐ {restaurant.rating}</span>}
                  </div>
                  <p>{restaurant.address || restaurant.cuisine}</p>
                  {restaurant.phoneNumber && <p>{restaurant.phoneNumber}</p>}

                  {(restaurant.time || restaurant.price) && (
                    <div className="restaurant-meta">
                      {restaurant.time && <span>🕒 {restaurant.time}</span>}
                      {restaurant.price && <span>{restaurant.price}</span>}
                    </div>
                  )}

                  <button
                    className="restaurant-button"
                    onClick={() => setSelectedRestaurant(restaurant)}
                  >
                    Menüyü incele <span>→</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {!isLoadingRestaurants && !restaurantError && filteredRestaurants.length === 0 && (
            <div className="empty-state">
              <span>🔎</span>
              <h3>Restoran bulunamadı</h3>
              <p>Başka bir arama yapmayı deneyebilirsin.</p>
              <button
                onClick={() => {
                  setSearchTerm("");
                  setActiveCategory("all");
                }}
              >
                Tüm restoranları göster
              </button>
            </div>
          )}
        </section>

        <section className="promo-section">
          <div>
            <span className="eyebrow">LEZZETLİ BİR SÜRPRİZ</span>
            <h2>Güzel yemekler, güzel anlar!</h2>
            <p>Sevdiğin lezzetleri keşfetmeye hemen başla.</p>
            <a href="#restaurants" className="promo-button">
              Restoranları keşfet →
            </a>
          </div>
          <div className="promo-emoji">🍕🍔🍟</div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="section-heading centered">
            <div>
              <span className="eyebrow">ÇOK KOLAY</span>
              <h2>Nasıl çalışır?</h2>
            </div>
          </div>

          <div className="steps-grid">
            <div className="step-card">
              <span>🔍</span>
              <h3>Restoranını seç</h3>
              <p>Sevdiğin restoranı ve yemekleri keşfet.</p>
            </div>
            <div className="step-card">
              <span>🛒</span>
              <h3>Siparişini oluştur</h3>
              <p>İstediğin lezzetleri sepetine ekle.</p>
            </div>
            <div className="step-card">
              <span>🛵</span>
              <h3>Kapında teslim al</h3>
              <p>Siparişinin tadını çıkarmaya hazırlan!</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <a className="brand" href="#">
          <span className="brand-icon">🍽️</span>
          <span>lezzet<span className="brand-accent">kapında</span></span>
        </a>
        <p>Lezzet kapında, mutluluk sofranda. ❤️</p>
        <small>© 2026 Lezzet Kapında. Tüm hakları saklıdır.</small>
      </footer>

      {selectedRestaurant && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedRestaurant(null)}
        >
          <div
            className="restaurant-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedRestaurant.name} menüsü`}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedRestaurant(null)}
              aria-label="Kapat"
            >
              ×
            </button>
            <img
              src={selectedRestaurant.image}
              alt={selectedRestaurant.name}
            />
            <div className="modal-content">
              <span className="eyebrow">RESTORAN MENÜSÜ</span>
              <h2>{selectedRestaurant.name}</h2>
              <p>{selectedRestaurant.address || selectedRestaurant.cuisine}</p>
              <div className="menu-content">
                {isLoadingMenu && (
                  <p className="menu-status">Menü yükleniyor...</p>
                )}

                {menuError && (
                  <p className="menu-status menu-error" role="alert">
                    {menuError}
                  </p>
                )}

                {selectedMenu && selectedMenu.categories.length === 0 && (
                  <p className="menu-status">
                    Bu restoranda henüz menü ürünü bulunmuyor.
                  </p>
                )}

                {selectedMenu?.categories.map((category) => (
                  <section className="menu-category" key={category.id}>
                    <h3>{category.name}</h3>

                    {category.items.map((item) => (
                      <MenuItemCard item={item} onAdded={refreshCartCount} />
                    ))}
                  </section>
                ))}
              </div>
              <small className="demo-note">
                Bu, arayüz demosudur. Gerçek sipariş işlemini API bağlantısıyla ekleyeceğiz.
              </small>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
