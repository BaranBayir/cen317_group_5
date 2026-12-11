
using Application.DTOs.Restaurants;

namespace Application.Interfaces;

public interface IRestaurantService
{
    Task<IReadOnlyList<RestaurantDto>> GetAllAsync();

    Task<RestaurantMenuDto?> GetMenuAsync(int restaurantId);

    Task<bool> IsOwnerAsync(int userId, int restaurantId);

    Task<RestaurantDto?> GetOwnedRestaurantAsync(int userId);
}
