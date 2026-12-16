using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace Application.DTOs.Promotions;

public sealed class CreatePromotionRequest : IValidatableObject
{
    [Required(ErrorMessage = "Promosyon kodu zorunludur.")]
    [RegularExpression(@"[A-Za-z0-9_-]{3,32}",
        ErrorMessage = "Kod 3–32 karakter olmalı ve yalnızca harf, rakam, tire veya alt çizgi içermeli.")]
    public string Code { get; init; } = "";

    [Required(ErrorMessage = "İndirim türünü seçin.")]
    [EnumDataType(typeof(DiscountType), ErrorMessage = "Yüzde veya sabit tutar seçin.")]
    public DiscountType? DiscountType { get; init; }

    [Range(typeof(decimal), "0.01", "99999999.99",
        ErrorMessage = "İndirim değeri 0,01 ile 99.999.999,99 arasında olmalı.")]
    public decimal DiscountValue { get; init; }

    [Range(typeof(decimal), "0.01", "99999999.99",
        ErrorMessage = "Asgari sepet tutarı 0,01 TL ile 99.999.999,99 TL arasında olmalı.")]
    public decimal MinOrderAmount { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (DiscountType == Domain.Enums.DiscountType.Percentage && DiscountValue > 100)
            yield return new ValidationResult("Yüzde indirimi 100'ü aşamaz.", [nameof(DiscountValue)]);

        if (decimal.Round(DiscountValue, 2) != DiscountValue)
            yield return new ValidationResult("İndirim değeri en fazla iki ondalık basamak içerebilir.", [nameof(DiscountValue)]);

        if (decimal.Round(MinOrderAmount, 2) != MinOrderAmount)
            yield return new ValidationResult("Asgari sepet tutarı en fazla iki ondalık basamak içerebilir.", [nameof(MinOrderAmount)]);
    }
}

public sealed record CreatedPromotionDto(
    int Id, string Code, DiscountType DiscountType, decimal DiscountValue, decimal MinOrderAmount);
