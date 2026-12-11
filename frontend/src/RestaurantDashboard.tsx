import { useCallback, useEffect, useState } from "react";
import { HubConnectionBuilder } from "@microsoft/signalr";
import { apiRequest } from "./api";
import "./RestaurantDashboard.css";

type Restaurant = {
  id: number;
  name: string;
  address: string;
  phoneNumber: string;
};

type OrderItem = {
  id: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
  options: {
    optionId: number;
    name: string;
    priceModifier: number;
  }[];
  addons: {
    addonId: number;
    name: string;
    priceModifier: number;
  }[];
};

type Order = {
  id: number;
  status: number;
  isCourierAssigned: boolean;
  restaurantId: number;
  restaurantName: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  deliveryAddress: string;
  promotionCode: string | null;
  promotionName: string | null;
  items: OrderItem[];
  statusHistory: {
    status: number;
    changedAt: string;
  }[];
};

type RestaurantOrderChangedEvent = {
  orderId?: number;
  status?: number;
};

type RestaurantDashboardProps = {
  onClose: () => void;
};

const statusLabels: Record<number, string> = {
  0: "Beklemede",
  1: "Onaylandı",
  2: "Hazırlanıyor",
  3: "Teslim almaya hazır",
  4: "Yolda",
  5: "Teslim edildi",
  6: "İptal edildi",
};

const statusActions: Record<number, string> = {
  1: "Siparişi onayla",
  2: "Hazırlamaya başla",
  3: "Teslim almaya hazır",
  6: "Siparişi iptal et",
};

function getAvailableStatuses(status: number): number[] {
  switch (status) {
    case 0:
      return [1, 6];
    case 1:
      return [2, 6];
    case 2:
      return [3, 6];
    default:
      return [];
  }
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
  }).format(value);
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function RestaurantDashboard({ onClose }: RestaurantDashboardProps) {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    const [restaurantData, orderData] = await Promise.all([
      apiRequest<Restaurant>("/api/restaurants/mine"),
      apiRequest<Order[]>("/api/restaurant/orders"),
    ]);

    const sortedOrders = [...orderData].sort((a, b) => b.id - a.id);

    setRestaurant(restaurantData);
    setOrders(sortedOrders);
    setSelectedOrderId((current) => {
      if (current !== null && sortedOrders.some((order) => order.id === current)) {
        return current;
      }

      return sortedOrders[0]?.id ?? null;
    });
  }, []);

  const refreshOrder = useCallback(async (orderId: number) => {
    const updatedOrder = await apiRequest<Order>(
      `/api/restaurant/orders/${orderId}`
    );

    setOrders((current) =>
      current.map((order) => order.id === orderId ? updatedOrder : order)
    );

    setSelectedOrder((current) =>
      current?.id === orderId ? updatedOrder : current
    );
  }, []);

  useEffect(() => {
    let isActive = true;

    void loadDashboard()
      .catch((loadError: unknown) => {
        if (isActive) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Yönetim paneli yüklenemedi."
          );
        }
      })
      .finally(() => {
        if (isActive) {
          setLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [loadDashboard]);

  useEffect(() => {
    let isActive = true;

    if (selectedOrderId === null) {
      setSelectedOrder(null);
      return;
    }

    setDetailLoading(true);

    void apiRequest<Order>(`/api/restaurant/orders/${selectedOrderId}`)
      .then((order) => {
        if (isActive) {
          setSelectedOrder(order);
        }
      })
      .catch((loadError: unknown) => {
        if (isActive) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Sipariş ayrıntısı yüklenemedi."
          );
        }
      })
      .finally(() => {
        if (isActive) {
          setDetailLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [selectedOrderId]);

  useEffect(() => {
    let isActive = true;

    const connection = new HubConnectionBuilder()
      .withUrl("/hubs/orders", { withCredentials: true })
      .withAutomaticReconnect()
      .build();

    const joinRestaurant = async () => {
      const currentRestaurant = await apiRequest<Restaurant>(
        "/api/restaurants/mine"
      );

      if (isActive) {
        await connection.invoke("JoinRestaurantAsync", currentRestaurant.id);
      }
    };

    const handleRestaurantOrderChanged = (
      event: RestaurantOrderChangedEvent
    ) => {
      void loadDashboard().catch((refreshError) => {
        console.error("Sipariş listesi güncellenemedi.", refreshError);
      });

      if (event.orderId) {
        void refreshOrder(event.orderId).catch((refreshError) => {
          console.error("Sipariş ayrıntısı güncellenemedi.", refreshError);
        });
      }
    };

    connection.on("RestaurantOrderChanged", handleRestaurantOrderChanged);

    connection.onreconnected(() => {
      void joinRestaurant().catch((joinError) => {
        console.error("Restoran canlı takip grubuna yeniden katılınamadı.", joinError);
      });
    });

    void Promise.resolve()
      .then(async () => {
        if (!isActive) return;

        await connection.start();

        if (!isActive) return;

        await joinRestaurant();
        console.info("Restoran siparişleri için canlı takip etkin.");
      })
      .catch((connectionError) => {
        if (isActive) {
          console.error("Restoran canlı bağlantısı kurulamadı.", connectionError);
        }
      });

    return () => {
      isActive = false;
      connection.off("RestaurantOrderChanged", handleRestaurantOrderChanged);
      void connection.stop();
    };
  }, [loadDashboard, refreshOrder]);

  const updateOrderStatus = async (nextStatus: number) => {
    if (!selectedOrder) return;

    setUpdatingStatus(true);
    setError("");

    try {
      const updatedOrder = await apiRequest<Order>(
        `/api/restaurant/orders/${selectedOrder.id}/status`,
        "PATCH",
        { status: nextStatus }
      );

      setSelectedOrder(updatedOrder);
      setOrders((current) =>
        current.map((order) =>
          order.id === updatedOrder.id ? updatedOrder : order
        )
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Sipariş durumu güncellenemedi."
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div
      className="restaurant-dashboard-backdrop"
      onClick={onClose}
    >
      <section
        className="restaurant-dashboard"
        role="dialog"
        aria-modal="true"
        aria-label="Restoran yönetim paneli"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="restaurant-dashboard-header">
          <div>
            <span className="restaurant-dashboard-eyebrow">
              RESTORAN YÖNETİMİ
            </span>
            <h2>{restaurant?.name ?? "Yönetim Paneli"}</h2>
            {restaurant && (
              <p>{restaurant.address}</p>
            )}
          </div>

          <button
            className="restaurant-dashboard-close"
            type="button"
            onClick={onClose}
            aria-label="Paneli kapat"
          >
            ×
          </button>
        </header>

        {error && (
          <div className="restaurant-dashboard-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="restaurant-dashboard-message">
            Siparişler yükleniyor...
          </div>
        ) : (
          <div className="restaurant-dashboard-content">
            <aside className="restaurant-dashboard-sidebar">
              <div className="restaurant-dashboard-list-heading">
                <h3>Siparişler</h3>
                <span>{orders.length}</span>
              </div>

              {orders.length === 0 ? (
                <p className="restaurant-dashboard-empty">
                  Henüz sipariş bulunmuyor.
                </p>
              ) : (
                <div className="restaurant-dashboard-order-list">
                  {orders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      className={`restaurant-dashboard-order-card ${
                        selectedOrderId === order.id ? "active" : ""
                      }`}
                      onClick={() => setSelectedOrderId(order.id)}
                    >
                      <span className="restaurant-dashboard-order-top">
                        <strong>Sipariş #{order.id}</strong>
                        <span className={`restaurant-status status-${order.status}`}>
                          {statusLabels[order.status] ?? "Bilinmeyen durum"}
                        </span>
                      </span>
                      <span className="restaurant-dashboard-order-summary">
                        {order.items.length} ürün
                      </span>
                      <strong className="restaurant-dashboard-order-total">
                        {formatPrice(order.totalAmount)}
                      </strong>
                    </button>
                  ))}
                </div>
              )}
            </aside>

            <main className="restaurant-dashboard-main">
              {detailLoading ? (
                <div className="restaurant-dashboard-message">
                  Sipariş ayrıntısı yükleniyor...
                </div>
              ) : selectedOrder ? (
                <>
                  <div className="restaurant-dashboard-detail-heading">
                    <div>
                      <span className="restaurant-dashboard-eyebrow">
                        SİPARİŞ DETAYI
                      </span>
                      <h3>Sipariş #{selectedOrder.id}</h3>
                    </div>
                    <span className={`restaurant-status status-${selectedOrder.status}`}>
                      {statusLabels[selectedOrder.status] ?? "Bilinmeyen durum"}
                    </span>
                  </div>

                  <section className="restaurant-dashboard-section">
                    <h4>Ürünler</h4>
                    <div className="restaurant-dashboard-items">
                      {selectedOrder.items.map((item) => (
                        <article
                          className="restaurant-dashboard-item"
                          key={item.id}
                        >
                          <div>
                            <strong>
                              {item.quantity} × {item.productName}
                            </strong>
                            {item.options.map((option) => (
                              <p key={option.optionId}>
                                Seçenek: {option.name}
                                {option.priceModifier !== 0 &&
                                  ` (${formatPrice(option.priceModifier)})`}
                              </p>
                            ))}
                            {item.addons.map((addon) => (
                              <p key={addon.addonId}>
                                Ek ürün: {addon.name}
                                {addon.priceModifier !== 0 &&
                                  ` (${formatPrice(addon.priceModifier)})`}
                              </p>
                            ))}
                          </div>
                          <strong>{formatPrice(item.lineTotal)}</strong>
                        </article>
                      ))}
                    </div>
                  </section>

                  <section className="restaurant-dashboard-section">
                    <h4>Teslimat bilgileri</h4>
                    <p className="restaurant-dashboard-address">
                      {selectedOrder.deliveryAddress}
                    </p>
                    <p className="restaurant-dashboard-courier">
                      Kurye: {selectedOrder.isCourierAssigned ? "Atandı" : "Henüz atanmadı"}
                    </p>
                  </section>

                  <section className="restaurant-dashboard-section">
                    <h4>Ödeme özeti</h4>
                    <div className="restaurant-dashboard-price-row">
                      <span>Ara toplam</span>
                      <span>{formatPrice(selectedOrder.subtotal)}</span>
                    </div>
                    {selectedOrder.discountAmount > 0 && (
                      <div className="restaurant-dashboard-price-row discount">
                        <span>İndirim</span>
                        <span>-{formatPrice(selectedOrder.discountAmount)}</span>
                      </div>
                    )}
                    {selectedOrder.promotionCode && (
                      <p className="restaurant-dashboard-promotion">
                        Promosyon: {selectedOrder.promotionCode}
                        {selectedOrder.promotionName
                          ? ` · ${selectedOrder.promotionName}`
                          : ""}
                      </p>
                    )}
                    <div className="restaurant-dashboard-price-row total">
                      <strong>Toplam</strong>
                      <strong>{formatPrice(selectedOrder.totalAmount)}</strong>
                    </div>
                  </section>

                  <section className="restaurant-dashboard-section">
                    <h4>Durum geçmişi</h4>
                    <ol className="restaurant-dashboard-history">
                      {selectedOrder.statusHistory.map((entry, index) => (
                        <li key={`${entry.status}-${entry.changedAt}-${index}`}>
                          <span>{statusLabels[entry.status] ?? "Bilinmeyen durum"}</span>
                          <time>{formatDate(entry.changedAt)}</time>
                        </li>
                      ))}
                    </ol>
                  </section>

                  {getAvailableStatuses(selectedOrder.status).length > 0 && (
                    <section className="restaurant-dashboard-actions">
                      <h4>Sipariş işlemleri</h4>
                      <div className="restaurant-dashboard-action-buttons">
                        {getAvailableStatuses(selectedOrder.status).map((status) => (
                          <button
                            key={status}
                            type="button"
                            className={`restaurant-dashboard-action ${
                              status === 6 ? "cancel" : ""
                            }`}
                            disabled={updatingStatus}
                            onClick={() => void updateOrderStatus(status)}
                          >
                            {updatingStatus
                              ? "Güncelleniyor..."
                              : statusActions[status]}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <div className="restaurant-dashboard-message">
                  Görüntülenecek sipariş seçilmedi.
                </div>
              )}
            </main>
          </div>
        )}
      </section>
    </div>
  );
}

export default RestaurantDashboard;