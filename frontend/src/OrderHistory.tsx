import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "./api";
import { HubConnectionBuilder } from "@microsoft/signalr";

type OrderStatusValue = number | string;

type OrderOption = {
  optionId: number;
  name: string;
  priceModifier: number;
};

type OrderAddon = {
  addonId: number;
  name: string;
  priceModifier: number;
};

type OrderItem = {
  id: number;
  categoryItemId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
  options: OrderOption[];
  addons: OrderAddon[];
};

type OrderStatusHistory = {
  status: OrderStatusValue;
  changedAt: string;
};

type Order = {
  id: number;
  status: OrderStatusValue;
  isCourierAssigned: boolean;
  restaurantId: number;
  restaurantName: string;
  promotionId: number | null;
  promotionCode: string | null;
  promotionName: string | null;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  deliveryAddress: string;
  items: OrderItem[];
  statusHistory: OrderStatusHistory[];
};

type Props = {
  onClose: () => void;
};

const statusLabels: Record<string, string> = {
  "0": "Beklemede",
  "1": "Onaylandı",
  "2": "Hazırlanıyor",
  "3": "Teslim alınmaya hazır",
  "4": "Yolda",
  "5": "Teslim edildi",
  "6": "İptal edildi",
  pending: "Beklemede",
  confirmed: "Onaylandı",
  preparing: "Hazırlanıyor",
  readypickup: "Teslim alınmaya hazır",
  readyforpickup: "Teslim alınmaya hazır",
  outfordelivery: "Yolda",
  delivered: "Teslim edildi",
  cancelled: "İptal edildi",
};

const statusSteps = [
  { value: 0, label: "Sipariş alındı" },
  { value: 1, label: "Restoran onayladı" },
  { value: 2, label: "Hazırlanıyor" },
  { value: 3, label: "Teslim alınmaya hazır" },
  { value: 4, label: "Kurye yola çıktı" },
  { value: 5, label: "Teslim edildi" },
];

function statusKey(status: OrderStatusValue) {
  return String(status).toLowerCase().replace(/[\s_-]/g, "");
}

function statusLabel(status: OrderStatusValue) {
  return statusLabels[statusKey(status)] ?? `Durum: ${status}`;
}

function formatPrice(value: number) {
  return value.toLocaleString("tr-TR", {
    style: "currency",
    currency: "TRY",
  });
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("tr-TR");
}

function getNumericStatus(status: OrderStatusValue) {
  if (typeof status === "number") return status;

  const names: Record<string, number> = {
    pending: 0,
    confirmed: 1,
    preparing: 2,
    readypickup: 3,
    readyforpickup: 3,
    outfordelivery: 4,
    delivered: 5,
    cancelled: 6,
  };

  return names[statusKey(status)] ?? -1;
}

export default function OrderHistory({ onClose }: Props) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [details, setDetails] = useState<Record<number, Order>>({});
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest<Order[]>("/api/orders");
      const sorted = [...(data ?? [])].sort((a, b) => {
        const aDate = a.statusHistory?.length
          ? new Date(a.statusHistory[a.statusHistory.length - 1].changedAt).getTime()
          : 0;
        const bDate = b.statusHistory?.length
          ? new Date(b.statusHistory[b.statusHistory.length - 1].changedAt).getTime()
          : 0;
        return bDate - aDate;
      });

      setOrders(sorted);
      setDetails(Object.fromEntries(sorted.map((order) => [order.id, order])));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Siparişler yüklenemedi."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    let isActive = true;

    const connection = new HubConnectionBuilder()
      .withUrl("/hubs/orders", { withCredentials: true })
      .withAutomaticReconnect()
      .build();

    const handleStatusChanged = (update: {
      orderId: number;
      status: OrderStatusValue;
    }) => {
      setOrders((current) =>
        current.map((order) =>
          order.id === update.orderId
            ? { ...order, status: update.status }
            : order
        )
      );

      void apiRequest<Order>(`/api/orders/${update.orderId}`)
        .then((detail) => {
          if (!isActive) return;

          setDetails((current) => ({
            ...current,
            [detail.id]: detail,
          }));

          setOrders((current) =>
            current.map((order) =>
              order.id === detail.id
                ? {
                    ...order,
                    status: detail.status,
                    isCourierAssigned: detail.isCourierAssigned,
                    subtotal: detail.subtotal,
                    discountAmount: detail.discountAmount,
                    totalAmount: detail.totalAmount,
                    deliveryAddress: detail.deliveryAddress,
                    items: detail.items,
                    statusHistory: detail.statusHistory,
                  }
                : order
            )
          );
        })
        .catch((err) => {
          console.error("Sipariş durumu ayrıntıları yenilenemedi.", err);
        });
    };

    connection.on("OrderStatusChanged", handleStatusChanged);

    const joinMyOrders = async () => {
      const myOrders = await apiRequest<Order[]>("/api/orders");
      if (!isActive) return;

      await Promise.all(
        myOrders.map(async (order) => {
          try {
            await connection.invoke("JoinOrderAsync", order.id);
          } catch (err) {
            console.error(
              `Sipariş #${order.id} için canlı takip grubuna katılınamadı.`,
              err
            );
          }
        })
      );
      if (isActive) await loadOrders();
    };

    connection.onreconnected(() => {
      void joinMyOrders().catch((err) => {
        console.error("Sipariş takip gruplarına yeniden katılınamadı.", err);
      });
    });

    void Promise.resolve()
      .then(async () => {
        if (!isActive) return;

        await connection.start();

        if (!isActive) return;

        await joinMyOrders();
        console.info("Siparişler için canlı takip etkin.");
      })
      .catch((err) => {
        if (isActive) {
          console.error("Canlı sipariş bağlantısı kurulamadı.", err);
        }
      });

    return () => {
      isActive = false;
      connection.off("OrderStatusChanged", handleStatusChanged);
      void connection.stop();
    };
  }, [loadOrders]);

  const toggleDetails = async (orderId: number) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }

    setExpandedOrderId(orderId);

    if (details[orderId]) return;

    setLoadingDetailId(orderId);
    setError("");

    try {
      const detail = await apiRequest<Order>(`/api/orders/${orderId}`);
      setDetails((current) => ({ ...current, [orderId]: detail }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sipariş detayı yüklenemedi."
      );
    } finally {
      setLoadingDetailId(null);
    }
  };

  return (
    <div className="orders-overlay" onClick={onClose}>
      <section
        className="orders-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="orders-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="orders-header">
          <div>
            <span className="section-eyebrow">LEZZET KAPINDA</span>
            <h2 id="orders-title">Siparişlerim</h2>
          </div>
          <button
            className="cart-close-button"
            type="button"
            onClick={onClose}
            aria-label="Siparişleri kapat"
          >
            ×
          </button>
        </header>

        {error && <div className="cart-error">{error}</div>}

        {loading ? (
          <p className="cart-status">Siparişlerin yükleniyor...</p>
        ) : orders.length === 0 ? (
          <div className="cart-empty">
            <div className="cart-empty-icon">📦</div>
            <h3>Henüz siparişin yok</h3>
            <p>Verdiğin siparişler burada görüntülenecek.</p>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((order) => {
              const detail = details[order.id] ?? order;
              const isExpanded = expandedOrderId === order.id;
              const numericStatus = getNumericStatus(detail.status);
              const history = [...(detail.statusHistory ?? [])].sort(
                (a, b) =>
                  new Date(a.changedAt).getTime() -
                  new Date(b.changedAt).getTime()
              );

              return (
                <article className="order-card" key={order.id}>
                  <button
                    className="order-card-toggle"
                    type="button"
                    onClick={() => void toggleDetails(order.id)}
                    aria-expanded={isExpanded}
                  >
                    <div className="order-card-top">
                      <div>
                        <span className="order-number">
                          Sipariş #{order.id}
                        </span>
                        <h3>{order.restaurantName}</h3>
                      </div>
                      <span
                        className={`order-status order-status-${numericStatus}`}
                      >
                        {statusLabel(order.status)}
                      </span>
                    </div>

                    <div className="order-card-bottom">
                      <span>{order.items?.length ?? 0} ürün</span>
                      <strong>{formatPrice(order.totalAmount)}</strong>
                      <span className="order-detail-hint">
                        {isExpanded ? "Detayları gizle −" : "Detayları gör +"}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="order-details">
                      {loadingDetailId === order.id ? (
                        <p className="cart-status">Detaylar yükleniyor...</p>
                      ) : (
                        <>
                          <div className="order-detail-section">
                            <h4>Sipariş durumu</h4>

                            {numericStatus === 6 ? (
                              <div className="order-cancelled">
                                Bu sipariş iptal edildi.
                              </div>
                            ) : (
                              <div className="order-progress">
                                {statusSteps.map((step) => {
                                  const reached = numericStatus >= step.value;
                                  const event = history.find(
                                    (entry) =>
                                      getNumericStatus(entry.status) === step.value
                                  );

                                  return (
                                    <div
                                      className={`order-progress-step ${
                                        reached ? "is-reached" : ""
                                      }`}
                                      key={step.value}
                                    >
                                      <span className="order-progress-dot">
                                        {reached ? "✓" : ""}
                                      </span>
                                      <div>
                                        <strong>{step.label}</strong>
                                        {event && (
                                          <small>{formatDate(event.changedAt)}</small>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="order-detail-section">
                            <h4>Ürünler</h4>
                            {detail.items.map((item) => (
                              <div className="order-item" key={item.id}>
                                <div className="order-item-heading">
                                  <strong>
                                    {item.quantity} × {item.productName}
                                  </strong>
                                  <strong>{formatPrice(item.lineTotal)}</strong>
                                </div>

                                {item.options.map((option) => (
                                  <p key={option.optionId}>
                                    {option.name}
                                  </p>
                                ))}

                                {item.addons.map((addon) => (
                                  <p key={addon.addonId}>
                                    + {addon.name}
                                  </p>
                                ))}
                              </div>
                            ))}
                          </div>

                          <div className="order-detail-section">
                            <h4>Teslimat adresi</h4>
                            <p>{detail.deliveryAddress}</p>
                          </div>

                          <div className="order-price-summary">
                            <div>
                              <span>Ara toplam</span>
                              <span>{formatPrice(detail.subtotal)}</span>
                            </div>
                            {detail.discountAmount > 0 && (
                              <div>
                                <span>İndirim</span>
                                <span>
                                  −{formatPrice(detail.discountAmount)}
                                </span>
                              </div>
                            )}
                            <div className="order-grand-total">
                              <strong>Toplam</strong>
                              <strong>{formatPrice(detail.totalAmount)}</strong>
                            </div>
                          </div>

                          {detail.promotionCode && (
                            <p className="order-promotion">
                              Promosyon: {detail.promotionCode}
                            </p>
                          )}

                          {detail.isCourierAssigned && (
                            <p className="order-courier-info">
                              Kurye siparişe atandı.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <button
          className="orders-refresh-button"
          type="button"
          onClick={() => void loadOrders()}
          disabled={loading}
        >
          Siparişleri yenile
        </button>
      </section>
    </div>
  );
}