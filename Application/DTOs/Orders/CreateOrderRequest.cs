using System.ComponentModel.DataAnnotations;

namespace Application.DTOs.Orders;

public class CreateOrderRequest
{
    [Range(1, int.MaxValue)]
    public int AddressId { get; set; }

    [StringLength(100)]
    public string? PromotionCode { get; set; }
}
