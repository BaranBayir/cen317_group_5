import { useState, type FormEvent } from "react";
import { apiRequest } from "./api";

const discount = { percentage: 0, fixed: 1 } as const;
const money = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });

type CreatedPromotion = {
  code: string;
  discountType: number;
  discountValue: number;
  minOrderAmount: number;
};

export default function AdminPromotionForm() {
  const [code, setCode] = useState("");
  const [type, setType] = useState<keyof typeof discount>("percentage");
  const [value, setValue] = useState("");
  const [minimum, setMinimum] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<CreatedPromotion | null>(null);
  const [error, setError] = useState("");

  async function createPromotion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError("");
    setCreated(null);
    try {
      const promotion = await apiRequest<CreatedPromotion>("/api/admin/promotions", "POST", {
        code: code.trim(),
        discountType: discount[type],
        discountValue: Number(value),
        minOrderAmount: Number(minimum),
      });
      setCreated(promotion);
      setCode("");
      setValue("");
      setMinimum("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Promosyon kodu oluşturulamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="admin-promotion" aria-labelledby="admin-promotion-heading">
      <h3 id="admin-promotion-heading">Promosyon kodu oluştur</h3>
      <p>Kod, asgari sepet tutarını karşılayan tüm müşteriler için geçerlidir.</p>
      <form onSubmit={createPromotion}>
        <fieldset disabled={submitting}>
          <div className="admin-promotion-fields">
            <label>
              Promosyon kodu
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
                minLength={3}
                maxLength={32}
                pattern={"[A-Za-z0-9_\\-]{3,32}"}
                title="3–32 harf, rakam, tire veya alt çizgi"
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="characters"
              />
            </label>
            <label>
              İndirim türü
              <select value={type} onChange={(event) => {
                setType(event.target.value === "fixed" ? "fixed" : "percentage");
                setValue("");
              }}>
                <option value="percentage">Yüzde</option>
                <option value="fixed">Sabit tutar</option>
              </select>
            </label>
            <label>
              {type === "percentage" ? "İndirim oranı (%)" : "İndirim tutarı (₺)"}
              <input type="number" required min="0.01" step="0.01"
                max={type === "percentage" ? 100 : 99999999.99}
                value={value} onChange={(event) => setValue(event.target.value)} />
            </label>
            <label>
              Asgari sepet tutarı (₺)
              <input type="number" required min="0.01" max="99999999.99" step="0.01"
                value={minimum} onChange={(event) => setMinimum(event.target.value)} />
            </label>
          </div>
          <button type="submit">{submitting ? "Oluşturuluyor…" : "Kodu oluştur"}</button>
        </fieldset>
      </form>
      {error && <p className="admin-error" role="alert">{error}</p>}
      {created && (
        <p className="admin-promotion-success" role="status">
          <strong>{created.code}</strong> oluşturuldu. {created.discountType === discount.percentage
            ? "%" + created.discountValue.toLocaleString("tr-TR")
            : money.format(created.discountValue)} indirim, {money.format(created.minOrderAmount)} ve üzeri sepetlerde geçerli.
        </p>
      )}
    </section>
  );
}
