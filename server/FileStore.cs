/// <summary>첨부 파일의 암호문을 디스크에 둔다. 한 번 올린 파일은 바뀌지 않고, 기기가 지우라고 할 때만 없어진다.</summary>
public sealed class FileStore(Settings settings)
{
    /// <summary>한 폴더에 파일이 너무 많이 쌓이지 않게 앞 두 글자로 나눈다.</summary>
    string PathOf(Guid id) => Path.Combine(settings.FilesDir, id.ToString()[..2], id.ToString());

    public string? Find(Guid id) => PathOf(id) is var path && File.Exists(path) ? path : null;

    public void Delete(Guid id)
    {
        if (Find(id) is { } path) File.Delete(path);
    }

    public async Task Save(Guid id, Stream body, CancellationToken cancel)
    {
        var path = PathOf(id);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        // 받다가 끊겨도 반쪽 파일이 남지 않게 한다.
        var part = $"{path}.{Guid.NewGuid():N}.part";
        try
        {
            await using (var file = File.Create(part))
            {
                await body.CopyToAsync(file, cancel);
                file.Flush(flushToDisk: true);
            }
            File.Move(part, path, overwrite: true);
        }
        finally
        {
            File.Delete(part);
        }
    }
}
