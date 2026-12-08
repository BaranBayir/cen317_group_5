namespace Application.DTOs.Orders;

public enum OrderFailure
{
    NotFound,
    Conflict,
    Validation,
    Forbidden
}

public class OrderResult
{
    public bool Succeeded { get; init; }
    public OrderDto? Order { get; init; }
    public OrderFailure? Failure { get; init; }

    public IReadOnlyList<string> Errors { get; init; }
        = Array.Empty<string>();

    public static OrderResult Success(OrderDto order) => new()
    {
        Succeeded = true,
        Order = order
    };

    public static OrderResult Fail(
        OrderFailure failure,
        params string[] errors) => new()
        {
            Succeeded = false,
            Failure = failure,
            Errors = errors
        };
}
