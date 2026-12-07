using System.ComponentModel.DataAnnotations;

namespace Application.DTOs.Promotions;

public class PromotionValidationRequest
{
    [Required]
    [StringLength(100)]
    public string Code { get; set; } = string.Empty;
}
