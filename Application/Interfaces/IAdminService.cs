using Application.DTOs.Admin;

namespace Application.Interfaces;

public interface IAdminService
{
    Task<AdminDashboardDto> GetDashboardAsync();
}
