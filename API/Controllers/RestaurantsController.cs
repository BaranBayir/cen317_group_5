
using System.Security.Claims;
using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/restaurants")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RestaurantsController(IRestaurantService restaurantService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var restaurants = await restaurantService.GetAllAsync();
        return Ok(restaurants);
    }

    [Authorize(Roles = RoleNames.RestaurantOwner)]
    [HttpGet("mine")]
    public async Task<IActionResult> GetMine()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var restaurant = await restaurantService.GetOwnedRestaurantAsync(userId);

        return restaurant is null ? NotFound() : Ok(restaurant);
    }
    [HttpGet("{id:int:min(1)}/menu")]
    public async Task<IActionResult> GetMenu(int id)
    {
        var menu = await restaurantService.GetMenuAsync(id);

        return menu is null ? NotFound() : Ok(menu);
    }
}
