using System.Security.Claims;
using Application.DTOs.Restaurants;
using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/restaurant/menu")]
[Authorize(Roles = RoleNames.RestaurantOwner)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class RestaurantMenuController(
    IMenuManagementService menuManagement, IRestaurantService restaurants) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetMenu()
    {
        if (OwnerId is not int ownerId)
            return Unauthorized();

        var restaurant = await restaurants.GetOwnedRestaurantAsync(ownerId);
        if (restaurant is null)
            return Problem(statusCode: 404, detail: "Hesabınıza bağlı restoran bulunamadı.");

        var menu = await restaurants.GetMenuAsync(restaurant.Id);
        return menu is null ? NotFound() : Ok(menu);
    }

    [HttpPost("categories")]
    public Task<IActionResult> CreateCategory(SaveMenuCategoryRequest request) =>
        ChangeAsync(id => menuManagement.SaveCategoryAsync(id, null, request), created: true);

    [HttpPut("categories/{categoryId:int:min(1)}")]
    public Task<IActionResult> UpdateCategory(int categoryId, SaveMenuCategoryRequest request) =>
        ChangeAsync(id => menuManagement.SaveCategoryAsync(id, categoryId, request));

    [HttpDelete("categories/{categoryId:int:min(1)}")]
    public Task<IActionResult> DeleteCategory(int categoryId) =>
        ChangeAsync(id => menuManagement.DeleteCategoryAsync(id, categoryId));

    [HttpPost("items")]
    public Task<IActionResult> CreateItem(SaveMenuItemRequest request) =>
        ChangeAsync(id => menuManagement.SaveItemAsync(id, null, request), created: true);

    [HttpPut("items/{itemId:int:min(1)}")]
    public Task<IActionResult> UpdateItem(int itemId, SaveMenuItemRequest request) =>
        ChangeAsync(id => menuManagement.SaveItemAsync(id, itemId, request));

    [HttpDelete("items/{itemId:int:min(1)}")]
    public Task<IActionResult> DeleteItem(int itemId) =>
        ChangeAsync(id => menuManagement.DeleteItemAsync(id, itemId));

    private int? OwnerId =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) && id > 0 ? id : null;

    private async Task<IActionResult> ChangeAsync(Func<int, Task<MenuChange>> change, bool created = false)
    {
        if (OwnerId is not int ownerId)
            return Unauthorized();

        var result = await change(ownerId);
        return result.Status switch
        {
            MenuChangeStatus.Saved when created => CreatedAtAction(nameof(GetMenu), new { id = result.Id }),
            MenuChangeStatus.Saved => NoContent(),
            MenuChangeStatus.NotFound => Problem(statusCode: 404, detail: "Menü kaydı bulunamadı."),
            MenuChangeStatus.Conflict => Problem(statusCode: 409, detail: result.Message),
            _ => Problem(statusCode: 400, detail: result.Message)
        };
    }
}
