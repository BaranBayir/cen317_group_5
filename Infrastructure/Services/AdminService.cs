using Application.DTOs.Admin;
using Application.Interfaces;
using Domain.Enums;
using Infrastructure.Data;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

public class AdminService(
    AppDbContext dbContext,
    UserManager<ApplicationUser> userManager) : IAdminService
{
    public async Task<AdminDashboardDto> GetDashboardAsync()
    {
        var totalUsers = await userManager.Users.CountAsync();
        var totalRestaurants = await dbContext.Restaurants.CountAsync();
        var totalCouriers = await dbContext.Couriers.CountAsync();
        var totalOrders = await dbContext.Orders.CountAsync();

        var activeOrders = await dbContext.Orders.CountAsync(order =>
            order.Status != OrderStatus.Delivered &&
            order.Status != OrderStatus.Cancelled);

        var deliveredRevenue = await dbContext.Orders
            .Where(order => order.Status == OrderStatus.Delivered)
            .SumAsync(order => (decimal?)order.TotalAmount) ?? 0m;

        return new AdminDashboardDto
        {
            TotalUsers = totalUsers,
            TotalRestaurants = totalRestaurants,
            TotalCouriers = totalCouriers,
            TotalOrders = totalOrders,
            ActiveOrders = activeOrders,
            DeliveredRevenue = deliveredRevenue
        };
    }
}
