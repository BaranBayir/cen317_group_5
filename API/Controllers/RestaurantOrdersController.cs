using System.Security.Claims;
using Application.DTOs.Orders;
using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/restaurant/orders")]
[Authorize(Roles = RoleNames.RestaurantOwner)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RestaurantOrdersController(IOrderService orderService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var orders = await orderService.GetRestaurantOrdersAsync(userId);

        return Ok(orders);
    }

    [HttpGet("{orderId:int:min(1)}")]
    public async Task<IActionResult> GetById(int orderId)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var order = await orderService.GetRestaurantOrderByIdAsync(
            userId,
            orderId);

        return order is null ? NotFound() : Ok(order);
    }

    [HttpPatch("{orderId:int:min(1)}/status")]
    public async Task<IActionResult> UpdateStatus(
        int orderId,
        [FromBody] UpdateOrderStatusRequest request)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        if (request.Status is null)
            return BadRequest(new { errors = new[] { "Status is required." } });

        var result = await orderService.UpdateStatusAsync(
            userId,
            orderId,
            request.Status.Value);

        if (result.Succeeded)
            return Ok(result.Order);

        return result.Failure switch
        {
            OrderFailure.NotFound => NotFound(new { errors = result.Errors }),
            OrderFailure.Conflict => Conflict(new { errors = result.Errors }),
            _ => BadRequest(new { errors = result.Errors })
        };
    }
}
