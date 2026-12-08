using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using System.Security.Claims;
namespace API.Hubs
{
    [Authorize]
    public class OrderHub(IOrderService orderService, IRestaurantService restaurantService) : Hub
    {  
        public override async Task OnConnectedAsync()
        {
            await Clients.Caller.SendAsync("ConnectionReady", "Connection is ready");
        }

        [Authorize(Roles = RoleNames.Customer)]
        public async Task JoinOrderAsync(int orderId)
        {
            var value = Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(value, out var userId) || userId <= 0)
                throw new HubException("Invalid user identity.");

            var result = await orderService.GetByIdAsync(userId, orderId);
            if (result is null)
            {
                throw new HubException("Order not found");
            }

            await Groups.AddToGroupAsync(Context.ConnectionId, $"order:{orderId}");
        }

        [Authorize(Roles = RoleNames.RestaurantOwner)]
        public async Task JoinRestaurantAsync(int restaurantId)
        {
            var value = Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (!int.TryParse(value, out var userId) || userId <= 0)
            {
                throw new HubException("Invalid user identity.");
            }

            var result = await restaurantService.IsOwnerAsync(userId, restaurantId);
            if (!result)
            {
                throw new HubException("Restaurant not found");
            }

            await Groups.AddToGroupAsync(Context.ConnectionId, $"restaurant:{restaurantId}");
        }

        [Authorize(Roles = RoleNames.Courier)]
        public async Task JoinCourierAsync()
        {
            var value = Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(value, out var userId) || userId <= 0)
            {
                throw new HubException("Invalid user identity.");
            }

            var result = await orderService.CanReceiveAvailableOrdersAsync(userId);
            if (!result)
            {
                throw new HubException();
            }

            await Groups.AddToGroupAsync(Context.ConnectionId, "couriers:available");
        }
    }
}
