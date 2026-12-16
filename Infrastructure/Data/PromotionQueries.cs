using Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Data;

internal static class PromotionQueries
{
    public static IQueryable<Promotion> WithCode(this IQueryable<Promotion> promotions, string code) =>
        promotions.Where(p => p.Code != null &&
            EF.Functions.Collate(p.Code, "Latin1_General_100_CI_AS") == code);
}
