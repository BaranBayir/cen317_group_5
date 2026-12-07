using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace Application.DTOs.Orders;

public class UpdateOrderStatusRequest
{
    [Required]
    public OrderStatus? Status { get; set; }
}
