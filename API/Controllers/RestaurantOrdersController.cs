using System.Security.Claims;
using API.Hubs;
using Application.DTOs.Orders;
using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;

namespace API.Controllers;

[ApiController]
[Route("api/restaurant/orders")]
[Authorize(Roles = RoleNames.RestaurantOwner)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class RestaurantOrdersController(
    IOrderService orderService,
    IRestaurantService restaurantService,
    IHubContext<OrderHub> orderHub) : ControllerBase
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
        {
            await orderHub.Clients.Group($"order:{orderId}").SendAsync("OrderStatusChanged", new
            {
                orderId = result.Order?.Id,
                status = result.Order?.Status
            });

            var restaurant = await restaurantService.GetOwnedRestaurantAsync(userId);
            if (restaurant is not null)
            {
                await orderHub.Clients.Group($"restaurant:{restaurant.Id}")
                    .SendAsync("RestaurantOrderChanged", new
                    {
                        orderId = result.Order?.Id,
                        status = result.Order?.Status
                    });
            }
            if (result.Order?.Status == Domain.Enums.OrderStatus.ReadyForPickup)
            {
                await orderHub.Clients.Group($"couriers:available").SendAsync("OrderAvailable", new
                {
                    orderId = result.Order.Id
                });
            }
            return Ok(result.Order);
        }

        return result.Failure switch
        {
            OrderFailure.NotFound => NotFound(new { errors = result.Errors }),
            OrderFailure.Conflict => Conflict(new { errors = result.Errors }),
            _ => BadRequest(new { errors = result.Errors })
        };
    }
}
