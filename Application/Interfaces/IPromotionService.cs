using Application.DTOs.Promotions;

namespace Application.Interfaces;

public interface IPromotionService
{
    Task<PromotionValidationDto> ValidateAsync(
        int userId,
        PromotionValidationRequest request);
}
