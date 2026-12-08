using Domain.Enums;

namespace Application.DTOs.Orders;

public sealed record AvailableOrderDto(
    int Id, int RestaurantId, string RestaurantName, string PickupAddress);

public class OrderDto
{
    public int Id { get; init; }
    public OrderStatus Status { get; init; }
    public bool IsCourierAssigned { get; init; }

    public int RestaurantId { get; init; }
    public string RestaurantName { get; init; } = string.Empty;

    public int? PromotionId { get; init; }
    public string? PromotionCode { get; init; }
    public string? PromotionName { get; init; }

    public decimal Subtotal { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal TotalAmount { get; init; }

    public string DeliveryAddress { get; init; } = string.Empty;

    public IReadOnlyList<OrderItemDto> Items { get; init; }
        = Array.Empty<OrderItemDto>();

    public IReadOnlyList<OrderStatusHistoryDto> StatusHistory { get; init; }
        = Array.Empty<OrderStatusHistoryDto>();
}

public class OrderItemDto
{
    public int Id { get; init; }
    public int CategoryItemId { get; init; }
    public string ProductName { get; init; } = string.Empty;

    public int Quantity { get; init; }
    public decimal UnitPrice { get; init; }
    public decimal DiscountAmount { get; init; }
    public decimal LineTotal { get; init; }

    public IReadOnlyList<OrderItemOptionDto> Options { get; init; }
        = Array.Empty<OrderItemOptionDto>();

    public IReadOnlyList<OrderItemAddonDto> Addons { get; init; }
        = Array.Empty<OrderItemAddonDto>();
}

public class OrderItemOptionDto
{
    public int OptionId { get; init; }
    public string Name { get; init; } = string.Empty;
    public decimal PriceModifier { get; init; }
}

public class OrderItemAddonDto
{
    public int AddonId { get; init; }
    public string Name { get; init; } = string.Empty;
    public decimal PriceModifier { get; init; }
}

public class OrderStatusHistoryDto
{
    public OrderStatus Status { get; init; }
    public DateTime ChangedAt { get; init; }
}
