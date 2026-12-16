using Application.DTOs.Admin;

using Application.DTOs.Promotions;

namespace Application.Interfaces;

public interface IAdminService
{
    Task<AdminDashboardDto> GetDashboardAsync();
    Task<CreatedPromotionDto?> CreatePromotionAsync(CreatePromotionRequest request);
}
