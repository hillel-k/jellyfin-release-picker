using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>
/// Watches Radarr and Sonarr for downloads that failed or are import-blocked, blocklists the broken release,
/// and sends the next best release automatically. Only items requested through this plugin, a few tries each.
/// </summary>
internal sealed class RetryWorker : BackgroundService
{
    // Radarr/Sonarr may start its own re-download after a failure; give it a moment before taking over.
    private static readonly TimeSpan Grace = TimeSpan.FromSeconds(90);

    private readonly ILogger<RetryWorker> _log;
    private readonly string _cursorFile;
    private readonly string _sonarrCursorFile;
    private readonly Dictionary<(bool IsSonarr, int Id), int> _attempts = new();

    public RetryWorker(ILogger<RetryWorker> log, IApplicationPaths paths)
    {
        _log = log;
        _cursorFile = Path.Combine(paths.DataPath, "release-picker-retry-cursor.txt");
        _sonarrCursorFile = Path.Combine(paths.DataPath, "release-picker-sonarr-retry-cursor.txt");
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Tick();
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception e) when (e is ReleasePickerController.RadarrException or HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException or IOException)
            {
                // Radarr/Sonarr is down or answered oddly. The same failures are looked at again next time.
                _log.LogDebug("Automatic retry waits: {Message}", e.Message);
            }
            catch (Exception e)
            {
                _log.LogWarning(e, "Automatic retry hit an unexpected error");
            }

            await Task.Delay(TimeSpan.FromSeconds(60), stoppingToken);
        }
    }

    private static long Id(JsonNode record) => (long)Ranking.Num(record["id"]);

    private async Task Tick()
    {
        if (Plugin.Instance?.Configuration is not { } config || !config.AutoRetry)
        {
            return;
        }

        if (!string.IsNullOrWhiteSpace(config.RadarrUrl) && !string.IsNullOrWhiteSpace(config.ApiKey))
        {
            await TickApp(false, config, _cursorFile);
        }

        if (!string.IsNullOrWhiteSpace(config.SonarrUrl) && !string.IsNullOrWhiteSpace(config.SonarrApiKey))
        {
            await TickApp(true, config, _sonarrCursorFile);
        }
    }

    private async Task TickApp(bool isSonarr, PluginConfiguration config, string cursorFile)
    {
        var history = await ReleasePickerController.RecentHistory(isSonarr);
        if (!long.TryParse(File.Exists(cursorFile) ? File.ReadAllText(cursorFile).Trim() : string.Empty, out var cursor))
        {
            // First run: failures from before this feature existed are not ours to retry.
            File.WriteAllText(cursorFile, history.Select(Id).DefaultIfEmpty(0).Max().ToString());
            return;
        }

        var tag = await ReleasePickerController.TagId(isSonarr);
        if (tag is null)
        {
            return;
        }

        var idKey = isSonarr ? "seriesId" : "movieId";
        var failures = history
            .Where(r => Ranking.Text(r["eventType"]) == "downloadFailed" && Id(r) > cursor)
            .OrderBy(Id);
        foreach (var failure in failures)
        {
            if (!DateTimeOffset.TryParse(Ranking.Text(failure["date"]), out var when))
            {
                File.WriteAllText(cursorFile, Id(failure).ToString());
                continue;
            }

            if (DateTimeOffset.UtcNow - when < Grace)
            {
                break;
            }

            var season = (int)Ranking.Num(failure["data"]?["seasonNumber"]);
            await Handle(isSonarr, (int)Ranking.Num(failure[idKey]), tag.Value, config, season);
            File.WriteAllText(cursorFile, Id(failure).ToString());
        }

        // Also rescue stuck importBlocked queue items (e.g. "Episode not found" or sample-only downloads).
        var queue = await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Get, "queue/details") as JsonArray;
        if (queue is null)
        {
            return;
        }

        foreach (var q in queue)
        {
            if (q is null || Ranking.Text(q["trackedDownloadState"]) != "importBlocked")
            {
                continue;
            }

            if (!DateTimeOffset.TryParse(Ranking.Text(q["added"]), out var addedAt) || DateTimeOffset.UtcNow - addedAt < Grace)
            {
                continue;
            }

            var itemId = (int)Ranking.Num(q[idKey]);
            var queueId = (int)Ranking.Num(q["id"]);
            if (itemId <= 0 || queueId <= 0)
            {
                continue;
            }

            var key = (isSonarr, itemId);
            if (_attempts.GetValueOrDefault(key) >= config.MaxRetries)
            {
                continue;
            }

            var item = await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Get, $"{(isSonarr ? "series" : "movie")}/{itemId}");
            if (item is null || !(item["tags"] is JsonArray tags && tags.Any(t => (int)Ranking.Num(t) == tag.Value)))
            {
                continue;
            }

            await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Delete, $"queue/{queueId}?removeFromClient=true&blocklist=true&skipRedownload=true");
            var season = (int)Ranking.Num(q["seasonNumber"]);
            _log.LogInformation("Automatic retry removed import-blocked {Title} (queue {QueueId})", Ranking.Text(q["title"]), queueId);
            await Handle(isSonarr, itemId, tag.Value, config, season);
        }
    }

    private async Task Handle(bool isSonarr, int itemId, int tag, PluginConfiguration config, int seasonNumber = 0)
    {
        if (itemId <= 0)
        {
            return;
        }

        var key = (isSonarr, itemId);
        try
        {
            var endpoint = isSonarr ? $"series/{itemId}" : $"movie/{itemId}";
            var item = await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Get, endpoint);
            if (item is null || !(item["tags"] is JsonArray tags && tags.Any(t => (int)Ranking.Num(t) == tag)))
            {
                return;
            }

            if (!isSonarr && item["hasFile"] is JsonValue file && file.TryGetValue<bool>(out var has) && has)
            {
                _attempts.Remove(key);
                return;
            }

            var qParam = isSonarr ? $"seriesId={itemId}" : $"movieId={itemId}";
            if (await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Get, $"queue/details?{qParam}") is JsonArray { Count: > 0 })
            {
                return;
            }

            var used = _attempts.GetValueOrDefault(key);
            if (used >= config.MaxRetries)
            {
                _log.LogInformation("Automatic retry gave up on {Kind} {Id} after {Count} extra attempts", isSonarr ? "series" : "movie", itemId, used);
                return;
            }

            var relEndpoint = isSonarr
                ? (seasonNumber > 0 ? $"release?seriesId={itemId}&seasonNumber={seasonNumber}" : $"release?seriesId={itemId}")
                : $"release?movieId={itemId}";
            var releases = (await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Get, relEndpoint)) as JsonArray ?? new JsonArray();
            var pick = Ranking.Pick(releases, await ReleasePickerController.PastOutcomes(itemId, isSonarr), config);
            if (pick is null)
            {
                _log.LogInformation("Automatic retry found no safe release for {Kind} {Id}", isSonarr ? "series" : "movie", itemId);
                _attempts[key] = config.MaxRetries;
                return;
            }

            await ReleasePickerController.ArrCall(isSonarr, HttpMethod.Post, "release", new JsonObject
            {
                ["guid"] = Ranking.Text(pick["guid"]),
                ["indexerId"] = (int)Ranking.Num(pick["indexerId"])
            });
            _attempts[key] = used + 1;
            _log.LogInformation("Automatic retry sent {Title} for {Kind} {Id}", Ranking.Text(pick["title"]), isSonarr ? "series" : "movie", itemId);
        }
        catch (ReleasePickerController.RadarrException e)
        {
            // Radarr/Sonarr refused this one release (expired, gone). Count it and move on.
            _attempts[key] = _attempts.GetValueOrDefault(key) + 1;
            _log.LogWarning("Automatic retry could not grab for {Kind} {Id}: {Message}", isSonarr ? "series" : "movie", itemId, e.Message);
        }
    }
}
