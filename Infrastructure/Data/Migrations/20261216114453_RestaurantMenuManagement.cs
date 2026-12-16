using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class RestaurantMenuManagement : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ProductName",
                table: "OrderItems",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "OptionName",
                table: "OrderItemOptions",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "AddonName",
                table: "OrderItemAddons",
                type: "nvarchar(255)",
                maxLength: 255,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Options",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "OptionGroups",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "HasDemoCatalog",
                table: "Menus",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "CategoryItems",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Categories",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Addons",
                type: "bit",
                nullable: false,
                defaultValue: false);

            // Snapshot the names that existing orders showed before menus became editable.
            migrationBuilder.Sql("""
                EXEC(N'UPDATE line SET ProductName = product.Name
                       FROM dbo.OrderItems AS line
                       JOIN dbo.CategoryItems AS product ON product.Id = line.CategoryItemId;');
                EXEC(N'UPDATE line SET OptionName = choice.Name
                       FROM dbo.OrderItemOptions AS line
                       JOIN dbo.Options AS choice ON choice.Id = line.OptionId;');
                EXEC(N'UPDATE line SET AddonName = extra.Name
                       FROM dbo.OrderItemAddons AS line
                       JOIN dbo.Addons AS extra ON extra.Id = line.AddonId;');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ProductName",
                table: "OrderItems");

            migrationBuilder.DropColumn(
                name: "OptionName",
                table: "OrderItemOptions");

            migrationBuilder.DropColumn(
                name: "AddonName",
                table: "OrderItemAddons");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Options");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "OptionGroups");

            migrationBuilder.DropColumn(
                name: "HasDemoCatalog",
                table: "Menus");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "CategoryItems");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Categories");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Addons");
        }
    }
}
