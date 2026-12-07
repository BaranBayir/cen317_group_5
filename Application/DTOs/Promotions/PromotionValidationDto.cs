using Domain.Enums;

namespace Application.DTOs.Promotions;

public class PromotionValidationDto
{
    public bool IsValid { get; init; }
    public string Message { get; init; } = string.Empty;

    public int? PromotionId { get; init; }
    public string? Code { get; init; }
    public string? PromotionName { get; init; }

    public PromotionAppliesTo? AppliesTo { get; init; }
    public DiscountType? DiscountType { get; init; }

    public decimal CartTotal { get; init; }
    public decimal EligibleAmount { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal FinalTotal { get; init; }
}
