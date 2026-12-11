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
[Route("api/courier/orders")]
[Authorize(Roles = RoleNames.Courier)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class CourierOrdersController(IOrderService orderService, IHubContext<OrderHub> orderHub) : ControllerBase
{
    [HttpGet("available")]
    public async Task<IActionResult> GetAvailable()
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        var orders = await orderService.GetAvailableCourierOrdersAsync(userId);
        return orders is null ? Forbid() : Ok(orders);
    }

    [HttpGet("assigned")]
    public async Task<IActionResult> GetAssigned()
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        var orders = await orderService.GetAssignedCourierOrdersAsync(userId);
        return orders is null ? Forbid() : Ok(orders);
    }

    [HttpPost("/api/orders/{orderId:int:min(1)}/claim")]
    public async Task<IActionResult> Claim(int orderId)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        var result = await orderService.ClaimAsync(userId, orderId);
        if (result.Succeeded)
        {
            await orderHub.Clients
                .Groups(["couriers:available", $"order:{orderId}"])
                .SendAsync("OrderClaimed", new { orderId });
        }

        return ToResponse(result);
    }

    [HttpPatch("{orderId:int:min(1)}/status")]
    public async Task<IActionResult> UpdateStatus(int orderId, UpdateOrderStatusRequest request)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        if (request.Status is null)
            return BadRequest(new { errors = new[] { "Status is required." } });

        var result = await orderService.UpdateCourierStatusAsync(userId, orderId, request.Status.Value);
        if (result.Succeeded)
        {
            await orderHub.Clients.Group($"order:{orderId}").SendAsync("OrderStatusChanged", new
            {
                orderId = result.Order?.Id,
                status = result.Order?.Status
            });

            if (result.Order is not null)
            {
                await orderHub.Clients.Group($"restaurant:{result.Order.RestaurantId}")
                    .SendAsync("RestaurantOrderChanged", new
                    {
                        orderId = result.Order.Id,
                        status = result.Order.Status
                    });
            }
        }

        return ToResponse(result);
    }

    private bool TryGetUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId) && userId > 0;

    private IActionResult ToResponse(OrderResult result) => result switch
    {
        { Succeeded: true } => Ok(result.Order),
        { Failure: OrderFailure.Forbidden } => Forbid(),
        { Failure: OrderFailure.NotFound } => NotFound(new { errors = result.Errors }),
        { Failure: OrderFailure.Conflict } => Conflict(new { errors = result.Errors }),
        _ => BadRequest(new { errors = result.Errors })
    };
}
