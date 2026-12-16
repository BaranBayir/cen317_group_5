import { useEffect, useState } from "react";
import { apiRequest } from "./api";
import AdminPromotionForm from "./AdminPromotionForm";
import "./AdminDashboard.css";

type AdminDashboardData = {
  totalUsers: number;
  totalRestaurants: number;
  totalCouriers: number;
  totalOrders: number;
  activeOrders: number;
  deliveredRevenue: number;
};

type Props = {
  onClose: () => void;
};

function AdminDashboard({ onClose }: Props) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      try {
        const result = await apiRequest<AdminDashboardData>(
          "/api/admin/dashboard"
        );

        if (active) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Admin verileri yüklenemedi."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadDashboard();

    return () => {
      active = false;
    };
  }, []);

  const cards = data
    ? [
        { title: "Toplam Kullanıcı", value: data.totalUsers, icon: "👥" },
        { title: "Restoranlar", value: data.totalRestaurants, icon: "🍽️" },
        { title: "Kuryeler", value: data.totalCouriers, icon: "🛵" },
        { title: "Toplam Sipariş", value: data.totalOrders, icon: "📦" },
        { title: "Aktif Sipariş", value: data.activeOrders, icon: "⏳" },
        {
          title: "Teslim Edilen Sipariş Geliri",
          value: data.deliveredRevenue.toLocaleString("tr-TR", {
            style: "currency",
            currency: "TRY"
          }),
          icon: "₺"
        }
      ]
    : [];

  return (
    <div className="admin-overlay">
      <section className="admin-panel">
        <div className="admin-header">
          <div>
            <span className="admin-eyebrow">LEZZET KAPINDA</span>
            <h2>Yönetici Paneli</h2>
            <p>Platformun genel durumunu buradan takip edebilirsin.</p>
          </div>
          <button className="admin-close" onClick={onClose}>
            Kapat ✕
          </button>
        </div>

        {loading && <p className="admin-message">Veriler yükleniyor...</p>}

        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}

        {!loading && !error && data && (
          <div className="admin-grid">
            {cards.map((card) => (
              <article className="admin-card" key={card.title}>
                <span className="admin-card-icon">{card.icon}</span>
                <p>{card.title}</p>
                <strong>{card.value}</strong>
              </article>
            ))}
          </div>
        )}
        <AdminPromotionForm />
      </section>
    </div>
  );
}

export default AdminDashboard;
