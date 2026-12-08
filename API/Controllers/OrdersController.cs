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
[Route("api/orders")]
[Authorize(Roles = RoleNames.Customer)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class OrdersController(IOrderService orderService, IHubContext<OrderHub> orderHub) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateOrderRequest request)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var result = await orderService.CreateAsync(userId, request);

        if (result.Succeeded)
        {
            var order = result.Order!;
            await orderHub.Clients.Group($"restaurant:{order.RestaurantId}").SendAsync("NewOrder", new
            {
                orderId = order.Id,
                status = order.Status
            });

            return CreatedAtAction(
                nameof(GetById),
                new { orderId = result.Order!.Id },
                result.Order);
        }

        return result.Failure switch
        {
            OrderFailure.NotFound => NotFound(new { errors = result.Errors }),
            OrderFailure.Conflict => Conflict(new { errors = result.Errors }),
            _ => BadRequest(new { errors = result.Errors })
        };
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var orders = await orderService.GetAllAsync(userId);

        return Ok(orders);
    }

    [HttpGet("{orderId:int}")]
    public async Task<IActionResult> GetById(int orderId)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var order = await orderService.GetByIdAsync(userId, orderId);

        return order is null
            ? NotFound()
            : Ok(order);
    }
}
