using Application.DTOs.Orders;
using Domain.Enums;

namespace Application.Interfaces;

public interface IOrderService
{
    Task<OrderResult> CreateAsync(
        int userId,
        CreateOrderRequest request);

    Task<IReadOnlyList<OrderDto>> GetAllAsync(int userId);

    Task<OrderDto?> GetByIdAsync(
        int userId,
        int orderId);

    Task<IReadOnlyList<OrderDto>> GetRestaurantOrdersAsync(int userId);

    Task<OrderDto?> GetRestaurantOrderByIdAsync(
        int userId,
        int orderId);

    Task<OrderResult> UpdateStatusAsync(
        int userId,
        int orderId,
        OrderStatus status);

    Task<IReadOnlyList<AvailableOrderDto>?> GetAvailableCourierOrdersAsync(int userId);

    Task<IReadOnlyList<OrderDto>?> GetAssignedCourierOrdersAsync(int userId);

    Task<OrderResult> ClaimAsync(int userId, int orderId);

    Task<OrderResult> UpdateCourierStatusAsync(int userId, int orderId, OrderStatus status);

    Task<bool> CanReceiveAvailableOrdersAsync(int userId);
}
