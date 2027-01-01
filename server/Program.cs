using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

var settings = Settings.FromEnvironment();

switch (args)
{
    case ["restore", var name]:
        return BackupService.Restore(settings, name);
    case ["healthcheck"]:
        using (var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) })
            return (await http.GetAsync($"http://127.0.0.1:{settings.Port}/api/info")).IsSuccessStatusCode ? 0 : 1;
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.AddSimpleConsole(o => o.SingleLine = true).AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
builder.WebHost.UseUrls($"http://{settings.Host}:{settings.Port}");
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = Api.MaxPushBytes);
builder.Services.AddSingleton(settings).AddSingleton<Store>().AddSingleton<FileStore>().AddHostedService<BackupService>();
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(settings.CorsOrigins).AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // 프록시 뒤에서는 접속 주소를 믿을 수 없어 서버 전체로 센다. 이미 연결된 기기는 영향을 받지 않는다.
    o.AddFixedWindowLimiter(Api.LoginLimit, w => (w.PermitLimit, w.Window, w.QueueProcessingOrder) = (20, TimeSpan.FromMinutes(1), QueueProcessingOrder.OldestFirst));
});

var app = builder.Build();
app.UseCors();
app.UseRateLimiter();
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
