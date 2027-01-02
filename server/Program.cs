using System.Threading.RateLimiting;

var settings = Settings.FromEnvironment();

switch (args)
{
    case ["restore", var name]:
        return BackupService.Restore(settings, name);
    case ["snapshot", var name]:
        return BackupService.Snapshot(settings, name);
    case ["healthcheck"]:
        using (var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) })
            return (await http.GetAsync($"http://127.0.0.1:{settings.Port}/api/info")).IsSuccessStatusCode ? 0 : 1;
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.AddSimpleConsole(o => o.SingleLine = true).AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
builder.WebHost.UseUrls($"http://{settings.Host}:{settings.Port}");
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = Api.MaxAnonymousBytes);
builder.Services.AddSingleton(settings).AddSingleton<Store>().AddSingleton<FileStore>().AddHostedService<BackupService>();
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(settings.CorsOrigins).AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // 한 곳에서 계속 시도해도 다른 곳의 로그인을 막지 못하게 주소마다 먼저 세고, 여러 곳에서 나눠 시도하는 것은 전체로 막는다.
    // 이미 연결된 기기의 동기화는 세지 않는다.
    o.GlobalLimiter = PartitionedRateLimiter.CreateChained(
        LoginLimiter(Api.LoginsPerAddress, Api.ClientAddress),
        LoginLimiter(Api.LoginsInTotal, _ => ""));
});

var app = builder.Build();
app.UseCors();
app.UseRateLimiter();
app.UseDeviceCheck();
app.MapApi();

var store = app.Services.GetRequiredService<Store>();
app.Lifetime.ApplicationStarted.Register(() =>
{
    Console.WriteLine($"동기화 서버 {Api.Version}이 켜졌습니다. 포트 {settings.Port}, 데이터 {settings.DataDir}");
    if (store.GetAccount() is null)
        Console.WriteLine($"\n  처음 설정 코드: {store.SetupCode()}\n  앱의 동기화 창에서 이 서버 주소와 코드를 넣으세요.\n");
});
try
{
    app.Run();
    return 0;
}
catch (IOException e) when (e.InnerException is Microsoft.AspNetCore.Connections.AddressInUseException)
{
    Console.Error.WriteLine($"포트 {settings.Port}를 다른 프로그램이 쓰고 있습니다. PORT 환경 변수로 다른 번호를 정하세요.");
    return 1;
}

static PartitionedRateLimiter<HttpContext> LoginLimiter(int perMinute, Func<HttpContext, string> key) =>
    PartitionedRateLimiter.Create<HttpContext, string>(http => http.GetEndpoint()?.Metadata.GetMetadata<LoginAttempt>() is null
        ? RateLimitPartition.GetNoLimiter("")
        : RateLimitPartition.GetFixedWindowLimiter("login " + key(http), _ => new() { PermitLimit = perMinute, Window = TimeSpan.FromMinutes(1) }));
