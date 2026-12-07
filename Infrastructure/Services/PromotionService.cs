using Application.DTOs.Promotions;
using Application.Interfaces;
using Domain.Enums;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

public class PromotionService(AppDbContext dbContext) : IPromotionService
{
    public async Task<PromotionValidationDto> ValidateAsync(
        int userId,
        PromotionValidationRequest request)
    {
        var code = request.Code?.Trim();

        if (string.IsNullOrWhiteSpace(code))
            return Invalid("Promotion code is required.");

        var cart = await dbContext.Carts
            .AsNoTracking()
            .AsSplitQuery()
            .Include(c => c.CartItems)
                .ThenInclude(i => i.CategoryItem)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.SelectedOptions)
                    .ThenInclude(o => o.Option)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.SelectedAddons)
                    .ThenInclude(a => a.Addon)
            .OrderBy(c => c.Id)
            .FirstOrDefaultAsync(c => c.UserId == userId);

        if (cart is null || cart.CartItems.Count == 0)
            return Invalid("Your cart is empty.");

        var cartTotal = cart.CartItems.Sum(item =>
            (
                item.CategoryItem.Price +
                item.SelectedOptions.Sum(o => o.Option.PriceModifier) +
                item.SelectedAddons.Sum(a => a.Addon.PriceModifier)
            ) * item.Quantity);

        var promotion = await dbContext.Promotions
            .AsNoTracking()
            .Include(p => p.PromotionItems)
            .FirstOrDefaultAsync(p =>
                p.Code != null &&
                p.Code.ToUpper() == code.ToUpper());

        if (promotion is null)
            return Invalid("Promotion code not found.", cartTotal);

        if (!promotion.IsActive)
            return Invalid("This promotion is not active.", cartTotal);

        var now = DateTime.UtcNow;

        if (promotion.StartAt > promotion.EndAt ||
            now < promotion.StartAt ||
            now > promotion.EndAt)
        {
            return Invalid("This promotion is not valid at this time.", cartTotal);
        }

        if (promotion.RestaurantId != cart.RestaurantId)
            return Invalid("This promotion belongs to another restaurant.", cartTotal);

        if (promotion.MinOrderAmount < 0 ||
            cartTotal < promotion.MinOrderAmount)
        {
            return Invalid("The minimum order amount has not been reached.", cartTotal);
        }

        decimal eligibleAmount;

        if (promotion.AppliesTo == PromotionAppliesTo.Order)
        {
            eligibleAmount = cartTotal;
        }
        else if (promotion.AppliesTo == PromotionAppliesTo.Item)
        {
            var eligibleItemIds = promotion.PromotionItems
                .Select(x => x.CategoryItemId)
                .ToHashSet();

            eligibleAmount = cart.CartItems
                .Where(item => eligibleItemIds.Contains(item.CategoryItemId))
                .Sum(item =>
                    (
                        item.CategoryItem.Price +
                        item.SelectedOptions.Sum(o => o.Option.PriceModifier) +
                        item.SelectedAddons.Sum(a => a.Addon.PriceModifier)
                    ) * item.Quantity);

            if (eligibleAmount <= 0)
                return Invalid("Your cart does not contain products eligible for this promotion.", cartTotal);
        }
        else
        {
            return Invalid("Invalid promotion type.", cartTotal);
        }

        if (promotion.DiscountValue <= 0)
            return Invalid("Invalid promotion discount value.", cartTotal);

        decimal discountAmount;

        if (promotion.DiscountType == DiscountType.Percentage)
        {
            if (promotion.DiscountValue > 100)
                return Invalid("Invalid percentage discount value.", cartTotal);

            discountAmount = eligibleAmount * promotion.DiscountValue / 100m;
        }
        else if (promotion.DiscountType == DiscountType.Fixed)
        {
            discountAmount = promotion.DiscountValue;
        }
        else
        {
            return Invalid("Invalid discount type.", cartTotal);
        }

        discountAmount = Math.Round(
            Math.Min(discountAmount, eligibleAmount),
            2,
            MidpointRounding.AwayFromZero);

        return new PromotionValidationDto
        {
            IsValid = true,
            Message = "Promotion applied successfully.",
            PromotionId = promotion.Id,
            Code = promotion.Code,
            PromotionName = promotion.Name,
            AppliesTo = promotion.AppliesTo,
            DiscountType = promotion.DiscountType,
            CartTotal = cartTotal,
            EligibleAmount = eligibleAmount,
            DiscountAmount = discountAmount,
            FinalTotal = cartTotal - discountAmount
        };
    }

    private static PromotionValidationDto Invalid(
        string message,
        decimal cartTotal = 0)
    {
        return new PromotionValidationDto
        {
            IsValid = false,
            Message = message,
            CartTotal = cartTotal,
            FinalTotal = cartTotal
        };
    }
}
