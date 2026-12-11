import { useMemo, useState } from "react";
import { apiRequest } from "./api";

type MenuOption = {
  id: number;
  name: string;
  priceModifier: number;
};

type MenuOptionGroup = {
  id: number;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
};

type MenuAddon = {
  id: number;
  name: string;
  priceModifier: number;
};

type MenuItemData = {
  id: number;
  name: string;
  price: number;
  photoUrl: string | null;
  productDescription: string | null;
  optionGroups: MenuOptionGroup[];
  addons: MenuAddon[];
};

type Props = {
  item: MenuItemData;
  onAdded: () => void | Promise<void>;
};

function formatPrice(value: number) {
  return value.toLocaleString("tr-TR", {
    style: "currency",
    currency: "TRY",
  });
}

export default function MenuItemCard({ item, onAdded }: Props) {
  const [selectedOptions, setSelectedOptions] = useState<
    Record<number, number[]>
  >({});
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);

  const selectedOptionIds = Object.values(selectedOptions).flat();

  const totalUnitPrice = useMemo(() => {
    const optionTotal = item.optionGroups
      .flatMap((group) => group.options)
      .filter((option) => selectedOptionIds.includes(option.id))
      .reduce((total, option) => total + option.priceModifier, 0);

    const addonTotal = item.addons
      .filter((addon) => selectedAddonIds.includes(addon.id))
      .reduce((total, addon) => total + addon.priceModifier, 0);

    return item.price + optionTotal + addonTotal;
  }, [item, selectedOptionIds, selectedAddonIds]);

  const toggleOption = (group: MenuOptionGroup, optionId: number) => {
    setSelectedOptions((current) => {
      const currentIds = current[group.id] ?? [];
      const alreadySelected = currentIds.includes(optionId);

      if (alreadySelected) {
        return {
          ...current,
          [group.id]: currentIds.filter((id) => id !== optionId),
        };
      }

      if (currentIds.length >= group.maxSelect) {
        return current;
      }

      return {
        ...current,
        [group.id]: [...currentIds, optionId],
      };
    });

    setMessage("");
  };

  const toggleAddon = (addonId: number) => {
    setSelectedAddonIds((current) =>
      current.includes(addonId)
        ? current.filter((id) => id !== addonId)
        : [...current, addonId]
    );

    setMessage("");
  };

  const handleAdd = async () => {
    const incompleteGroup = item.optionGroups.find(
      (group) => (selectedOptions[group.id] ?? []).length < group.minSelect
    );

    if (incompleteGroup) {
      setHasError(true);
      setMessage(`${incompleteGroup.name} için gerekli seçimleri yapmalısın.`);
      return;
    }

    setIsAdding(true);
    setMessage("");
    setHasError(false);

    try {
      await apiRequest<unknown>("/api/cart/items", "POST", {
        categoryItemId: item.id,
        quantity,
        optionIds: selectedOptionIds,
        addonIds: selectedAddonIds,
      });

      setMessage("Ürün sepetine eklendi.");
      await onAdded();
    } catch (error) {
      setHasError(true);

      const errorMessage =
        error instanceof Error ? error.message : "Ürün sepete eklenemedi.";

      setMessage(
        errorMessage.includes("401") || errorMessage.includes("403")
          ? "Sepete ürün eklemek için müşteri hesabına giriş yapmalısın."
          : errorMessage
      );
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <article className="menu-item">
      <div className="menu-item-header">
        <div className="menu-item-copy">
          {item.photoUrl && <img src={item.photoUrl} alt={item.name} />}

          <div>
            <h4>{item.name}</h4>
            {item.productDescription && <p>{item.productDescription}</p>}
          </div>
        </div>

        <strong className="menu-item-price">{formatPrice(item.price)}</strong>
      </div>

      {item.optionGroups.length > 0 && (
        <div className="menu-configurations">
          {item.optionGroups.map((group) => (
            <fieldset className="menu-choice-group" key={group.id}>
              <legend>
                {group.name}
                {group.isRequired ? " · Zorunlu" : " · İsteğe bağlı"}
                {group.maxSelect > 1 ? ` (En fazla ${group.maxSelect})` : ""}
              </legend>

              <div className="menu-choice-list">
                {group.options.map((option) => {
                  const checked = (
                    selectedOptions[group.id] ?? []
                  ).includes(option.id);

                  const limitReached =
                    !checked &&
                    (selectedOptions[group.id] ?? []).length >= group.maxSelect;

                  return (
                    <label
                      className={`menu-choice ${checked ? "selected" : ""}`}
                      key={option.id}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={limitReached}
                        onChange={() => toggleOption(group, option.id)}
                      />
                      <span>{option.name}</span>
                      {option.priceModifier > 0 && (
                        <small>+{formatPrice(option.priceModifier)}</small>
                      )}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      {item.addons.length > 0 && (
        <fieldset className="menu-choice-group menu-addon-group">
          <legend>Ekstralar</legend>

          <div className="menu-choice-list">
            {item.addons.map((addon) => {
              const checked = selectedAddonIds.includes(addon.id);

              return (
                <label
                  className={`menu-choice ${checked ? "selected" : ""}`}
                  key={addon.id}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAddon(addon.id)}
                  />
                  <span>{addon.name}</span>
                  {addon.priceModifier > 0 && (
                    <small>+{formatPrice(addon.priceModifier)}</small>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="menu-item-actions">
        <div className="menu-quantity">
          <button
            type="button"
            aria-label="Adedi azalt"
            disabled={quantity <= 1}
            onClick={() => setQuantity((current) => Math.max(1, current - 1))}
          >
            −
          </button>
          <span>{quantity}</span>
          <button
            type="button"
            aria-label="Adedi artır"
            disabled={quantity >= 20}
            onClick={() => setQuantity((current) => Math.min(20, current + 1))}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="menu-add-button"
          disabled={isAdding}
          onClick={() => void handleAdd()}
        >
          {isAdding ? "Ekleniyor..." : `Sepete ekle · ${formatPrice(totalUnitPrice * quantity)}`}
        </button>
      </div>

      {message && (
        <p
          className={`menu-add-message ${hasError ? "error" : "success"}`}
          role="status"
        >
          {message}
        </p>
      )}
    </article>
  );
}