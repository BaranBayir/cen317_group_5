import { useCallback, useEffect, useRef, useState } from "react";
import { HubConnectionBuilder } from "@microsoft/signalr";
import { apiRequest } from "./api";
import "./CourierDashboard.css";

type AvailableOrder = {
  id: number;
  restaurantId: number;
  restaurantName: string;
  pickupAddress: string;
};

type Order = {
  id: number;
  status: number;
  restaurantId: number;
  restaurantName: string;
  totalAmount: number;
  deliveryAddress: string;
  items: {
    id: number;
    productName: string;
    quantity: number;
    lineTotal: number;
  }[];
};

type CourierDashboardProps = {
  onClose: () => void;
};

const statusLabels: Record<number, string> = {
  3: "Teslim alınmayı bekliyor",
  4: "Yolda",
  5: "Teslim edildi",
};

function formatPrice(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
  }).format(value);
}

function CourierDashboard({ onClose }: CourierDashboardProps) {
  const [availableOrders, setAvailableOrders] = useState<AvailableOrder[]>([]);
  const [assignedOrders, setAssignedOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const latestLoad = useRef(0);
  const hasActiveDelivery = assignedOrders.some((order) => order.status === 3 || order.status === 4);

  const loadDashboard = useCallback(async () => {
    const request = ++latestLoad.current;
    const [available, assigned] = await Promise.all([
      apiRequest<AvailableOrder[]>("/api/courier/orders/available"),
      apiRequest<Order[]>("/api/courier/orders/assigned"),
    ]);

    if (request !== latestLoad.current) return;

    setAvailableOrders(available);
    setAssignedOrders(assigned);

    setSelectedOrderId((current) => {
      if (current !== null && assigned.some((order) => order.id === current)) {
        return current;
      }
      return assigned[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    let active = true;

    void loadDashboard()
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Kurye paneli yüklenemedi."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadDashboard]);

  useEffect(() => {
    if (loading) return;
    let active = true;

    const connection = new HubConnectionBuilder()
      .withUrl("/hubs/orders", { withCredentials: true })
      .withAutomaticReconnect()
      .build();

    const syncCourier = async () => {
      try {
        if (!hasActiveDelivery) await connection.invoke("JoinCourierAsync");
      } finally {
        if (active) await loadDashboard();
      }
    };

    const handleOrdersChanged = () => {
      void loadDashboard().catch(console.error);
    };

    connection.on("OrderAvailable", handleOrdersChanged);
    connection.on("OrderClaimed", handleOrdersChanged);

    connection.onreconnected(() => {
      void syncCourier().catch(console.error);
    });

    void connection.start()
      .then(async () => {
        if (!active) return;
        await syncCourier();
      })
      .catch((connectionError) => {
        if (active) {
          console.error("Kurye canlı bağlantısı kurulamadı.", connectionError);
        }
      });

    return () => {
      active = false;
      connection.off("OrderAvailable", handleOrdersChanged);
      connection.off("OrderClaimed", handleOrdersChanged);
      void connection.stop();
    };
  }, [hasActiveDelivery, loading, loadDashboard]);

  const claimOrder = async (orderId: number) => {
    setWorking(true);
    setError("");

    try {
      await apiRequest<unknown>(`/api/orders/${orderId}/claim`, "POST");
      await loadDashboard();
      setSelectedOrderId(orderId);
    } catch (claimError) {
      setError(
        claimError instanceof Error
          ? claimError.message
          : "Sipariş üstlenilemedi."
      );
    } finally {
      setWorking(false);
    }
  };

  const updateStatus = async (nextStatus: number) => {
    if (selectedOrderId === null) return;

    setWorking(true);
    setError("");

    try {
      await apiRequest<Order>(
        `/api/courier/orders/${selectedOrderId}/status`,
        "PATCH",
        { status: nextStatus }
      );

      await loadDashboard();
    } catch (statusError) {
      setError(
        statusError instanceof Error
          ? statusError.message
          : "Sipariş durumu güncellenemedi."
      );
    } finally {
      setWorking(false);
    }
  };

  const selectedOrder =
    assignedOrders.find((order) => order.id === selectedOrderId) ?? null;

  return (
    <div className="courier-dashboard-backdrop" onClick={onClose}>
      <section
        className="courier-dashboard"
        role="dialog"
        aria-modal="true"
        aria-label="Kurye yönetim paneli"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="courier-dashboard-header">
          <div>
            <span className="courier-dashboard-eyebrow">KURYE YÖNETİMİ</span>
            <h2>Kurye Paneli</h2>
            <p>Siparişlerini takip et ve teslimatlarını yönet.</p>
          </div>
          <button
            className="courier-dashboard-close"
            type="button"
            onClick={onClose}
            aria-label="Paneli kapat"
          >
            ×
          </button>
        </header>

        {error && (
          <div className="courier-dashboard-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="courier-dashboard-message">Siparişler yükleniyor...</div>
        ) : (
          <div className="courier-dashboard-content">
            <aside className="courier-dashboard-sidebar">
              <section>
                <div className="courier-dashboard-list-heading">
                  <h3>Yeni siparişler</h3>
                  <span>{availableOrders.length}</span>
                </div>

                {availableOrders.length === 0 ? (
                  <p className="courier-dashboard-empty">
                    Şu anda uygun sipariş bulunmuyor.
                  </p>
                ) : (
                  <div className="courier-dashboard-order-list">
                    {availableOrders.map((order) => (
                      <article className="courier-dashboard-card" key={order.id}>
                        <strong>Sipariş #{order.id}</strong>
                        <p>{order.restaurantName}</p>
                        <small>{order.pickupAddress}</small>
                        <button
                          type="button"
                          disabled={working}
                          onClick={() => void claimOrder(order.id)}
                        >
                          {working ? "İşleniyor..." : "Siparişi üstlen"}
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="courier-dashboard-assigned">
                <div className="courier-dashboard-list-heading">
                  <h3>Üstlendiğim siparişler</h3>
                  <span>{assignedOrders.length}</span>
                </div>

                {assignedOrders.length === 0 ? (
                  <p className="courier-dashboard-empty">
                    Henüz üstlendiğin sipariş yok.
                  </p>
                ) : (
                  <div className="courier-dashboard-order-list">
                    {assignedOrders.map((order) => (
                      <button
                        type="button"
                        key={order.id}
                        className={`courier-dashboard-order-card ${
                          selectedOrderId === order.id ? "active" : ""
                        }`}
                        onClick={() => setSelectedOrderId(order.id)}
                      >
                        <strong>Sipariş #{order.id}</strong>
                        <span className={`courier-status status-${order.status}`}>
                          {statusLabels[order.status] ?? "Bilinmeyen durum"}
                        </span>
                        <small>{order.restaurantName}</small>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </aside>

            <main className="courier-dashboard-main">
              {selectedOrder ? (
                <>
                  <div className="courier-dashboard-detail-heading">
                    <div>
                      <span className="courier-dashboard-eyebrow">
                        TESLİMAT DETAYI
                      </span>
                      <h3>Sipariş #{selectedOrder.id}</h3>
                    </div>
                    <span className={`courier-status status-${selectedOrder.status}`}>
                      {statusLabels[selectedOrder.status] ?? "Bilinmeyen durum"}
                    </span>
                  </div>

                  <section className="courier-dashboard-section">
                    <h4>Restoran</h4>
                    <p>{selectedOrder.restaurantName}</p>
                  </section>

                  <section className="courier-dashboard-section">
                    <h4>Teslimat adresi</h4>
                    <p className="courier-dashboard-address">
                      {selectedOrder.deliveryAddress}
                    </p>
                  </section>

                  <section className="courier-dashboard-section">
                    <h4>Sipariş ürünleri</h4>
                    {selectedOrder.items.map((item) => (
                      <div className="courier-dashboard-item" key={item.id}>
                        <span>
                          {item.quantity} × {item.productName}
                        </span>
                        <strong>{formatPrice(item.lineTotal)}</strong>
                      </div>
                    ))}
                  </section>

                  <section className="courier-dashboard-section">
                    <div className="courier-dashboard-price-row">
                      <strong>Sipariş toplamı</strong>
                      <strong>{formatPrice(selectedOrder.totalAmount)}</strong>
                    </div>
                  </section>

                  {selectedOrder.status === 3 && (
                    <section className="courier-dashboard-actions">
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => void updateStatus(4)}
                      >
                        {working ? "Güncelleniyor..." : "Teslimatı başlat"}
                      </button>
                    </section>
                  )}

                  {selectedOrder.status === 4 && (
                    <section className="courier-dashboard-actions">
                      <button
                        type="button"
                        disabled={working}
                        onClick={() => void updateStatus(5)}
                      >
                        {working ? "Güncelleniyor..." : "Teslim edildi"}
                      </button>
                    </section>
                  )}
                </>
              ) : (
                <div className="courier-dashboard-message">
                  Görüntülenecek üstlenilmiş sipariş seçilmedi.
                </div>
              )}
            </main>
          </div>
        )}
      </section>
    </div>
  );
}

export default CourierDashboard;
