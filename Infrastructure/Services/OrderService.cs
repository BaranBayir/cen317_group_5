using Application.DTOs.Orders;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

public class OrderService(AppDbContext dbContext) : IOrderService
{
    public async Task<OrderResult> CreateAsync(
        int userId,
        CreateOrderRequest request)
    {
        try
        {
            return await CreateOrderAsync(userId, request);
        }
        catch (SqlException exception) when (exception.Number == 1205)
        {
            return CheckoutConflict();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqlException { Number: 1205 })
        {
            return CheckoutConflict();
        }
    }

    private static OrderResult CheckoutConflict() =>
        OrderResult.Fail(OrderFailure.Conflict, "Sepet veya menü güncelleniyor. Lütfen tekrar deneyin.");

    private async Task<OrderResult> CreateOrderAsync(int userId, CreateOrderRequest request)
    {
        await using var transaction =
            await dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);

        var address = await dbContext.CustomerAddresses
            .FirstOrDefaultAsync(a =>
                a.Id == request.AddressId &&
                a.UserId == userId);

        if (address is null)
        {
            return OrderResult.Fail(
                OrderFailure.Validation,
                "The selected delivery address was not found.");
        }

        var cart = await dbContext.Carts
            .AsSplitQuery()
            .Include(c => c.CartItems)
                .ThenInclude(i => i.CategoryItem)
                    .ThenInclude(i => i.Category)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.CategoryItem.OptionGroups)
                    .ThenInclude(g => g.Options)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.CategoryItem.Addons)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.SelectedOptions)
                    .ThenInclude(o => o.Option)
            .Include(c => c.CartItems)
                .ThenInclude(i => i.SelectedAddons)
                    .ThenInclude(a => a.Addon)
            .Where(c => c.UserId == userId)
            .OrderBy(c => c.Id)
            .FirstOrDefaultAsync();

        if (cart is null || cart.CartItems.Count == 0)
        {
            return OrderResult.Fail(
                OrderFailure.Validation,
                "Your cart is empty.");
        }

        foreach (var line in cart.CartItems)
        {
            if (line.CategoryItem.IsArchived || line.CategoryItem.Category.IsArchived ||
                !CartService.TryValidateSelections(line.CategoryItem,
                    line.SelectedOptions.Select(o => o.OptionId).ToArray(),
                    line.SelectedAddons.Select(a => a.AddonId).ToArray(),
                    out _, out _, out _))
            {
                return OrderResult.Fail(OrderFailure.Conflict,
                    $"'{line.CategoryItem.Name}' menüde değişti. Ürünü sepetten kaldırıp güncel menüden yeniden seçin.");
            }
        }

        var cartLines = cart.CartItems.Select(item =>
        {
            var unitPrice =
                item.CategoryItem.Price +
                item.SelectedOptions.Sum(o => o.Option.PriceModifier) +
                item.SelectedAddons.Sum(a => a.Addon.PriceModifier);

            return (
                Item: item,
                UnitPrice: unitPrice,
                LineTotal: unitPrice * item.Quantity
            );
        }).ToList();

        var subtotal = cartLines.Sum(line => line.LineTotal);
        if (subtotal > 99_999_999.99m)
            return OrderResult.Fail(OrderFailure.Validation, "Sepet tutarı izin verilen üst sınırı aşıyor.");

        Promotion? promotion = null;
        var itemDiscounts = new Dictionary<int, decimal>();
        decimal totalDiscount = 0;

        var promotionCode = request.PromotionCode?.Trim();

        if (!string.IsNullOrWhiteSpace(promotionCode))
        {
            promotion = await dbContext.Promotions
                .AsNoTracking()
                .Include(p => p.PromotionItems)
                .FirstOrDefaultAsync(p =>
                    p.Code != null &&
                    p.Code.ToUpper() == promotionCode.ToUpper());

            if (promotion is null)
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "Promotion code not found.");
            }

            var now = DateTime.UtcNow;

            if (!promotion.IsActive ||
                promotion.StartAt > promotion.EndAt ||
                now < promotion.StartAt ||
                now > promotion.EndAt)
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "This promotion is not active or valid at this time.");
            }

            if (promotion.RestaurantId != cart.RestaurantId)
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "This promotion belongs to another restaurant.");
            }

            if (promotion.MinOrderAmount < 0 ||
                subtotal < promotion.MinOrderAmount)
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "The minimum order amount has not been reached.");
            }

            decimal eligibleAmount;
            var eligibleLines = cartLines;

            if (promotion.AppliesTo == PromotionAppliesTo.Order)
            {
                eligibleAmount = subtotal;
            }
            else if (promotion.AppliesTo == PromotionAppliesTo.Item)
            {
                var eligibleItemIds = promotion.PromotionItems
                    .Select(x => x.CategoryItemId)
                    .ToHashSet();

                eligibleLines = cartLines
                    .Where(line =>
                        eligibleItemIds.Contains(line.Item.CategoryItemId))
                    .ToList();

                eligibleAmount = eligibleLines.Sum(line => line.LineTotal);

                if (eligibleAmount <= 0)
                {
                    return OrderResult.Fail(
                        OrderFailure.Validation,
                        "Your cart does not contain products eligible for this promotion.");
                }
            }
            else
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "Invalid promotion type.");
            }

            if (promotion.DiscountValue <= 0)
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "Invalid promotion discount value.");
            }

            decimal discountAmount;

            if (promotion.DiscountType == DiscountType.Percentage)
            {
                if (promotion.DiscountValue > 100)
                {
                    return OrderResult.Fail(
                        OrderFailure.Validation,
                        "Invalid percentage discount value.");
                }

                discountAmount =
                    eligibleAmount * promotion.DiscountValue / 100m;
            }
            else if (promotion.DiscountType == DiscountType.Fixed)
            {
                discountAmount = promotion.DiscountValue;
            }
            else
            {
                return OrderResult.Fail(
                    OrderFailure.Validation,
                    "Invalid discount type.");
            }

            discountAmount = Math.Round(
                Math.Min(discountAmount, eligibleAmount),
                2,
                MidpointRounding.AwayFromZero);

            totalDiscount = discountAmount;

            if (promotion.AppliesTo == PromotionAppliesTo.Item)
            {
                var remainingDiscount = discountAmount;

                for (var i = 0; i < eligibleLines.Count; i++)
                {
                    var line = eligibleLines[i];

                    var allocatedDiscount = i == eligibleLines.Count - 1
                        ? remainingDiscount
                        : Math.Round(
                            discountAmount * line.LineTotal / eligibleAmount,
                            2,
                            MidpointRounding.AwayFromZero);

                    allocatedDiscount = Math.Min(
                        allocatedDiscount,
                        Math.Min(remainingDiscount, line.LineTotal));

                    itemDiscounts[line.Item.Id] = allocatedDiscount;

                    remainingDiscount = Math.Round(
                        remainingDiscount - allocatedDiscount,
                        2,
                        MidpointRounding.AwayFromZero);
                }
            }
        }

        var orderItems = cartLines.Select(line =>
        {
            itemDiscounts.TryGetValue(
                line.Item.Id,
                out var lineDiscount);

            return new OrderItem
            {
                CategoryItemId = line.Item.CategoryItemId,
                ProductName = line.Item.CategoryItem.Name,
                Quantity = line.Item.Quantity,
                UnitPrice = line.UnitPrice,
                PromotionId = lineDiscount > 0 ? promotion?.Id : null,
                DiscountAmount = lineDiscount,

                OrderItemOptions = line.Item.SelectedOptions
                    .Select(option => new OrderItemOption
                    {
                        OptionId = option.OptionId,
                        OptionName = option.Option.Name,
                        PriceModifier = option.Option.PriceModifier
                    })
                    .ToList(),

                OrderItemAddons = line.Item.SelectedAddons
                    .Select(addon => new OrderItemAddon
                    {
                        AddonId = addon.AddonId,
                        AddonName = addon.Addon.Name,
                        PriceModifier = addon.Addon.PriceModifier
                    })
                    .ToList()
            };
        }).ToList();

        var order = new Order
        {
            Status = OrderStatus.Pending,
            RestaurantId = cart.RestaurantId,
            UserId = userId,
            PromotionId = promotion?.Id,
            TotalAmount = Math.Round(
                subtotal - totalDiscount,
                2,
                MidpointRounding.AwayFromZero),
            DeliveryAddress =
                $"{address.Title} - {address.City}/{address.District}, {address.AddressLine}",
            OrderItems = orderItems,
            StatusHistory = new List<OrderStatusHistory>
            {
                new()
                {
                    Status = OrderStatus.Pending,
                    ChangedAt = DateTime.UtcNow
                }
            }
        };

        dbContext.Orders.Add(order);

        cart.CartItems.Clear();

        await dbContext.SaveChangesAsync();
        await transaction.CommitAsync();

        var createdOrder = await GetByIdAsync(userId, order.Id);

        return createdOrder is null
            ? OrderResult.Fail(
                OrderFailure.NotFound,
                "The order was created but could not be retrieved.")
            : OrderResult.Success(createdOrder);
    }

    public async Task<IReadOnlyList<OrderDto>> GetAllAsync(int userId)
    {
        var orders = await OrderDetailsQuery()
            .Where(o => o.UserId == userId)
            .OrderByDescending(o => o.Id)
            .ToListAsync();

        return orders.Select(MapOrder).ToList();
    }

    public async Task<OrderDto?> GetByIdAsync(
        int userId,
        int orderId)
    {
        var order = await OrderDetailsQuery()
            .FirstOrDefaultAsync(o =>
                o.Id == orderId &&
                o.UserId == userId);

        return order is null ? null : MapOrder(order);
    }

    public async Task<IReadOnlyList<OrderDto>> GetRestaurantOrdersAsync(int userId)
    {
        var orders = await OrderDetailsQuery()
            .Where(o => o.Restaurant.UserId == userId)
            .OrderByDescending(o => o.Id)
            .ToListAsync();

        return orders.Select(MapOrder).ToList();
    }

    public async Task<OrderDto?> GetRestaurantOrderByIdAsync(
        int userId,
        int orderId)
    {
        var order = await OrderDetailsQuery()
            .FirstOrDefaultAsync(o =>
                o.Id == orderId &&
                o.Restaurant.UserId == userId);

        return order is null ? null : MapOrder(order);
    }

    public Task<OrderResult> UpdateStatusAsync(int userId, int orderId, OrderStatus status) =>
        ChangeStatusAsync(
            dbContext.Orders.Where(o => o.Restaurant.UserId == userId),
            orderId, status, CanRestaurantTransition);

    public async Task<IReadOnlyList<AvailableOrderDto>?> GetAvailableCourierOrdersAsync(int userId)
    {
        var courier = await FindCourierAsync(userId);
        if (courier is null)
            return null;

        if (!courier.IsAvailable)
            return Array.Empty<AvailableOrderDto>();

        return await AvailableOrders()
            .OrderBy(o => o.Id)
            .Select(o => new AvailableOrderDto(o.Id, o.RestaurantId, o.Restaurant.Name, o.Restaurant.Address))
            .ToListAsync();
    }

    public async Task<IReadOnlyList<OrderDto>?> GetAssignedCourierOrdersAsync(int userId)
    {
        var courier = await FindCourierAsync(userId);
        if (courier is null)
            return null;

        var orders = await OrderDetailsQuery()
            .Where(o => o.CourierId == courier.Id)
            .OrderByDescending(o => o.Id)
            .ToListAsync();

        return orders.Select(MapOrder).ToList();
    }

    public async Task<OrderResult> ClaimAsync(int userId, int orderId)
    {
        var courier = await FindCourierAsync(userId);
        if (courier is null || !courier.IsAvailable)
            return OrderResult.Fail(OrderFailure.Forbidden, "An available courier profile is required.");

        await using var transaction = await dbContext.Database.BeginTransactionAsync();

        var courierAffected = await dbContext.Couriers
            .Where(c => c.Id == courier.Id &&
                c.UserId == userId &&
                c.IsAvailable &&
                !dbContext.Orders.Any(o =>
                    o.CourierId == c.Id &&
                    o.Status != OrderStatus.Delivered &&
                    o.Status != OrderStatus.Cancelled))
            .ExecuteUpdateAsync(setters => setters.SetProperty(c => c.IsAvailable, false));

        if (courierAffected == 0)
        {
            await transaction.RollbackAsync();
            return OrderResult.Fail(OrderFailure.Conflict, "The courier already has an active order or is unavailable.");
        }

        var affected = await AvailableOrders()
            .Where(o => o.Id == orderId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(o => o.CourierId, (int?)courier.Id));

        if (affected == 0)
        {
            await transaction.RollbackAsync();

            return await dbContext.Orders.AnyAsync(o => o.Id == orderId)
                ? OrderResult.Fail(OrderFailure.Conflict, "The order is no longer available to claim.")
                : OrderResult.Fail(OrderFailure.NotFound, "The order was not found.");
        }

        await transaction.CommitAsync();

        var order = await OrderDetailsQuery()
            .SingleAsync(o => o.Id == orderId && o.CourierId == courier.Id);
        return OrderResult.Success(MapOrder(order));
    }
    public async Task<OrderResult> UpdateCourierStatusAsync(int userId, int orderId, OrderStatus status)
    {
        var courier = await FindCourierAsync(userId);
        if (courier is null)
            return OrderResult.Fail(OrderFailure.Forbidden, "A courier profile is required.");

        return await ChangeStatusAsync(
            dbContext.Orders.Where(o => o.CourierId == courier.Id),
            orderId, status,
            (current, next) =>
                (current == OrderStatus.ReadyForPickup && next == OrderStatus.OutForDelivery) ||
                (current == OrderStatus.OutForDelivery && next == OrderStatus.Delivered),
            courier.Id);
    }

    private Task<Courier?> FindCourierAsync(int userId) =>
        dbContext.Couriers.AsNoTracking().SingleOrDefaultAsync(c => c.UserId == userId);

    private IQueryable<Order> AvailableOrders() =>
        dbContext.Orders.Where(o => o.Status == OrderStatus.ReadyForPickup && o.CourierId == null);

    private async Task<OrderResult> ChangeStatusAsync(
        IQueryable<Order> scopedOrders,
        int orderId,
        OrderStatus status,
        Func<OrderStatus, OrderStatus, bool> canTransition,
        int? courierId = null)
    {
        if (!Enum.IsDefined(typeof(OrderStatus), status))
        {
            return OrderResult.Fail(
                OrderFailure.Validation,
                "The selected order status is invalid.");
        }

        var target = scopedOrders.Where(o => o.Id == orderId);
        var currentStatus = await target.Select(o => (OrderStatus?)o.Status).SingleOrDefaultAsync();

        if (currentStatus is null)
        {
            return OrderResult.Fail(
                OrderFailure.NotFound,
                "The order was not found.");
        }

        if (!canTransition(currentStatus.Value, status))
        {
            return OrderResult.Fail(
                OrderFailure.Conflict,
                $"Cannot change order status from {currentStatus} to {status}.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync();
        var affected = await target.Where(o => o.Status == currentStatus.Value)
            .ExecuteUpdateAsync(setters => setters.SetProperty(o => o.Status, status));

        if (affected == 0)
            return OrderResult.Fail(OrderFailure.Conflict, "The order changed before the status update.");

        dbContext.OrderStatusHistories.Add(new OrderStatusHistory
        {
            OrderId = orderId,
            Status = status,
            ChangedAt = DateTime.UtcNow
        });

        await dbContext.SaveChangesAsync();

        if (courierId.HasValue && status == OrderStatus.Delivered)
        {
            var courierAffected = await dbContext.Couriers
                .Where(c => c.Id == courierId.Value)
                .ExecuteUpdateAsync(setters => setters.SetProperty(c => c.IsAvailable, true));

            if (courierAffected == 0)
                return OrderResult.Fail(OrderFailure.Conflict, "The courier profile could not be updated.");
        }

        var updatedOrder = await OrderDetailsQuery().SingleAsync(o => o.Id == orderId);
        await transaction.CommitAsync();
        return OrderResult.Success(MapOrder(updatedOrder));
    }

    private static bool CanRestaurantTransition(
        OrderStatus current,
        OrderStatus next)
    {
        return current switch
        {
            OrderStatus.Pending =>
                next == OrderStatus.Confirmed ||
                next == OrderStatus.Cancelled,

            OrderStatus.Confirmed =>
                next == OrderStatus.Preparing ||
                next == OrderStatus.Cancelled,

            OrderStatus.Preparing =>
                next == OrderStatus.ReadyForPickup ||
                next == OrderStatus.Cancelled,

            _ => false
        };
    }
    private IQueryable<Order> OrderDetailsQuery()
    {
        return dbContext.Orders
            .AsNoTracking()
            .AsSplitQuery()
            .Include(o => o.Restaurant)
            .Include(o => o.Promotion)
            .Include(o => o.OrderItems)
                .ThenInclude(i => i.OrderItemOptions)
            .Include(o => o.OrderItems)
                .ThenInclude(i => i.OrderItemAddons)
            .Include(o => o.StatusHistory);
    }

    private static OrderDto MapOrder(Order order)
    {
        var subtotal = order.OrderItems.Sum(
            item => item.UnitPrice * item.Quantity);

        return new OrderDto
        {
            Id = order.Id,
            Status = order.Status,
            IsCourierAssigned = order.CourierId.HasValue,
            RestaurantId = order.RestaurantId,
            RestaurantName = order.Restaurant.Name,

            PromotionId = order.PromotionId,
            PromotionCode = order.Promotion?.Code,
            PromotionName = order.Promotion?.Name,

            Subtotal = subtotal,
            DiscountAmount = subtotal - order.TotalAmount,
            TotalAmount = order.TotalAmount,
            DeliveryAddress = order.DeliveryAddress,

            Items = order.OrderItems.Select(item => new OrderItemDto
            {
                Id = item.Id,
                CategoryItemId = item.CategoryItemId,
                ProductName = item.ProductName,
                Quantity = item.Quantity,
                UnitPrice = item.UnitPrice,
                DiscountAmount = item.DiscountAmount,
                LineTotal =
                    item.UnitPrice * item.Quantity - item.DiscountAmount,

                Options = item.OrderItemOptions
                    .Select(option => new OrderItemOptionDto
                    {
                        OptionId = option.OptionId,
                        Name = option.OptionName,
                        PriceModifier = option.PriceModifier
                    })
                    .ToList(),

                Addons = item.OrderItemAddons
                    .Select(addon => new OrderItemAddonDto
                    {
                        AddonId = addon.AddonId,
                        Name = addon.AddonName,
                        PriceModifier = addon.PriceModifier
                    })
                    .ToList()
            }).ToList(),

            StatusHistory = order.StatusHistory
                .OrderBy(history => history.ChangedAt)
                .Select(history => new OrderStatusHistoryDto
                {
                    Status = history.Status,
                    ChangedAt = history.ChangedAt
                })
                .ToList()
        };
    }

    public async Task<bool> CanReceiveAvailableOrdersAsync(int userId)
    {
        var result = await FindCourierAsync(userId);

        if (result is not null && result.IsAvailable)
        {
            return true;
        }

        return false;
    }
}
