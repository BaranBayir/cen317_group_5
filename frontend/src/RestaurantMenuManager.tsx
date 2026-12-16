import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiRequest } from "./api";
import "./RestaurantMenuManager.css";

type Choice = { id: number; name: string; priceModifier: number };
type Group = {
  id: number;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: Choice[];
};
type Item = {
  id: number;
  name: string;
  price: number;
  productDescription: string | null;
  photoUrl: string | null;
  optionGroups: Group[];
  addons: Choice[];
};
type Category = { id: number; name: string; items: Item[] };
type Menu = { categories: Category[] };
type ChoiceDraft = { id?: number; key: string; name: string; priceModifier: string };
type GroupDraft = Omit<Group, "id" | "minSelect" | "maxSelect" | "options"> & {
  id?: number;
  key: string;
  minSelect: string;
  maxSelect: string;
  options: ChoiceDraft[];
};
type ItemDraft = {
  id?: number;
  categoryId: number;
  name: string;
  price: string;
  productDescription: string;
  photoUrl: string;
  optionGroups: GroupDraft[];
  addons: ChoiceDraft[];
};
type Editor = { kind: "category"; id?: number; name: string } |
  { kind: "item"; item: ItemDraft };
type DeleteTarget = { kind: "categories" | "items"; id: number; name: string };

const menuPath = "/api/restaurant/menu";
const priceFormatter = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
const getMessage = (error: unknown) => error instanceof Error ? error.message : "İşlem tamamlanamadı.";

function choiceDraft(choice?: Choice): ChoiceDraft {
  return {
    id: choice?.id,
    key: choice ? String(choice.id) : crypto.randomUUID(),
    name: choice?.name ?? "",
    priceModifier: String(choice?.priceModifier ?? 0),
  };
}

function itemDraft(categoryId: number, item?: Item): ItemDraft {
  return {
    id: item?.id,
    categoryId,
    name: item?.name ?? "",
    price: item ? String(item.price) : "",
    productDescription: item?.productDescription ?? "",
    photoUrl: item?.photoUrl ?? "",
    optionGroups: item?.optionGroups.map((group) => ({
      ...group,
      key: String(group.id),
      minSelect: String(group.minSelect),
      maxSelect: String(group.maxSelect),
      options: group.options.map(choiceDraft),
    })) ?? [],
    addons: item?.addons.map(choiceDraft) ?? [],
  };
}

function choicePayload({ id, name, priceModifier }: ChoiceDraft) {
  return { id, name: name.trim(), priceModifier: Number(priceModifier) };
}

function itemPayload(item: ItemDraft) {
  return {
    categoryId: item.categoryId,
    name: item.name.trim(),
    price: Number(item.price),
    productDescription: item.productDescription.trim() || null,
    photoUrl: item.photoUrl.trim() || null,
    optionGroups: item.optionGroups.map((group) => ({
      id: group.id,
      name: group.name.trim(),
      isRequired: group.isRequired,
      minSelect: group.isRequired ? Number(group.minSelect) : 0,
      maxSelect: Number(group.maxSelect),
      options: group.options.map(choicePayload),
    })),
    addons: item.addons.map(choicePayload),
  };
}

function ChoiceFields({ choices, label, onChange, max }: {
  choices: ChoiceDraft[];
  label: string;
  onChange: (choices: ChoiceDraft[]) => void;
  max: number;
}) {
  const setChoice = (key: string, field: "name" | "priceModifier", value: string) =>
    onChange(choices.map((choice) => choice.key === key ? { ...choice, [field]: value } : choice));

  return (
    <div className="menu-manager-choices">
      {choices.map((choice, index) => (
        <div className="menu-manager-choice" key={choice.key}>
          <label>
            {label} {index + 1} adı
            <input required maxLength={255} value={choice.name}
              onChange={(event) => setChoice(choice.key, "name", event.target.value)} />
          </label>
          <label>
            Fiyat farkı (₺)
            <input required type="number" min="0" max="99999.99" step="0.01"
              value={choice.priceModifier}
              onChange={(event) => setChoice(choice.key, "priceModifier", event.target.value)} />
          </label>
          <button type="button" className="menu-manager-danger" aria-label={label + " " + (index + 1) + " kaldır"}
            onClick={() => onChange(choices.filter((entry) => entry.key !== choice.key))}>
            Kaldır
          </button>
        </div>
      ))}
      <button type="button" className="menu-manager-secondary"
        disabled={choices.length >= max}
        onClick={() => onChange([...choices, choiceDraft()])}>
        {label} ekle
      </button>
    </div>
  );
}

function ItemFields({ draft, categories, onChange }: {
  draft: ItemDraft;
  categories: Category[];
  onChange: (draft: ItemDraft) => void;
}) {
  const setGroup = (key: string, change: Partial<GroupDraft>) =>
    onChange({ ...draft, optionGroups: draft.optionGroups.map((group) =>
      group.key === key ? { ...group, ...change } : group) });

  return (
    <>
      <div className="menu-manager-fields">
        <label>
          Ürün adı
          <input required maxLength={255} value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })} />
        </label>
        <label>
          Kategori
          <select value={draft.categoryId}
            onChange={(event) => onChange({ ...draft, categoryId: Number(event.target.value) })}>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label>
          Fiyat (₺)
          <input required type="number" min="0.01" max="99999.99" step="0.01" value={draft.price}
            onChange={(event) => onChange({ ...draft, price: event.target.value })} />
        </label>
        <label>
          Görsel adresi (isteğe bağlı)
          <input maxLength={500} value={draft.photoUrl}
            onChange={(event) => onChange({ ...draft, photoUrl: event.target.value })} />
        </label>
        <label className="menu-manager-wide">
          Açıklama (isteğe bağlı)
          <textarea maxLength={1000} rows={2} value={draft.productDescription}
            onChange={(event) => onChange({ ...draft, productDescription: event.target.value })} />
        </label>
      </div>

      <section className="menu-manager-subsection" aria-label="Seçenek grupları">
        <h4>Seçenek grupları</h4>
        {draft.optionGroups.map((group, index) => (
          <fieldset className="menu-manager-group" key={group.key}>
            <legend>{group.name.trim() || "Grup " + (index + 1)}</legend>
            <div className="menu-manager-fields">
              <label>
                Grup adı
                <input required maxLength={255} value={group.name}
                  onChange={(event) => setGroup(group.key, { name: event.target.value })} />
              </label>
              <label className="menu-manager-checkbox">
                <input type="checkbox" checked={group.isRequired}
                  onChange={(event) => setGroup(group.key, {
                    isRequired: event.target.checked,
                    minSelect: event.target.checked ? "1" : "0",
                  })} />
                Seçim zorunlu
              </label>
              <label>
                En az seçim
                <input required type="number" min="1" max={Math.max(1, group.options.length)}
                  disabled={!group.isRequired} value={group.minSelect}
                  onChange={(event) => setGroup(group.key, { minSelect: event.target.value })} />
              </label>
              <label>
                En fazla seçim
                <input required type="number" min={group.isRequired ? Math.max(1, Number(group.minSelect)) : 1}
                  max={Math.max(1, group.options.length)} value={group.maxSelect}
                  onChange={(event) => setGroup(group.key, { maxSelect: event.target.value })} />
              </label>
            </div>
            <ChoiceFields choices={group.options} label="Seçenek" max={30}
              onChange={(options) => setGroup(group.key, { options })} />
            <button type="button" className="menu-manager-danger"
              onClick={() => onChange({ ...draft, optionGroups: draft.optionGroups.filter((entry) => entry.key !== group.key) })}>
              Grubu kaldır
            </button>
          </fieldset>
        ))}
        <button type="button" className="menu-manager-secondary"
          disabled={draft.optionGroups.length >= 20}
          onClick={() => onChange({ ...draft, optionGroups: [...draft.optionGroups, {
            key: crypto.randomUUID(), name: "", isRequired: false, minSelect: "0", maxSelect: "1",
            options: [choiceDraft()],
          }] })}>
          Seçenek grubu ekle
        </button>
      </section>

      <section className="menu-manager-subsection" aria-label="Ekstralar">
        <h4>Ekstralar</h4>
        <ChoiceFields choices={draft.addons} label="Ekstra" max={30} onChange={(addons) => onChange({ ...draft, addons })} />
      </section>
    </>
  );
}

export default function RestaurantMenuManager({ onMenuChanged }: { onMenuChanged: () => void }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<number>();
  const [editor, setEditor] = useState<Editor>();
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editPanel = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<Menu>(menuPath)
      .then((data) => { if (active) setMenu(data); })
      .catch((failure: unknown) => { if (active) setError(getMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadAttempt]);

  const editing = editor !== undefined || deleteTarget !== undefined;
  useEffect(() => {
    if (editing) editPanel.current?.scrollIntoView({ block: "nearest" });
  }, [editing]);

  const categories = menu?.categories ?? [];
  const selected = categories.find((category) => category.id === selectedId) ?? categories[0];

  function startEdit(next: Editor) {
    setError("");
    setNotice("");
    setDeleteTarget(undefined);
    setEditor(next);
  }

  function confirmDelete(target: DeleteTarget) {
    setEditor(undefined);
    setError("");
    setNotice("");
    setDeleteTarget(target);
  }

  async function mutate(path: string, method: "POST" | "PUT" | "DELETE", body?: unknown,
    itemCategoryId?: number) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ id: number } | undefined>(menuPath + path, method, body);
      if (method === "POST" && path === "/categories") setSelectedId(result?.id);
      if (itemCategoryId !== undefined) setSelectedId(itemCategoryId);
      setEditor(undefined);
      setDeleteTarget(undefined);
      setNotice(method === "DELETE" ? "Menüden kaldırıldı." : "Menü güncellendi.");
      onMenuChanged();
      try {
        setMenu(await apiRequest<Menu>(menuPath));
      } catch (failure) {
        setMenu(null);
        setError("Menü kaydedildi ancak yeniden yüklenemedi. " + getMessage(failure));
      }
    } catch (failure) {
      setError(getMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving) return;
    const name = editor.kind === "category" ? editor.name : editor.item.name;
    if (!name.trim()) {
      setError("Ad alanı boş bırakılamaz.");
      return;
    }
    if (editor.kind === "category") {
      void mutate(editor.id ? "/categories/" + editor.id : "/categories",
        editor.id ? "PUT" : "POST", { name: name.trim() });
      return;
    }
    const item = editor.item;
    if (item.optionGroups.some((group) => group.options.length === 0)) {
      setError("Her seçenek grubuna en az bir seçenek ekleyin.");
      return;
    }
    void mutate(item.id ? "/items/" + item.id : "/items", item.id ? "PUT" : "POST",
      itemPayload(item), item.categoryId);
  }

  return (
    <div className="menu-manager">
      {notice && <p className="menu-manager-notice" role="status">{notice}</p>}
      {error && !editing && <p className="restaurant-dashboard-error" role="alert">{error}</p>}
      {loading ? <p role="status">Menü yükleniyor…</p> : !menu ? (
        <button type="button" className="menu-manager-secondary" onClick={() => {
          setLoading(true);
          setError("");
          setLoadAttempt((previous) => previous + 1);
        }}>Tekrar yükle</button>
      ) : (
        <div className="menu-manager-layout">
          <aside className="menu-manager-categories" aria-label="Menü kategorileri">
            <h3>Kategoriler</h3>
            {categories.map((category) => (
              <button type="button" key={category.id} className="menu-manager-category"
                aria-pressed={selected?.id === category.id} disabled={saving}
                onClick={() => {
                  setSelectedId(category.id);
                  setEditor(undefined);
                  setDeleteTarget(undefined);
                  setError("");
                }}>
                <span>{category.name}</span><small>{category.items.length}</small>
              </button>
            ))}
            <button type="button" className="menu-manager-secondary" disabled={saving}
              onClick={() => startEdit({ kind: "category", name: "" })}>
              Kategori ekle
            </button>
          </aside>

          <div className="menu-manager-items">
            {selected && (
              <header className="menu-manager-heading">
                <h3>{selected.name}</h3>
                <div className="menu-manager-actions">
                  <button type="button" className="menu-manager-primary" disabled={saving}
                    onClick={() => startEdit({ kind: "item", item: itemDraft(selected.id) })}>Ürün ekle</button>
                  <button type="button" className="menu-manager-secondary" disabled={saving}
                    onClick={() => startEdit({ kind: "category", id: selected.id, name: selected.name })}>Kategoriyi düzenle</button>
                  <button type="button" className="menu-manager-danger" disabled={saving}
                    onClick={() => confirmDelete({ kind: "categories", id: selected.id, name: selected.name })}>Kategoriyi sil</button>
                </div>
              </header>
            )}
            {editing && (
              <section className="menu-manager-editor" ref={editPanel}>
                {deleteTarget ? (
                  <>
                    <h4>{deleteTarget.name} silinsin mi?</h4>
                    <p>{deleteTarget.kind === "categories"
                      ? "Kategori ve içindeki ürünler müşterilerin menüsünden kaldırılacak."
                      : "Ürün müşterilerin menüsünden kaldırılacak."}</p>
                    <div className="menu-manager-actions">
                      <button type="button" className="menu-manager-danger" disabled={saving}
                        onClick={() => void mutate("/" + deleteTarget.kind + "/" + deleteTarget.id, "DELETE")}>Sil</button>
                      <button type="button" className="menu-manager-secondary" disabled={saving}
                        onClick={() => setDeleteTarget(undefined)}>Vazgeç</button>
                    </div>
                  </>
                ) : editor && (
                  <form onSubmit={submit}>
                    <h4>{editor.kind === "category"
                      ? editor.id ? "Kategoriyi düzenle" : "Yeni kategori"
                      : editor.item.id ? "Ürünü düzenle" : "Yeni ürün"}</h4>
                    <fieldset className="menu-manager-form" disabled={saving}>
                      {editor.kind === "category" ? (
                        <label>
                          Kategori adı
                          <input required maxLength={255} value={editor.name}
                            onChange={(event) => setEditor({ ...editor, name: event.target.value })} />
                        </label>
                      ) : (
                        <ItemFields draft={editor.item} categories={categories}
                          onChange={(item) => setEditor({ kind: "item", item })} />
                      )}
                      <div className="menu-manager-actions">
                        <button type="submit" className="menu-manager-primary">{saving ? "Kaydediliyor…" : "Kaydet"}</button>
                        <button type="button" className="menu-manager-secondary" onClick={() => setEditor(undefined)}>Vazgeç</button>
                      </div>
                    </fieldset>
                  </form>
                )}
                {error && <p className="restaurant-dashboard-error" role="alert">{error}</p>}
              </section>
            )}
            {selected ? (
              <div className="menu-manager-product-list">
                {selected.items.length === 0 && <p>Bu kategoride henüz ürün yok.</p>}
                {selected.items.map((item) => (
                  <article className="menu-manager-product" key={item.id}>
                    <div>
                      <h4>{item.name}</h4>
                      {item.productDescription && <p>{item.productDescription}</p>}
                      {(item.optionGroups.length > 0 || item.addons.length > 0) &&
                        <small>{item.optionGroups.length} seçenek grubu · {item.addons.length} ekstra</small>}
                    </div>
                    <strong>{priceFormatter.format(item.price)}</strong>
                    <div className="menu-manager-actions">
                      <button type="button" className="menu-manager-secondary" disabled={saving}
                        aria-label={item.name + " düzenle"}
                        onClick={() => startEdit({ kind: "item", item: itemDraft(selected.id, item) })}>Düzenle</button>
                      <button type="button" className="menu-manager-danger" disabled={saving}
                        aria-label={item.name + " sil"}
                        onClick={() => confirmDelete({ kind: "items", id: item.id, name: item.name })}>Sil</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : !editing && <p>Ürün eklemek için önce bir kategori oluşturun.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
