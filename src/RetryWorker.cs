using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>
/// Watches Radarr for downloads that failed and sends the next best release, so a dead Usenet post
/// does not wait for someone to open the picker. Only movies requested through this plugin, a few tries each.
/// </summary>
internal sealed class RetryWorker : BackgroundService
{
    // Radarr may start its own re-download after a failure; give it a moment before taking over.
    private static readonly TimeSpan Grace = TimeSpan.FromSeconds(90);

    private readonly ILogger<RetryWorker> _log;
    private readonly string _cursorFile;
    private readonly Dictionary<int, int> _attempts = new();

    public RetryWorker(ILogger<RetryWorker> log, IApplicationPaths paths)
    {
        _log = log;
        _cursorFile = Path.Combine(paths.DataPath, "release-picker-retry-cursor.txt");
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
                // Radarr is down or answered oddly. The same failures are looked at again next time.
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
        if (Plugin.Instance?.Configuration is not { } config
            || !config.AutoRetry || string.IsNullOrWhiteSpace(config.RadarrUrl) || string.IsNullOrWhiteSpace(config.ApiKey))
        {
            return;
        }

        var history = await ReleasePickerController.RecentHistory();
        if (!long.TryParse(File.Exists(_cursorFile) ? File.ReadAllText(_cursorFile).Trim() : string.Empty, out var cursor))
        {
            // First run: failures from before this feature existed are not ours to retry.
            File.WriteAllText(_cursorFile, history.Select(Id).DefaultIfEmpty(0).Max().ToString());
            return;
        }

        var tag = await ReleasePickerController.TagId();
        if (tag is null)
        {
            return;
        }

        var failures = history
            .Where(r => Ranking.Text(r["eventType"]) == "downloadFailed" && Id(r) > cursor)
            .OrderBy(Id);
        foreach (var failure in failures)
        {
            if (!DateTimeOffset.TryParse(Ranking.Text(failure["date"]), out var when))
            {
                File.WriteAllText(_cursorFile, Id(failure).ToString());
                continue;
            }

            if (DateTimeOffset.UtcNow - when < Grace)
            {
                break;
            }

            await Handle((int)Ranking.Num(failure["movieId"]), tag.Value, config);
            File.WriteAllText(_cursorFile, Id(failure).ToString());
        }
    }

    private async Task Handle(int movieId, int tag, PluginConfiguration config)
    {
        if (movieId <= 0)
        {
            return;
        }

        try
        {
            var movie = await ReleasePickerController.Radarr(HttpMethod.Get, $"movie/{movieId}");
            if (movie is null || !(movie["tags"] is JsonArray tags && tags.Any(t => (int)Ranking.Num(t) == tag)))
            {
                return;
            }

            if (movie["hasFile"] is JsonValue file && file.TryGetValue<bool>(out var has) && has)
            {
                _attempts.Remove(movieId);
                return;
            }

            if (await ReleasePickerController.Radarr(HttpMethod.Get, $"queue/details?movieId={movieId}") is JsonArray { Count: > 0 })
            {
                return;
            }

            var used = _attempts.GetValueOrDefault(movieId);
            if (used >= config.MaxRetries)
            {
                _log.LogInformation("Automatic retry gave up on movie {Id} after {Count} extra attempts", movieId, used);
                return;
            }

            var releases = (await ReleasePickerController.Radarr(HttpMethod.Get, $"release?movieId={movieId}")) as JsonArray ?? new JsonArray();
            var pick = Ranking.Pick(releases, await ReleasePickerController.PastOutcomes(movieId), config);
            if (pick is null)
            {
                _log.LogInformation("Automatic retry found no safe release for movie {Id}", movieId);
                _attempts[movieId] = config.MaxRetries;
                return;
            }

            await ReleasePickerController.Radarr(HttpMethod.Post, "release", new JsonObject
            {
                ["guid"] = Ranking.Text(pick["guid"]),
                ["indexerId"] = (int)Ranking.Num(pick["indexerId"])
            });
            _attempts[movieId] = used + 1;
            _log.LogInformation("Automatic retry sent {Title} for movie {Id}", Ranking.Text(pick["title"]), movieId);
        }
        catch (ReleasePickerController.RadarrException e)
        {
            // Radarr refused this one release (expired, gone). Count it and move on.
            _attempts[movieId] = _attempts.GetValueOrDefault(movieId) + 1;
            _log.LogWarning("Automatic retry could not grab for movie {Id}: {Message}", movieId, e.Message);
        }
    }
}
