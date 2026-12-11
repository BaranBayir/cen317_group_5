
using Domain.Entities;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Infrastructure.Data;

public static class SampleDataSeeder
{
    public static async Task SeedAsync(
        UserManager<ApplicationUser> userManager,
        AppDbContext dbContext,
        IConfiguration configuration)
    {
        await EnsureUserAsync(
            userManager,
            "demo.courier@example.test",
            "Demo",
            "Courier",
            RoleNames.Courier,
            configuration["DemoAccounts:CourierPassword"]);

        await EnsureCourierProfileAsync(userManager, dbContext);

        await EnsureUserAsync(
            userManager,
            "demo.admin@example.test",
            "Demo",
            "Admin",
            RoleNames.Admin,
            configuration["DemoAccounts:AdminPassword"]);
        await EnsureRestaurantAsync(
            userManager,
            dbContext,
            "demo.owner@example.test",
            "Demo",
            "Owner",
            "Demo Burger House",
            "Örnek adres, Adana",
            "0000000000",
            configuration["DemoAccounts:OwnerPassword"],
            new Menu
            {
                Categories = new List<Category>
                {
                    new Category
                    {
                        Name = "Burgerler",
                        CategoryItems = new List<CategoryItem>
                        {
                            new CategoryItem
                            {
                                Name = "Klasik Burger",
                                Price = 180m,
                                ProductDescription = "Klasik hamburger",
                                OptionGroups = new List<OptionGroup>
                                {
                                    new OptionGroup
                                    {
                                        Name = "Boyut",
                                        IsRequired = true,
                                        MinSelect = 1,
                                        MaxSelect = 1,
                                        Options = new List<Option>
                                        {
                                            new Option
                                            {
                                                Name = "Normal",
                                                PriceModifier = 0m
                                            },
                                            new Option
                                            {
                                                Name = "Büyük",
                                                PriceModifier = 35m
                                            }
                                        }
                                    }
                                },
                                Addons = new List<Addon>
                                {
                                    new Addon
                                    {
                                        Name = "Ekstra Peynir",
                                        PriceModifier = 20m
                                    },
                                    new Addon
                                    {
                                        Name = "Ekstra Köfte",
                                        PriceModifier = 65m
                                    }
                                }
                            },
                            new CategoryItem
                            {
                                Name = "Tavuk Burger",
                                Price = 155m,
                                ProductDescription = "Çıtır tavuk burger"
                            }
                        }
                    },
                    new Category
                    {
                        Name = "İçecekler",
                        CategoryItems = new List<CategoryItem>
                        {
                            new CategoryItem
                            {
                                Name = "Kola",
                                Price = 40m
                            },
                            new CategoryItem
                            {
                                Name = "Ayran",
                                Price = 25m
                            }
                        }
                    }
                }
            });

        await EnsureUserAsync(
            userManager,
            "demo.courier@example.test",
            "Demo",
            "Courier",
            RoleNames.Courier,
            configuration["DemoAccounts:CourierPassword"]);

        await EnsureUserAsync(
            userManager,
            "demo.admin@example.test",
            "Demo",
            "Admin",
            RoleNames.Admin,
            configuration["DemoAccounts:AdminPassword"]);
        await EnsureRestaurantAsync(
            userManager,
            dbContext,
            "demo.owner2@example.test",
            "Demo",
            "Owner Two",
            "Demo Pizza House",
            "Örnek adres, Adana",
            "0000000001",
            configuration["DemoAccounts:OwnerPassword"],
            new Menu
            {
                Categories = new List<Category>
                {
                    new Category
                    {
                        Name = "Pizzalar",
                        CategoryItems = new List<CategoryItem>
                        {
                            new CategoryItem
                            {
                                Name = "Margherita Pizza",
                                Price = 220m,
                                ProductDescription = "Domates sosu ve peynirli pizza"
                            }
                        }
                    }
                }
            });
        await DemoCatalogSeeder.SeedAsync(userManager, dbContext, configuration);
    }

    private static async Task EnsureRestaurantAsync(
        UserManager<ApplicationUser> userManager,
        AppDbContext dbContext,
        string ownerEmail,
        string firstName,
        string lastName,
        string restaurantName,
        string address,
        string phoneNumber,
        string? ownerPassword,
        Menu menu)
    {
        var owner = await userManager.FindByEmailAsync(ownerEmail);

        if (owner is null)
        {
            owner = new ApplicationUser
            {
                UserName = ownerEmail,
                Email = ownerEmail,
                FirstName = firstName,
                LastName = lastName
            };

            var createResult = await userManager.CreateAsync(owner);

            if (!createResult.Succeeded)
            {
                var errors = string.Join(
                    ", ",
                    createResult.Errors.Select(e => e.Description));

                throw new InvalidOperationException(
                    $"Demo owner could not be created: {errors}");
            }
        }

        if (!await userManager.IsInRoleAsync(
            owner, RoleNames.RestaurantOwner))
        {
            var roleResult = await userManager.AddToRoleAsync(
                owner, RoleNames.RestaurantOwner);

            if (!roleResult.Succeeded)
            {
                var errors = string.Join(
                    ", ",
                    roleResult.Errors.Select(e => e.Description));

                throw new InvalidOperationException(
                    $"Demo owner role could not be assigned: {errors}");
            }
        }

        if (!string.IsNullOrWhiteSpace(ownerPassword))
        {
            var resetToken = await userManager.GeneratePasswordResetTokenAsync(owner);
            var passwordResult = await userManager.ResetPasswordAsync(
                owner, resetToken, ownerPassword);

            if (!passwordResult.Succeeded)
            {
                var errors = string.Join(
                    ", ",
                    passwordResult.Errors.Select(e => e.Description));

                throw new InvalidOperationException(
                    $"Demo owner password could not be reset: {errors}");
            }

            await userManager.ResetAccessFailedCountAsync(owner);
            await userManager.SetLockoutEndDateAsync(owner, null);
        }
        var restaurantExists = await dbContext.Restaurants
            .AnyAsync(r => r.UserId == owner.Id);

        if (restaurantExists)
            return;

        dbContext.Restaurants.Add(new Restaurant
        {
            Name = restaurantName,
            UserId = owner.Id,
            Address = address,
            PhoneNumber = phoneNumber,
            Menu = menu
        });

        await dbContext.SaveChangesAsync();
    }

    private static async Task EnsureUserAsync(
        UserManager<ApplicationUser> userManager,
        string email,
        string firstName,
        string lastName,
        string roleName,
        string? password)
    {
        var user = await userManager.FindByEmailAsync(email);

        if (user is null)
        {
            if (string.IsNullOrWhiteSpace(password))
                throw new InvalidOperationException(
                    $"Password configuration is missing for {email}.");

            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                FirstName = firstName,
                LastName = lastName
            };

            var createResult = await userManager.CreateAsync(user, password);

            if (!createResult.Succeeded)
            {
                var errors = string.Join(
                    ", ",
                    createResult.Errors.Select(e => e.Description));

                throw new InvalidOperationException(
                    $"Demo user could not be created ({email}): {errors}");
            }
        }

        if (!await userManager.IsInRoleAsync(user, roleName))
        {
            var roleResult = await userManager.AddToRoleAsync(user, roleName);

            if (!roleResult.Succeeded)
            {
                var errors = string.Join(
                    ", ",
                    roleResult.Errors.Select(e => e.Description));

                throw new InvalidOperationException(
                    $"Role could not be assigned ({email}): {errors}");
            }
        }
    }
    private static async Task EnsureCourierProfileAsync(
        UserManager<ApplicationUser> userManager,
        AppDbContext dbContext)
    {
        var courierUser = await userManager.FindByEmailAsync(
            "demo.courier@example.test");

        if (courierUser is null)
            throw new InvalidOperationException(
                "Demo courier user was not found.");

        var courierExists = await dbContext.Couriers
            .AnyAsync(c => c.UserId == courierUser.Id);

        if (courierExists)
            return;

        dbContext.Couriers.Add(new Courier
        {
            UserId = courierUser.Id,
            IsAvailable = true
        });

        await dbContext.SaveChangesAsync();
    }
}
