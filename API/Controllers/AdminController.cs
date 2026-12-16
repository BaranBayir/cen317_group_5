using Application.Interfaces;
using Application.DTOs.Promotions;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = RoleNames.Admin)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class AdminController(IAdminService adminService) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        var dashboard = await adminService.GetDashboardAsync();
        return Ok(dashboard);
    }

    [HttpPost("promotions")]
    public async Task<IActionResult> CreatePromotion(CreatePromotionRequest request)
    {
        var promotion = await adminService.CreatePromotionAsync(request);
        return promotion is null
            ? Problem(statusCode: StatusCodes.Status409Conflict, detail: "Bu promosyon kodu zaten kullanılıyor.")
            : StatusCode(StatusCodes.Status201Created, promotion);
    }
}
