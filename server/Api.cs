using System.Reflection;
using Microsoft.AspNetCore.Http.Features;

public sealed record SetupRequest(string SetupCode, string AuthKey, string Salt, int Iterations, string WrappedKey, string DeviceName);
public sealed record LoginRequest(string AuthKey, string DeviceName);
public sealed record PasswordRequest(string AuthKey, string Salt, int Iterations, string WrappedKey);
public sealed record PushRequest(string Since, List<SyncRecord> Records);

/// <summary>앱과 주고받는 HTTP 약속. 이전 앱과 맞지 않게 바뀌면 Protocol을 올린다.</summary>
public static class Api
{
    public const int Protocol = 1;
    public const string LoginLimit = "login";
    public const long MaxPushBytes = 32 * 1024 * 1024;
    const int MaxPushRecords = 1000;
    const int MaxWaitSeconds = 50;
    public static readonly string Version = Assembly.GetExecutingAssembly().GetName().Version!.ToString(3);

    public static void MapApi(this WebApplication app)
    {
        app.MapGet("/api/info", (Store store) =>
        {
            var account = store.GetAccount();
            return new { kind = "sync-server", now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), protocol = Protocol, version = Version, ready = account is not null, salt = account?.Salt, iterations = account?.Iterations };
        });

        app.MapPost("/api/setup", (SetupRequest r, Store store) =>
        {
            if (!Valid(r.AuthKey, r.Salt, r.Iterations, r.WrappedKey)) return Results.BadRequest();
            if (!store.CreateAccount(r.SetupCode.Trim().ToUpperInvariant(), new(r.Salt, r.Iterations, r.WrappedKey), r.AuthKey)) return Results.StatusCode(403);
            var (id, token) = store.AddDevice(CleanName(r.DeviceName));
            return Results.Ok(new { deviceId = id, token });
        }).RequireRateLimiting(LoginLimit);

        app.MapPost("/api/login", (LoginRequest r, Store store) =>
        {
            if (!store.CheckAuthKey(r.AuthKey)) return Results.StatusCode(403);
            var (id, token) = store.AddDevice(CleanName(r.DeviceName));
            return Results.Ok(new { deviceId = id, token, wrappedKey = store.GetAccount()!.WrappedKey });
        }).RequireRateLimiting(LoginLimit);

        var api = app.MapGroup("/api").AddEndpointFilter(async (context, next) =>
        {
            if (DeviceOf(context.HttpContext) is not { } device) return Results.Unauthorized();
            context.HttpContext.Items["device"] = device;
            return await next(context);
        });

        api.MapGet("/changes", async (string since, int? wait, Store store, HttpContext http) =>
        {
            var next = store.NextChange();
            var page = store.Read(since);
            if (page is { Records.Count: 0 } && wait > 0)
            {
                try
                {
                    await next.WaitAsync(TimeSpan.FromSeconds(Math.Min(wait.Value, MaxWaitSeconds)), http.RequestAborted);
                }
                catch (TimeoutException)
                {
                    return Results.Ok(page);
                }
                // 기다리는 동안 연결이 끊긴 기기에는 보내지 않는다.
                if (DeviceOf(http) is null) return Results.Unauthorized();
                page = store.Read(since);
            }
            return page is null ? Results.StatusCode(410) : Results.Ok(page);
        });

        api.MapPost("/changes", (PushRequest r, Store store) =>
        {
            if (r.Records.Count is 0 or > MaxPushRecords || r.Records.Any(x => x.Key.Length is 0 or > 200)) return Results.BadRequest();
            return store.Write(r.Since, r.Records) is { } cursor ? Results.Ok(new { cursor }) : Results.Conflict();
        });

        api.MapPut("/files/{id:guid}", async (Guid id, HttpContext http, FileStore files, Settings settings) =>
        {
            http.Features.Get<IHttpMaxRequestBodySizeFeature>()!.MaxRequestBodySize = settings.MaxFileBytes;
            if (files.Find(id) is null) await files.Save(id, http.Request.Body, http.RequestAborted);
            return Results.NoContent();
        });
        api.MapGet("/files/{id:guid}", (Guid id, FileStore files) =>
            files.Find(id) is { } path ? Results.File(path, "application/octet-stream") : Results.NotFound());
        api.MapMethods("/files/{id:guid}", ["HEAD"], (Guid id, FileStore files) => files.Find(id) is null ? Results.NotFound() : Results.Ok());

        api.MapGet("/devices", (Store store, HttpContext http) =>
            store.Devices().Select(d => new { d.Id, d.Name, d.CreatedAt, d.LastSeenAt, current = d.Id == (string)http.Items["device"]! }));
        api.MapDelete("/devices/{id}", (string id, Store store) => store.RemoveDevice(id));

        // 연결된 기기는 열쇠를 이미 가지고 있어, 예전 암호를 몰라도 새로 정할 수 있다.
        api.MapPut("/password", (PasswordRequest r, Store store) =>
        {
            if (!Valid(r.AuthKey, r.Salt, r.Iterations, r.WrappedKey)) return Results.BadRequest();
            store.ReplaceAccount(new(r.Salt, r.Iterations, r.WrappedKey), r.AuthKey);
            return Results.NoContent();
        });
    }

    static string? DeviceOf(HttpContext http) =>
        http.Request.Headers.Authorization.ToString() is var header && header.StartsWith("Bearer ", StringComparison.Ordinal)
            ? http.RequestServices.GetRequiredService<Store>().DeviceOf(header["Bearer ".Length..])
            : null;

    static bool Valid(string authKey, string salt, int iterations, string wrappedKey) =>
        authKey.Length is > 30 and < 200 && salt.Length is > 10 and < 200 && iterations is >= 100_000 and <= 10_000_000 && wrappedKey.Length is > 30 and < 500;

    static string CleanName(string name) => name.Trim() is { Length: > 0 } text ? text[..Math.Min(text.Length, 60)] : "이름 없는 기기";
}
