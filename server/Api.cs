using System.Reflection;
using Microsoft.AspNetCore.Http.Features;

public sealed record SetupRequest(string SetupCode, string AuthKey, string Salt, int Iterations, string WrappedKey, string DeviceName);
public sealed record LoginRequest(string AuthKey, string DeviceName);
public sealed record PasswordRequest(string AuthKey, string Salt, int Iterations, string WrappedKey);
public sealed record PushRequest(string Since, List<SyncRecord> Records);

/// <summary>코드나 암호를 맞혀 볼 수 있는 요청. 횟수를 제한한다.</summary>
public sealed record LoginAttempt;
/// <summary>연결된 기기만 쓸 수 있는 요청.</summary>
public sealed record DeviceOnly;

/// <summary>앱과 주고받는 HTTP 약속. 이전 앱과 맞지 않게 바뀌면 Protocol을 올린다.</summary>
public static class Api
{
    public const int Protocol = 1;
    /// <summary>1분에 받는 로그인 수. 주소마다, 그리고 서버 전체로</summary>
    public const int LoginsPerAddress = 10, LoginsInTotal = 30;
    /// <summary>연결되지 않은 곳에서 보낼 수 있는 크기. 로그인에 필요한 만큼만 받는다.</summary>
    public const long MaxAnonymousBytes = 16 * 1024;
    const long MaxPushBytes = 32 * 1024 * 1024;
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
        }).WithMetadata(new LoginAttempt());

        app.MapPost("/api/login", (LoginRequest r, Store store) =>
        {
            if (!store.CheckAuthKey(r.AuthKey)) return Results.StatusCode(403);
            var (id, token) = store.AddDevice(CleanName(r.DeviceName));
            return Results.Ok(new { deviceId = id, token, wrappedKey = store.GetAccount()!.WrappedKey });
        }).WithMetadata(new LoginAttempt());

        var api = app.MapGroup("/api").WithMetadata(new DeviceOnly());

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

        // 기기가 더 쓰지 않는다고 확인한 파일. 그 뒤로 다른 기기가 올린 것이 있으면 지우지 않고 다시 확인하게 한다.
        api.MapDelete("/files/{id:guid}", (Guid id, string since, Store store, FileStore files) =>
            store.IfUnchanged(since, () => files.Delete(id)) ? Results.NoContent() : Results.Conflict());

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

    /// <summary>본문을 읽기 전에 기기를 확인한다. 모르는 곳에서 보낸 큰 본문에 메모리를 쓰지 않는다.</summary>
    public static void UseDeviceCheck(this WebApplication app) => app.Use(async (http, next) =>
    {
        if (http.GetEndpoint()?.Metadata.GetMetadata<DeviceOnly>() is not null)
        {
            if (DeviceOf(http) is not { } device)
            {
                http.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }
            http.Items["device"] = device;
            http.Features.Get<IHttpMaxRequestBodySizeFeature>()!.MaxRequestBodySize = MaxPushBytes;
        }
        await next(http);
    });

    /// <summary>요청을 보낸 곳. 프록시(Caddy, Tailscale)를 거치면 프록시가 본 주소를 쓴다. 꾸며 낼 수 있는 앞쪽 값은 믿지 않는다.</summary>
    public static string ClientAddress(HttpContext http) =>
        http.Request.Headers["X-Forwarded-For"].ToString().Split(',')[^1].Trim() is { Length: > 0 and < 50 } forwarded
            ? forwarded
            : http.Connection.RemoteIpAddress?.ToString() ?? "";

    static string? DeviceOf(HttpContext http) =>
        http.Request.Headers.Authorization.ToString() is var header && header.StartsWith("Bearer ", StringComparison.Ordinal)
            ? http.RequestServices.GetRequiredService<Store>().DeviceOf(header["Bearer ".Length..])
            : null;

    static bool Valid(string authKey, string salt, int iterations, string wrappedKey) =>
        authKey.Length is > 30 and < 200 && salt.Length is > 10 and < 200 && iterations is >= 100_000 and <= 10_000_000 && wrappedKey.Length is > 30 and < 500;

    static string CleanName(string name) => name.Trim() is { Length: > 0 } text ? text[..Math.Min(text.Length, 60)] : "이름 없는 기기";
}
