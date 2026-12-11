import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";

type CartOption = {
  id: number;
  name: string;
  priceModifier: number;
};

type CartAddon = {
  id: number;
  name: string;
  priceModifier: number;
};

type CartItem = {
  id: number;
  categoryItemId: number;
  productName: string;
  quantity: number;
  basePrice: number;
  unitPrice: number;
  lineTotal: number;
  options: CartOption[];
  addons: CartAddon[];
};

type Cart = {
  id: number;
  restaurantId: number;
  restaurantName: string;
  items: CartItem[];
  totalAmount: number;
};

type Address = {
  id: number;
  title: string;
  city: string;
  district: string;
  addressLine: string;
};

type Props = {
  onClose: () => void;
  onOrderCreated: () => void | Promise<void>;
};

function formatPrice(value: number) {
  return value.toLocaleString("tr-TR", {
    style: "currency",
    currency: "TRY",
  });
}

export default function CartCheckout({ onClose, onOrderCreated }: Props) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingItemId, setUpdatingItemId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [isCreatingAddress, setIsCreatingAddress] = useState(false);
  const [promotionCode, setPromotionCode] = useState("");
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderId, setOrderId] = useState<number | null>(null);

  const [addressForm, setAddressForm] = useState({
    title: "",
    city: "",
    district: "",
    addressLine: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [cartData, addressData] = await Promise.all([
        apiRequest<Cart | null>("/api/cart"),
        apiRequest<Address[]>("/api/addresses"),
      ]);

      setCart(cartData);
      setAddresses(addressData ?? []);

      setSelectedAddressId((current) =>
        current || String(addressData?.[0]?.id ?? "")
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Sepet bilgileri yüklenemedi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateQuantity = async (item: CartItem, quantity: number) => {
    if (quantity < 1) return;

    setUpdatingItemId(item.id);
    setError("");

    try {
      await apiRequest<unknown>(
        `/api/cart/items/${item.id}`,
        "PUT",
        {
          quantity,
          optionIds: item.options.map((option) => option.id),
          addonIds: item.addons.map((addon) => addon.id),
        }
      );

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ürün güncellenemedi.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const removeItem = async (itemId: number) => {
    setUpdatingItemId(itemId);
    setError("");

    try {
      await apiRequest<unknown>(
        `/api/cart/items/${itemId}`,
        "DELETE"
      );

      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ürün silinemedi.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const createAddress = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsCreatingAddress(true);
    setError("");

    try {
      const createdAddress = await apiRequest<Address>(
        "/api/addresses",
        "POST",
        addressForm
      );

      await loadData();

      if (createdAddress?.id) {
        setSelectedAddressId(String(createdAddress.id));
      }

      setAddressForm({
        title: "",
        city: "",
        district: "",
        addressLine: "",
      });

      setShowAddressForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adres eklenemedi.");
    } finally {
      setIsCreatingAddress(false);
    }
  };

  const createOrder = async () => {
    if (!selectedAddressId) {
      setError("Lütfen bir teslimat adresi seç.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const result = await apiRequest<{ id?: number }>(
        "/api/orders",
        "POST",
        {
          addressId: Number(selectedAddressId),
          promotionCode: promotionCode.trim() || null,
        }
      );

      setOrderId(result?.id ?? null);
      setOrderPlaced(true);
      setCart(null);
      await onOrderCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sipariş oluşturulamadı.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cart-overlay" onClick={onClose}>
      <section
        className="cart-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="cart-header">
          <div>
            <span className="section-eyebrow">LEZZET KAPINDA</span>
            <h2 id="cart-title">
              {orderPlaced ? "Siparişin alındı" : "Sepetim"}
            </h2>
          </div>
          <button
            className="cart-close-button"
            type="button"
            onClick={onClose}
            aria-label="Sepeti kapat"
          >
            ×
          </button>
        </header>

        {orderPlaced ? (
          <div className="cart-success">
            <div className="cart-success-icon">✓</div>
            <h3>Siparişin başarıyla oluşturuldu!</h3>
            {orderId !== null && <p>Sipariş numaran: #{orderId}</p>}
            <p>Sipariş durumunu hesabından takip edebilirsin.</p>
            <button
              className="cart-checkout-button"
              type="button"
              onClick={onClose}
            >
              Alışverişe dön
            </button>
          </div>
        ) : loading ? (
          <p className="cart-status">Sepetin yükleniyor...</p>
        ) : (
          <>
            {error && <div className="cart-error">{error}</div>}

            {!cart || cart.items.length === 0 ? (
              <div className="cart-empty">
                <div className="cart-empty-icon">🛒</div>
                <h3>Sepetin şu an boş</h3>
                <p>Menüden sevdiğin ürünleri ekleyebilirsin.</p>
                <button
                  className="cart-checkout-button"
                  type="button"
                  onClick={onClose}
                >
                  Menüye dön
                </button>
              </div>
            ) : (
              <div className="cart-content">
                <div className="cart-restaurant-name">
                  {cart.restaurantName}
                </div>

                <div className="cart-items">
                  {cart.items.map((item) => (
                    <article className="cart-line" key={item.id}>
                      <div className="cart-line-info">
                        <div className="cart-line-heading">
                          <h3>{item.productName}</h3>
                          <strong>{formatPrice(item.lineTotal)}</strong>
                        </div>

                        <p className="cart-line-unit-price">
                          Birim fiyat: {formatPrice(item.unitPrice)}
                        </p>

                        {item.options.map((option) => (
                          <p className="cart-line-detail" key={option.id}>
                            {option.name}
                            {option.priceModifier > 0 &&
                              ` (+${formatPrice(option.priceModifier)})`}
                          </p>
                        ))}

                        {item.addons.map((addon) => (
                          <p className="cart-line-detail" key={addon.id}>
                            + {addon.name}
                            {addon.priceModifier > 0 &&
                              ` (+${formatPrice(addon.priceModifier)})`}
                          </p>
                        ))}

                        <div className="cart-line-actions">
                          <div className="cart-quantity-control">
                            <button
                              type="button"
                              disabled={
                                item.quantity <= 1 ||
                                updatingItemId === item.id
                              }
                              onClick={() =>
                                void updateQuantity(item, item.quantity - 1)
                              }
                              aria-label="Adedi azalt"
                            >
                              −
                            </button>
                            <span>{item.quantity}</span>
                            <button
                              type="button"
                              disabled={updatingItemId === item.id}
                              onClick={() =>
                                void updateQuantity(item, item.quantity + 1)
                              }
                              aria-label="Adedi artır"
                            >
                              +
                            </button>
                          </div>

                          <button
                            className="cart-remove-button"
                            type="button"
                            disabled={updatingItemId === item.id}
                            onClick={() => void removeItem(item.id)}
                          >
                            Sepetten çıkar
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                <section className="cart-address-section">
                  <div className="cart-section-heading">
                    <h3>Teslimat adresi</h3>
                    <button
                      type="button"
                      onClick={() => setShowAddressForm((value) => !value)}
                    >
                      {showAddressForm ? "Vazgeç" : "+ Yeni adres"}
                    </button>
                  </div>

                  {addresses.length > 0 ? (
                    <select
                      className="cart-address-select"
                      value={selectedAddressId}
                      onChange={(event) =>
                        setSelectedAddressId(event.target.value)
                      }
                    >
                      <option value="">Adres seç</option>
                      {addresses.map((address) => (
                        <option key={address.id} value={address.id}>
                          {address.title} — {address.district}, {address.city}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="cart-status">
                      Sipariş vermek için önce bir adres eklemelisin.
                    </p>
                  )}

                  {showAddressForm && (
                    <form
                      className="cart-address-form"
                      onSubmit={createAddress}
                    >
                      <input
                        required
                        maxLength={100}
                        placeholder="Adres başlığı (Ev, İş...)"
                        value={addressForm.title}
                        onChange={(event) =>
                          setAddressForm({
                            ...addressForm,
                            title: event.target.value,
                          })
                        }
                      />
                      <input
                        required
                        maxLength={100}
                        placeholder="Şehir"
                        value={addressForm.city}
                        onChange={(event) =>
                          setAddressForm({
                            ...addressForm,
                            city: event.target.value,
                          })
                        }
                      />
                      <input
                        required
                        maxLength={100}
                        placeholder="İlçe"
                        value={addressForm.district}
                        onChange={(event) =>
                          setAddressForm({
                            ...addressForm,
                            district: event.target.value,
                          })
                        }
                      />
                      <textarea
                        required
                        maxLength={1000}
                        placeholder="Açık adres"
                        value={addressForm.addressLine}
                        onChange={(event) =>
                          setAddressForm({
                            ...addressForm,
                            addressLine: event.target.value,
                          })
                        }
                      />
                      <button
                        className="cart-checkout-button"
                        type="submit"
                        disabled={isCreatingAddress}
                      >
                        {isCreatingAddress ? "Kaydediliyor..." : "Adresi kaydet"}
                      </button>
                    </form>
                  )}
                </section>

                <section className="cart-summary">
                  <label htmlFor="promotion-code">Promosyon kodu</label>
                  <input
                    id="promotion-code"
                    className="cart-promotion-input"
                    placeholder="Kodun varsa gir"
                    value={promotionCode}
                    onChange={(event) => setPromotionCode(event.target.value)}
                  />

                  <div className="cart-total-row">
                    <span>Toplam</span>
                    <strong>{formatPrice(cart.totalAmount)}</strong>
                  </div>

                  <button
                    className="cart-checkout-button"
                    type="button"
                    disabled={
                      isSubmitting ||
                      !selectedAddressId ||
                      cart.items.length === 0
                    }
                    onClick={() => void createOrder()}
                  >
                    {isSubmitting ? "Sipariş oluşturuluyor..." : "Siparişi oluştur"}
                  </button>
                  <p className="cart-checkout-note">
                    Sipariş oluşturulduğunda sepetin otomatik olarak temizlenir.
                  </p>
                </section>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}