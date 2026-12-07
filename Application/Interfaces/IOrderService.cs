using Application.DTOs.Orders;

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
}
