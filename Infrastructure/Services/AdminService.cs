using Application.DTOs.Admin;
using Application.DTOs.Promotions;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Data;
using Infrastructure.Identity;
using Microsoft.Data.SqlClient;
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

    public async Task<CreatedPromotionDto?> CreatePromotionAsync(CreatePromotionRequest request)
    {
        var code = request.Code.ToUpperInvariant();
        if (await dbContext.Promotions.WithCode(code).AnyAsync())
            return null;

        var discountType = request.DiscountType!.Value;
        var promotion = new Promotion
        {
            Code = code,
            Name = discountType == DiscountType.Percentage ? "Yüzde indirimi" : "Sabit tutar indirimi",
            AppliesTo = PromotionAppliesTo.Order,
            DiscountType = discountType,
            DiscountValue = request.DiscountValue,
            MinOrderAmount = request.MinOrderAmount,
            StartAt = DateTime.UtcNow,
            EndAt = DateTime.MaxValue,
            IsActive = true,
        };
        dbContext.Promotions.Add(promotion);

        try
        {
            await dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return null;
        }

        return new CreatedPromotionDto(promotion.Id, code, discountType,
            promotion.DiscountValue, promotion.MinOrderAmount);
    }
}
