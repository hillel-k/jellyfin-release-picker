using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>Serializes queue checks and submissions within each Arr application.</summary>
internal static class DownloadCoordinator
{
    internal sealed record Result(string State, string? Title, DateTimeOffset Started)
    {
        internal JsonObject ToJson() => new()
        {
            ["ok"] = true,
            ["state"] = State,
            ["title"] = Title,
            ["startedAt"] = Started.ToString("o")
        };
    }

    internal sealed class GrabRefusedException(string message, int statusCode) : Exception(message)
    {
        internal bool Expired => statusCode is 404 or 410;
    }

    private sealed class Journal
    {
        public Dictionary<string, Result> Pending { get; set; } = new();
        public Dictionary<string, DateTimeOffset> Cancelled { get; set; } = new();
    }

    private static readonly SemaphoreSlim Radarr = new(1);
    private static readonly SemaphoreSlim Sonarr = new(1);

    internal static async Task<Result> Submit(bool sonarr, int mediaId, string guid, int indexerId,
        string? title, Func<bool>? reserve = null)
    {
        if (string.IsNullOrWhiteSpace(guid) || indexerId <= 0)
        {
            throw new ReleasePickerController.RadarrException("This release has no valid identifier. Refresh the release list.");
        }

        var gate = sonarr ? Sonarr : Radarr;
        var key = mediaId > 0 ? mediaId.ToString()
            : $"release:{indexerId}:{Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(guid)))}";
        await gate.WaitAsync();
        try
        {
            var journal = ReadJournal(sonarr);
            var now = DateTimeOffset.UtcNow;
            if (mediaId > 0)
            {
                var idKey = sonarr ? "seriesId" : "movieId";
                var queue = (await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, $"queue/details?{idKey}={mediaId}"))!.AsArray();
                var active = queue.FirstOrDefault(q => Ranking.Num(q?[idKey]) == mediaId);
                if (active is not null)
                {
                    return new Result("active", active["title"]?.ToString(), now);
                }

                if (journal.Pending.TryGetValue(key, out var pending) && !string.IsNullOrEmpty(pending.Title))
                {
                    var terminal = (await ReleasePickerController.RecentHistory(sonarr)).Any(r =>
                        Ranking.Num(r[idKey]) == mediaId
                        && Ranking.Text(r["eventType"]) is ("downloadFailed" or "downloadFolderImported" or "downloadIgnored")
                        && SameTitle(r["sourceTitle"]?.ToString(), pending.Title)
                        && DateTimeOffset.TryParse(Ranking.Text(r["date"]), out var date) && date >= pending.Started);
                    if (terminal)
                    {
                        journal.Pending.Remove(key);
                    }
                }
            }

            if (journal.Pending.TryGetValue(key, out var existing))
            {
                return existing with { State = existing.State == "uncertain" ? "uncertain" : "active" };
            }

            if (reserve is not null && !reserve())
            {
                return new Result("skipped", title, now);
            }

            var sent = new Result("sent", title, DateTimeOffset.UtcNow);
            // Reserve before writing to Arr. A restart during the POST must keep the duplicate hold.
            journal.Pending[key] = sent with { State = "uncertain" };
            SaveJournal(sonarr, journal);
            try
            {
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
                await ReleasePickerController.ArrCall(sonarr, HttpMethod.Post, "release", new JsonObject
                {
                    ["guid"] = guid,
                    ["indexerId"] = indexerId
                }, timeout.Token);
            }
            catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException
                || e is ReleasePickerController.RadarrException { StatusCode: >= 500 or 408 })
            {
                // A failed response can arrive after Arr has already sent the release to the client.
                sent = sent with { State = "uncertain" };
            }
            catch (ReleasePickerController.RadarrException e) when (e.StatusCode is 400 or 404 or 410 or 422)
            {
                journal.Pending.Remove(key);
                SaveJournal(sonarr, journal);
                throw new GrabRefusedException(e.Message, e.StatusCode.Value);
            }
            catch (ReleasePickerController.RadarrException)
            {
                journal.Pending.Remove(key);
                SaveJournal(sonarr, journal);
                throw;
            }

            journal.Pending[key] = sent;
            SaveJournal(sonarr, journal);
            return sent;
        }
        finally
        {
            gate.Release();
        }
    }

    internal static async Task Cancel(bool sonarr, int queueId, bool blocklist)
    {
        var gate = sonarr ? Sonarr : Radarr;
        await gate.WaitAsync();
        try
        {
            var queue = (await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, "queue/details"))!.AsArray();
            var job = queue.FirstOrDefault(q => Ranking.Num(q?["id"]) == queueId);
            var journal = ReadJournal(sonarr);
            var downloadId = Ranking.Text(job?["downloadId"]);
            if (!string.IsNullOrWhiteSpace(downloadId))
            {
                journal.Cancelled[downloadId.ToUpperInvariant()] = DateTimeOffset.UtcNow;
                SaveJournal(sonarr, journal);
            }

            var block = blocklist ? "true" : "false";
            await ReleasePickerController.ArrCall(sonarr, HttpMethod.Delete,
                $"queue/{queueId}?removeFromClient=true&blocklist={block}&skipRedownload=true");

            var key = ((int)Ranking.Num(job?[sonarr ? "seriesId" : "movieId"])).ToString();
            if (journal.Pending.TryGetValue(key, out var pending) && SameTitle(job?["title"]?.ToString(), pending.Title))
            {
                journal.Pending.Remove(key);
                SaveJournal(sonarr, journal);
            }
        }
        finally
        {
            gate.Release();
        }
    }

    internal static async Task Abandon(bool sonarr, int id)
    {
        var gate = sonarr ? Sonarr : Radarr;
        await gate.WaitAsync();
        try
        {
            if (ReadJournal(sonarr).Pending.ContainsKey(id.ToString()))
            {
                return;
            }

            var endpoint = $"{(sonarr ? "series" : "movie")}/{id}";
            var item = await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, endpoint);
            var hasFile = sonarr ? Ranking.Num(item?["statistics"]?["episodeFileCount"]) > 0
                : item?["hasFile"]?.GetValue<bool>() == true;
            var idKey = sonarr ? "seriesId" : "movieId";
            var queue = (await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, $"queue/details?{idKey}={id}"))!.AsArray();
            if (hasFile || queue.Any(q => Ranking.Num(q?[idKey]) == id)
                || (await ReleasePickerController.RecentHistory(sonarr)).Any(r => Ranking.Num(r[idKey]) == id
                    && Ranking.Text(r["eventType"]) is ("grabbed" or "downloadFolderImported")))
            {
                return;
            }

            await ReleasePickerController.ArrCall(sonarr, HttpMethod.Delete, $"{endpoint}?deleteFiles=false");
        }
        finally
        {
            gate.Release();
        }
    }

    internal static bool WasCancelled(bool sonarr, string downloadId)
    {
        // On disk, readers see the previous or the next complete journal.
        return ReadFile(JournalPath(sonarr)).Cancelled.TryGetValue(downloadId.ToUpperInvariant(), out var when)
            && DateTimeOffset.UtcNow - when < TimeSpan.FromDays(90);
    }

    private static string JournalPath(bool sonarr) =>
        Path.Combine(Plugin.Instance!.DataFolderPath, sonarr ? "sonarr-downloads.json" : "radarr-downloads.json");

    private static Journal ReadFile(string path) => File.Exists(path)
        ? JsonSerializer.Deserialize<Journal>(File.ReadAllText(path)) ?? throw new JsonException("Missing download journal.")
        : new Journal();

    private static Journal ReadJournal(bool sonarr)
    {
        var journal = ReadFile(JournalPath(sonarr));
        var now = DateTimeOffset.UtcNow;
        foreach (var old in journal.Pending.Where(p => now - p.Value.Started >=
            TimeSpan.FromMinutes(p.Value.State == "uncertain" ? 10 : 2)).Select(p => p.Key).ToList())
        {
            journal.Pending.Remove(old);
        }

        foreach (var old in journal.Cancelled.Where(p => now - p.Value >= TimeSpan.FromDays(90)).Select(p => p.Key).ToList())
        {
            journal.Cancelled.Remove(old);
        }

        return journal;
    }

    private static void SaveJournal(bool sonarr, Journal journal)
    {
        var path = JournalPath(sonarr);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(journal));
        File.Move(path + ".tmp", path, overwrite: true);
    }

    internal static bool SameTitle(string? left, string? right) =>
        !string.IsNullOrWhiteSpace(left) && ReleasePickerController.Normalize(left) == ReleasePickerController.Normalize(right);
}
