using System.Data;
using Application.DTOs.Restaurants;
using Application.Interfaces;
using Domain.Entities;
using Infrastructure.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

public sealed class MenuManagementService(AppDbContext dbContext) : IMenuManagementService
{
    public Task<MenuChange> SaveCategoryAsync(
        int ownerId, int? categoryId, SaveMenuCategoryRequest request) => WriteAsync(async () =>
    {
        var restaurant = await dbContext.Restaurants.Include(r => r.Menu)
            .SingleOrDefaultAsync(r => r.UserId == ownerId);
        if (restaurant is null)
            return null;

        var name = request.Name.Trim();
        Category? category = null;
        if (categoryId is int id)
        {
            category = await OwnedCategories(ownerId).SingleOrDefaultAsync(c => c.Id == id);
            if (category is null)
                return null;
        }

        if (await OwnedCategories(ownerId).AnyAsync(c => c.Id != categoryId && c.Name == name))
            return new MenuChange(MenuChangeStatus.Conflict, Message: "Bu isimde bir kategori zaten var.");

        if (category is null)
        {
            restaurant.Menu ??= new Menu();
            category = new Category();
            restaurant.Menu.Categories.Add(category);
        }

        category.Name = name;
        await dbContext.SaveChangesAsync();
        return Saved(category.Id);
    });

    public Task<MenuChange> DeleteCategoryAsync(int ownerId, int categoryId) => WriteAsync(async () =>
    {
        var category = await OwnedCategories(ownerId).SingleOrDefaultAsync(c => c.Id == categoryId);
        if (category is null)
            return null;

        category.IsArchived = true;
        await dbContext.SaveChangesAsync();
        return Saved(category.Id);
    });

    public Task<MenuChange> SaveItemAsync(
        int ownerId, int? itemId, SaveMenuItemRequest request) => WriteAsync(async () =>
    {
        var destination = await OwnedCategories(ownerId).SingleOrDefaultAsync(c => c.Id == request.CategoryId);
        if (destination is null)
            return null;

        CategoryItem item;
        if (itemId is int id)
        {
            var existing = await OwnedItems(ownerId).AsSplitQuery()
                .Include(i => i.OptionGroups.Where(g => !g.IsArchived))
                    .ThenInclude(g => g.Options.Where(o => !o.IsArchived))
                .Include(i => i.Addons.Where(a => !a.IsArchived))
                .SingleOrDefaultAsync(i => i.Id == id);
            if (existing is null)
                return null;
            item = existing;
        }
        else
        {
            item = new CategoryItem();
        }

        if (!MatchesExistingIds(request.OptionGroups.Select(g => g.Id), item.OptionGroups.Select(g => g.Id)) ||
            !MatchesExistingIds(request.Addons.Select(a => a.Id), item.Addons.Select(a => a.Id)))
            return InvalidChoices();

        var existingGroups = item.OptionGroups.ToDictionary(g => g.Id);
        foreach (var group in request.OptionGroups)
        {
            var allowedOptionIds = group.Id is int groupId
                ? existingGroups[groupId].Options.Select(o => o.Id)
                : [];
            if (!MatchesExistingIds(group.Options.Select(o => o.Id), allowedOptionIds))
                return InvalidChoices();
        }

        var name = request.Name.Trim();
        if (await OwnedItems(ownerId).AnyAsync(i =>
            i.CategoryId == destination.Id && i.Id != itemId && i.Name == name))
            return new MenuChange(MenuChangeStatus.Conflict, Message: "Bu kategoride aynı isimde bir ürün var.");

        item.Category = destination;
        item.Name = name;
        item.Price = request.Price;
        item.ProductDescription = CleanOptional(request.ProductDescription);
        item.PhotoUrl = CleanOptional(request.PhotoUrl);
        ApplyChoices(item, request, existingGroups);

        if (itemId is null)
            dbContext.CategoryItems.Add(item);
        await dbContext.SaveChangesAsync();
        return Saved(item.Id);
    });

    public Task<MenuChange> DeleteItemAsync(int ownerId, int itemId) => WriteAsync(async () =>
    {
        var item = await OwnedItems(ownerId).SingleOrDefaultAsync(i => i.Id == itemId);
        if (item is null)
            return null;

        item.IsArchived = true;
        await dbContext.SaveChangesAsync();
        return Saved(item.Id);
    });

    private IQueryable<Category> OwnedCategories(int ownerId) =>
        dbContext.Categories.Where(c => !c.IsArchived && c.Menu.Restaurant.UserId == ownerId);

    private IQueryable<CategoryItem> OwnedItems(int ownerId) =>
        dbContext.CategoryItems.Where(i => !i.IsArchived && !i.Category.IsArchived &&
            i.Category.Menu.Restaurant.UserId == ownerId);

    private async Task<MenuChange> WriteAsync(Func<Task<MenuChange?>> change)
    {
        try
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var result = await change();
            await transaction.CommitAsync();
            return result ?? new MenuChange(MenuChangeStatus.NotFound);
        }
        catch (SqlException exception) when (exception.Number == 1205)
        {
            return ConcurrentChange();
        }
        catch (DbUpdateException exception) when (exception.InnerException is SqlException { Number: 1205 or 2601 or 2627 })
        {
            return ConcurrentChange();
        }
    }

    private static void ApplyChoices(CategoryItem item, SaveMenuItemRequest request,
        IReadOnlyDictionary<int, OptionGroup> existingGroups)
    {
        var keptGroups = request.OptionGroups.Select(g => g.Id).ToHashSet();
        foreach (var group in existingGroups.Values)
            group.IsArchived = !keptGroups.Contains(group.Id);

        foreach (var input in request.OptionGroups)
        {
            var group = input.Id is int id ? existingGroups[id] : new OptionGroup();
            if (input.Id is null)
                item.OptionGroups.Add(group);
            group.Name = input.Name.Trim();
            group.IsRequired = input.IsRequired || input.MinSelect > 0;
            group.MinSelect = group.IsRequired ? Math.Max(1, input.MinSelect) : 0;
            group.MaxSelect = input.MaxSelect;

            var existingOptions = group.Options.ToDictionary(o => o.Id);
            var keptOptions = input.Options.Select(o => o.Id).ToHashSet();
            foreach (var option in existingOptions.Values)
                option.IsArchived = !keptOptions.Contains(option.Id);

            foreach (var choice in input.Options)
            {
                var option = choice.Id is int optionId ? existingOptions[optionId] : new Option();
                if (choice.Id is null)
                    group.Options.Add(option);
                option.Name = choice.Name.Trim();
                option.PriceModifier = choice.PriceModifier;
            }
        }

        var existingAddons = item.Addons.ToDictionary(a => a.Id);
        var keptAddons = request.Addons.Select(a => a.Id).ToHashSet();
        foreach (var addon in existingAddons.Values)
            addon.IsArchived = !keptAddons.Contains(addon.Id);

        foreach (var input in request.Addons)
        {
            var addon = input.Id is int id ? existingAddons[id] : new Addon();
            if (input.Id is null)
                item.Addons.Add(addon);
            addon.Name = input.Name.Trim();
            addon.PriceModifier = input.PriceModifier;
        }
    }

    private static bool MatchesExistingIds(IEnumerable<int?> requestedIds, IEnumerable<int> existingIds)
    {
        var seen = new HashSet<int>();
        var allowed = existingIds.ToHashSet();
        return requestedIds.All(id => id is null || (allowed.Contains(id.Value) && seen.Add(id.Value)));
    }

    private static string? CleanOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static MenuChange Saved(int id) => new(MenuChangeStatus.Saved, id);
    private static MenuChange InvalidChoices() => new(MenuChangeStatus.Invalid,
        Message: "Seçenek veya ekstra kaydı bu ürüne ait değil ya da birden fazla kez gönderildi.");
    private static MenuChange ConcurrentChange() => new(MenuChangeStatus.Conflict,
        Message: "Menü aynı anda değiştirildi. Sayfayı yenileyip tekrar deneyin.");
}
