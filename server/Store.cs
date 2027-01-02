using System.Security.Cryptography;
using Microsoft.Data.Sqlite;

public sealed record SyncRecord(string Key, byte[] Data);
public sealed record ChangePage(List<SyncRecord> Records, string Cursor, bool More);
public sealed record Account(string Salt, int Iterations, string WrappedKey);
public sealed record Device(string Id, string Name, long CreatedAt, long LastSeenAt);

/// <summary>
/// 기기들이 올린 암호문을 순번과 함께 보관한다. 내용은 기기에서 암호화되어 오므로 서버는 읽지 못하고, 합치는 일도 기기가 한다.
/// 올릴 때마다 순번(seq)과 무작위 표식(rev)을 하나씩 매긴다. 커서는 "seq.rev"이고, 표식이 맞지 않으면
/// 서버가 백업으로 되돌려졌거나 다른 서버로 바뀐 것이라 기기가 처음부터 다시 맞춘다.
/// </summary>
public sealed class Store
{
    const string Start = "0";
    const int PageRecords = 1000;
    const int PageBytes = 8 * 1024 * 1024;

    readonly string connectionString;
    /// <summary>쓰기를 한 줄로 세워 순번이 커밋 순서와 어긋나지 않게 한다.</summary>
    readonly Lock writing = new();
    TaskCompletionSource changed = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public Store(Settings settings)
    {
        Directory.CreateDirectory(settings.DataDir);
        connectionString = new SqliteConnectionStringBuilder { DataSource = settings.DatabasePath }.ToString();
        using var db = Open();
        // 올림이 끝났다고 답한 내용은 정전에도 남아야 하므로 synchronous는 FULL로 둔다(Open).
        Run(db, "PRAGMA journal_mode = WAL");
        Migrate(db);
    }

    static readonly string[] Migrations =
    [
        """
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
        CREATE TABLE devices (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash BLOB NOT NULL UNIQUE,
          created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
        CREATE TABLE pushes (seq INTEGER PRIMARY KEY, rev TEXT NOT NULL);
        CREATE TABLE records (key TEXT PRIMARY KEY, seq INTEGER NOT NULL, data BLOB NOT NULL);
        CREATE INDEX idx_records_seq ON records (seq);
        """,
    ];

    /// <summary>배열 끝에 더하기만 한다. 이미 나간 항목은 고치지 않는다.</summary>
    static void Migrate(SqliteConnection db)
    {
        var done = Convert.ToInt32(Scalar(db, "PRAGMA user_version"));
        if (done > Migrations.Length) throw new InvalidOperationException("데이터가 이 서버보다 새 버전에서 만들어졌습니다. 서버를 업데이트하세요.");
        for (; done < Migrations.Length; done++)
        {
            using var tx = db.BeginTransaction();
            Run(db, Migrations[done]);
            Run(db, $"PRAGMA user_version = {done + 1}");
            tx.Commit();
        }
    }

    // 변경 --------------------------------------------------------------------

    /// <summary>커서 뒤의 변경. 커서가 이 서버의 기록과 맞지 않으면 null.</summary>
    public ChangePage? Read(string since)
    {
        using var db = Open();
        using var tx = db.BeginTransaction(deferred: true);
        if (SeqOf(db, since) is not { } from) return null;
        var records = new List<SyncRecord>();
        long last = from, bytes = 0;
        var more = false;
        using (var command = Command(db, "SELECT key, data, seq FROM records WHERE seq > $from ORDER BY seq", ("$from", from)))
        using (var reader = command.ExecuteReader())
        {
            while (reader.Read())
            {
                var seq = reader.GetInt64(2);
                // 한 번에 올린 것은 나누지 않는다.
                if (seq != last && (records.Count >= PageRecords || bytes >= PageBytes))
                {
                    more = true;
                    break;
                }
                last = seq;
                var record = new SyncRecord(reader.GetString(0), reader.GetFieldValue<byte[]>(1));
                bytes += record.Data.Length;
                records.Add(record);
            }
        }
        return new(records, more ? CursorAt(db, last) : Head(db), more);
    }

    /// <summary>since가 맨 끝일 때만 쓴다. 그 사이 다른 기기가 올렸으면 null이고, 기기는 먼저 받아서 합친 뒤 다시 올린다.</summary>
    public string? Write(string since, IReadOnlyList<SyncRecord> records)
    {
        string cursor;
        lock (writing)
        {
            using var db = Open();
            using var tx = db.BeginTransaction();
            if (Head(db) != since) return null;
            var seq = SeqOf(db, since)!.Value + 1;
            Run(db, "INSERT INTO pushes (seq, rev) VALUES ($seq, $rev)", ("$seq", seq), ("$rev", RandomNumberGenerator.GetHexString(16, true)));
            foreach (var record in records)
            {
                Run(db, "INSERT INTO records (key, seq, data) VALUES ($key, $seq, $data) ON CONFLICT (key) DO UPDATE SET seq = excluded.seq, data = excluded.data",
                    ("$key", record.Key), ("$seq", seq), ("$data", record.Data));
            }
            cursor = Head(db);
            tx.Commit();
        }
        Interlocked.Exchange(ref changed, new(TaskCreationOptions.RunContinuationsAsynchronously)).SetResult();
        return cursor;
    }

    /// <summary>since가 맨 끝일 때만 한다. 하는 동안에는 다른 기기의 변경을 받지 않는다.</summary>
    public bool IfUnchanged(string since, Action action)
    {
        lock (writing)
        {
            using var db = Open();
            if (Head(db) != since) return false;
            action();
            return true;
        }
    }

    /// <summary>다음 변경이 올 때 끝난다. 읽기 전에 받아 두어야 그 사이의 변경을 놓치지 않는다.</summary>
    public Task NextChange() => Volatile.Read(ref changed).Task;

    static string Head(SqliteConnection db) =>
        Scalar(db, "SELECT seq || '.' || rev FROM pushes ORDER BY seq DESC LIMIT 1") as string ?? Start;

    static string CursorAt(SqliteConnection db, long seq) =>
        (string)Scalar(db, "SELECT seq || '.' || rev FROM pushes WHERE seq = $seq", ("$seq", seq))!;

    static long? SeqOf(SqliteConnection db, string cursor) =>
        cursor == Start ? 0 : (long?)Scalar(db, "SELECT seq FROM pushes WHERE seq = $seq AND rev = $rev",
            ("$seq", long.TryParse(cursor.Split('.')[0], out var seq) ? seq : -1), ("$rev", cursor[(cursor.IndexOf('.') + 1)..]));

    // 계정과 기기 --------------------------------------------------------------

    public Account? GetAccount()
    {
        using var db = Open();
        return Meta(db, "salt") is { } salt ? new(salt, int.Parse(Meta(db, "iterations")!), Meta(db, "wrapped_key")!) : null;
    }

    /// <summary>처음 설정할 때 한 번 쓰는 코드. 서버 기록에 나오므로 서버 주인만 안다.</summary>
    public string SetupCode()
    {
        lock (writing)
        {
            using var db = Open();
            if (Meta(db, "setup_code") is { } code) return code;
            code = RandomNumberGenerator.GetString("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 12);
            SetMeta(db, "setup_code", code);
            return code;
        }
    }

    public bool CreateAccount(string setupCode, Account account, string authKey)
    {
        lock (writing)
        {
            using var db = Open();
            using var tx = db.BeginTransaction();
            if (Meta(db, "salt") is not null || Meta(db, "setup_code") is not { } code || !Same(Hash(code), Hash(setupCode))) return false;
            SaveAccount(db, account, authKey);
            Run(db, "DELETE FROM meta WHERE key = 'setup_code'");
            tx.Commit();
            return true;
        }
    }

    public void ReplaceAccount(Account account, string authKey)
    {
        lock (writing)
        {
            using var db = Open();
            using var tx = db.BeginTransaction();
            SaveAccount(db, account, authKey);
            tx.Commit();
        }
    }

    static void SaveAccount(SqliteConnection db, Account account, string authKey)
    {
        SetMeta(db, "salt", account.Salt);
        SetMeta(db, "iterations", account.Iterations.ToString());
        SetMeta(db, "wrapped_key", account.WrappedKey);
        // authKey는 기기가 암호를 60만 번 늘려 만든 256비트 값이라 한 번만 해시해도 된다.
        SetMeta(db, "auth_hash", Convert.ToBase64String(Hash(authKey)));
    }

    public bool CheckAuthKey(string authKey)
    {
        using var db = Open();
        return Meta(db, "auth_hash") is { } hash && Same(Convert.FromBase64String(hash), Hash(authKey));
    }

    public (string Id, string Token) AddDevice(string name)
    {
        var (id, token) = (Guid.NewGuid().ToString(), Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)));
        lock (writing)
        {
            using var db = Open();
            Run(db, "INSERT INTO devices VALUES ($id, $name, $hash, $now, $now)", ("$id", id), ("$name", name), ("$hash", Hash(token)), ("$now", Now()));
        }
        return (id, token);
    }

    public string? DeviceOf(string token)
    {
        using var db = Open();
        string id;
        using (var command = Command(db, "SELECT id, last_seen_at FROM devices WHERE token_hash = $hash", ("$hash", Hash(token))))
        using (var reader = command.ExecuteReader())
        {
            if (!reader.Read()) return null;
            id = reader.GetString(0);
            if (Now() - reader.GetInt64(1) < 60_000) return id;
        }
        lock (writing) Run(db, "UPDATE devices SET last_seen_at = $now WHERE id = $id", ("$now", Now()), ("$id", id));
        return id;
    }

    public List<Device> Devices()
    {
        using var db = Open();
        using var command = Command(db, "SELECT id, name, created_at, last_seen_at FROM devices ORDER BY created_at");
        using var reader = command.ExecuteReader();
        var devices = new List<Device>();
        while (reader.Read()) devices.Add(new(reader.GetString(0), reader.GetString(1), reader.GetInt64(2), reader.GetInt64(3)));
        return devices;
    }

    public void RemoveDevice(string id)
    {
        lock (writing)
        {
            using var db = Open();
            Run(db, "DELETE FROM devices WHERE id = $id", ("$id", id));
        }
    }

    // 백업 --------------------------------------------------------------------

    /// <summary>쓰는 중에도 앞뒤가 맞는 사본을 만든다.</summary>
    public void CopyTo(string path)
    {
        using var db = Open();
        Run(db, "VACUUM INTO $path", ("$path", path));
    }

    /// <summary>서버가 멈춰 있을 때 DB의 모양을 바꾸지 않고 그대로 옮긴다.</summary>
    public static void Copy(string from, string to)
    {
        using var db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = from, Mode = SqliteOpenMode.ReadWrite, Pooling = false }.ToString());
        db.Open();
        Run(db, "VACUUM INTO $path", ("$path", to));
    }

    public static bool IsHealthy(string path)
    {
        using var db = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = path, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString());
        db.Open();
        return Scalar(db, "PRAGMA integrity_check") as string == "ok" && Scalar(db, "SELECT count(*) FROM sqlite_master WHERE name = 'records'") is 1L;
    }

    // 도구 --------------------------------------------------------------------

    static long Now() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    static byte[] Hash(string text) => SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(text));
    static bool Same(byte[] a, byte[] b) => CryptographicOperations.FixedTimeEquals(a, b);

    static string? Meta(SqliteConnection db, string key) => Scalar(db, "SELECT value FROM meta WHERE key = $key", ("$key", key)) as string;
    static void SetMeta(SqliteConnection db, string key, string value) =>
        Run(db, "INSERT INTO meta VALUES ($key, $value) ON CONFLICT (key) DO UPDATE SET value = excluded.value", ("$key", key), ("$value", value));

    SqliteConnection Open()
    {
        var db = new SqliteConnection(connectionString);
        db.Open();
        Run(db, "PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000");
        return db;
    }

    static SqliteCommand Command(SqliteConnection db, string sql, params (string Name, object Value)[] parameters)
    {
        var command = db.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in parameters) command.Parameters.AddWithValue(name, value);
        return command;
    }
    static void Run(SqliteConnection db, string sql, params (string, object)[] parameters)
    {
        using var command = Command(db, sql, parameters);
        command.ExecuteNonQuery();
    }
    static object? Scalar(SqliteConnection db, string sql, params (string, object)[] parameters)
    {
        using var command = Command(db, sql, parameters);
        return command.ExecuteScalar();
    }
}
