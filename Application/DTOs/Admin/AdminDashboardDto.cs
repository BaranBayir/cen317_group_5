namespace Application.DTOs.Admin;

public sealed class AdminDashboardDto
{
    public int TotalUsers { get; init; }
    public int TotalRestaurants { get; init; }
    public int TotalCouriers { get; init; }
    public int TotalOrders { get; init; }
    public int ActiveOrders { get; init; }
    public decimal DeliveredRevenue { get; init; }
}
