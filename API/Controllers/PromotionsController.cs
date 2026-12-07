using System.Security.Claims;
using Application.DTOs.Promotions;
using Application.Interfaces;
using Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("api/promotions")]
[Authorize(Roles = RoleNames.Customer)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class PromotionsController(IPromotionService promotionService) : ControllerBase
{
    [HttpPost("validate")]
    public async Task<IActionResult> Validate(
        [FromBody] PromotionValidationRequest request)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!int.TryParse(value, out var userId) || userId <= 0)
            return Unauthorized();

        var result = await promotionService.ValidateAsync(userId, request);

        return result.IsValid
            ? Ok(result)
            : BadRequest(result);
    }
}
