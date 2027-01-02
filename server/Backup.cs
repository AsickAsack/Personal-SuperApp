/// <summary>
/// 하루에 한 번 DB 사본을 backup 폴더에 만들고 최근 7개만 둔다. 서버 밖으로 옮기는 일은 compose의 backup 구성이 맡는다.
/// 첨부 파일은 바뀌지 않으므로 사본을 만들지 않고 files 폴더를 그대로 옮긴다.
/// </summary>
public sealed class BackupService(Store store, Settings settings, ILogger<BackupService> log) : BackgroundService
{
    const int Keep = 7;
    const int KeepUpdates = 3;

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(10));
        do
        {
            try
            {
                MakeToday();
            }
            catch (Exception e)
            {
                log.LogError(e, "백업 사본을 만들지 못했습니다. 잠시 뒤 다시 합니다.");
            }
        } while (await timer.WaitForNextTickAsync(stop));
    }

    void MakeToday()
    {
        var path = Path.Combine(settings.BackupDir, $"sync-{DateTime.UtcNow:yyyyMMdd}.db");
        if (File.Exists(path) || store.GetAccount() is null) return;
        Directory.CreateDirectory(settings.BackupDir);
        File.Delete(path + ".part");
        store.CopyTo(path + ".part");
        File.Move(path + ".part", path);
        foreach (var old in Directory.GetFiles(settings.BackupDir, "sync-*.db").OrderDescending().Skip(Keep)) File.Delete(old);
        log.LogInformation("백업 사본을 만들었습니다: {Path}", path);
    }

    /// <summary>
    /// 업데이트 직전의 사본을 만든다(update.sh). 새 버전의 이미지로 부르므로 Store를 열지 않는다. 열면 사본을 만들기 전에 DB가 새 모양으로 바뀐다.
    /// </summary>
    public static int Snapshot(Settings settings, string name)
    {
        var path = Path.Combine(settings.BackupDir, Path.GetFileName(name));
        Directory.CreateDirectory(settings.BackupDir);
        foreach (var part in Directory.GetFiles(settings.BackupDir, "before-update-*.part")) File.Delete(part);
        Store.Copy(settings.DatabasePath, path + ".part");
        if (!Store.IsHealthy(path + ".part"))
        {
            Console.Error.WriteLine("데이터베이스가 깨져 있어 사본을 만들지 않았습니다.");
            return 1;
        }
        File.Move(path + ".part", path);
        foreach (var old in Directory.GetFiles(settings.BackupDir, "before-update-*.db").OrderDescending().Skip(KeepUpdates)) File.Delete(old);
        return 0;
    }

    /// <summary>서버를 멈춘 상태에서 사본으로 되돌린다. 지금 DB는 before-restore-*.db로 남긴다.</summary>
    public static int Restore(Settings settings, string name)
    {
        var source = Path.Combine(settings.BackupDir, Path.GetFileName(name));
        if (!File.Exists(source))
        {
            Console.Error.WriteLine($"{source} 파일이 없습니다. 있는 사본:");
            if (Directory.Exists(settings.BackupDir))
                foreach (var file in Directory.GetFiles(settings.BackupDir, "*.db").Order()) Console.Error.WriteLine("  " + Path.GetFileName(file));
            return 1;
        }
        if (!Store.IsHealthy(source))
        {
            Console.Error.WriteLine("사본이 깨져 있어 되돌리지 않았습니다.");
            return 1;
        }
        var db = settings.DatabasePath;
        File.Copy(source, db + ".restoring", overwrite: true);
        if (File.Exists(db))
        {
            var kept = Path.Combine(settings.BackupDir, $"before-restore-{DateTime.UtcNow:yyyyMMddHHmmss}.db");
            Store.Copy(db, kept);
            Console.WriteLine($"되돌리기 전 내용: {Path.GetFileName(kept)}");
        }
        File.Delete(db + "-wal");
        File.Delete(db + "-shm");
        File.Move(db + ".restoring", db, overwrite: true);
        Console.WriteLine("되돌렸습니다. 서버를 켜면 연결된 기기들이 그 뒤의 변경을 다시 올립니다.");
        return 0;
    }
}
