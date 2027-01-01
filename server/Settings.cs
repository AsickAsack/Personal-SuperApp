/// <summary>환경 변수로 받는 설정. 모두 기본값이 있어 아무것도 정하지 않아도 뜬다.</summary>
public sealed record Settings(string Host, int Port, string DataDir, long MaxFileBytes, string[] CorsOrigins)
{
    public static Settings FromEnvironment() => new(
        Get("HOST", "127.0.0.1"),
        int.Parse(Get("PORT", "8080")),
        Path.GetFullPath(Get("DATA_DIR", "data")),
        long.Parse(Get("MAX_FILE_MB", "64")) * 1024 * 1024,
        // 브라우저로 화면을 개발할 때만 쓴다. 설치한 앱은 CORS의 영향을 받지 않는다.
        Get("CORS_ORIGINS", "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));

    static string Get(string name, string fallback) =>
        Environment.GetEnvironmentVariable(name) is { Length: > 0 } value ? value : fallback;

    public string DatabasePath => Path.Combine(DataDir, "sync.db");
    public string FilesDir => Path.Combine(DataDir, "files");
    public string BackupDir => Path.Combine(DataDir, "backup");
}
