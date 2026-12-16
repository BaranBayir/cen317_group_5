using Application.DTOs.Restaurants;

namespace Application.Interfaces;

public interface IMenuManagementService
{
    Task<MenuChange> SaveCategoryAsync(int ownerId, int? categoryId, SaveMenuCategoryRequest request);
    Task<MenuChange> DeleteCategoryAsync(int ownerId, int categoryId);
    Task<MenuChange> SaveItemAsync(int ownerId, int? itemId, SaveMenuItemRequest request);
    Task<MenuChange> DeleteItemAsync(int ownerId, int itemId);
}

public enum MenuChangeStatus { Saved, NotFound, Invalid, Conflict }

public sealed record MenuChange(MenuChangeStatus Status, int? Id = null, string? Message = null);
