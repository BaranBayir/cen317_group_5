using System.ComponentModel.DataAnnotations;

namespace Application.DTOs.Restaurants;

public sealed class SaveMenuCategoryRequest
{
    [Required, StringLength(255)]
    public string Name { get; init; } = "";
}

public sealed class SaveMenuItemRequest : IValidatableObject
{
    [Range(1, int.MaxValue)]
    public int CategoryId { get; init; }

    [Required, StringLength(255)]
    public string Name { get; init; } = "";

    [Range(typeof(decimal), "0.01", "99999.99")]
    public decimal Price { get; init; }

    [StringLength(1000)]
    public string? ProductDescription { get; init; }

    [StringLength(500)]
    public string? PhotoUrl { get; init; }

    [Required, MaxLength(20)]
    public List<SaveOptionGroupRequest> OptionGroups { get; init; } = [];

    [Required, MaxLength(30)]
    public List<SaveMenuChoiceRequest> Addons { get; init; } = [];

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (decimal.Round(Price, 2) != Price)
            yield return new ValidationResult("Fiyat en fazla iki ondalık basamak içerebilir.", [nameof(Price)]);

        if (!string.IsNullOrWhiteSpace(PhotoUrl))
        {
            var url = PhotoUrl.Trim();
            var local = url.StartsWith('/') && !url.StartsWith("//") &&
                !url.Contains('\\') && !url.Any(char.IsControl);
            var web = Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
                uri.Scheme is "https" or "http" && !string.IsNullOrEmpty(uri.Host);
            if (!local && !web)
                yield return new ValidationResult("Görsel için bir HTTP veya HTTPS adresi girin.", [nameof(PhotoUrl)]);
        }

        if (OptionGroups?.Any(group => group is null) == true || Addons?.Any(addon => addon is null) == true)
            yield return new ValidationResult("Seçenek grupları ve ekstralar boş kayıt içeremez.");
    }
}

public sealed class SaveOptionGroupRequest : IValidatableObject
{
    [Range(1, int.MaxValue)]
    public int? Id { get; init; }

    [Required, StringLength(255)]
    public string Name { get; init; } = "";

    public bool IsRequired { get; init; }

    [Range(0, 30)]
    public int MinSelect { get; init; }

    [Range(1, 30)]
    public int MaxSelect { get; init; } = 1;

    [Required, MinLength(1), MaxLength(30)]
    public List<SaveMenuChoiceRequest> Options { get; init; } = [];

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        var minimum = IsRequired ? Math.Max(1, MinSelect) : MinSelect;
        if (Options is null)
            yield break;

        if (minimum > MaxSelect || MaxSelect > Options.Count)
            yield return new ValidationResult("Seçim sınırları gruptaki seçenek sayısıyla uyumlu olmalı.", [nameof(MaxSelect)]);

        if (Options.Any(option => option is null))
            yield return new ValidationResult("Seçenekler boş kayıt içeremez.", [nameof(Options)]);
    }
}

public sealed class SaveMenuChoiceRequest : IValidatableObject
{
    [Range(1, int.MaxValue)]
    public int? Id { get; init; }

    [Required, StringLength(255)]
    public string Name { get; init; } = "";

    [Range(typeof(decimal), "0", "99999.99")]
    public decimal PriceModifier { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (decimal.Round(PriceModifier, 2) != PriceModifier)
            yield return new ValidationResult("Fiyat farkı en fazla iki ondalık basamak içerebilir.", [nameof(PriceModifier)]);
    }
}
