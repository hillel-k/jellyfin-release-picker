using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>Recovers confirmed download failures for media tagged by Release Picker.</summary>
internal sealed class RetryWorker : BackgroundService
{
    private static readonly TimeSpan Grace = TimeSpan.FromSeconds(90);
    private static readonly ConcurrentDictionary<(bool Sonarr, long FailureId), (string Phase, DateTimeOffset At)> Progress = new();
    private readonly ILogger<RetryWorker> _log;
    private readonly string _dataPath;

    private sealed record Chain(int Used, string LastTitle, DateTimeOffset Updated);
    private sealed class State
    {
        public long Cursor { get; set; }
        public Dictionary<string, Chain> Chains { get; set; } = new();
        public Dictionary<string, DateTimeOffset> ProcessedJobs { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    }

    public RetryWorker(ILogger<RetryWorker> log, IApplicationPaths paths)
    {
        _log = log;
        _dataPath = paths.DataPath;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            if (Plugin.Instance?.Configuration is not { AutoRetry: true, MaxRetries: > 0 } config)
            {
                continue;
            }

            await TickApp(false, config);
            await TickApp(true, config);
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private static long Id(JsonNode record) => (long)Ranking.Num(record["id"]);

    internal static string Phase(bool sonarr, JsonNode failure, PluginConfiguration config, DateTimeOffset now)
    {
        if (!config.AutoRetry || config.MaxRetries <= 0 || Ranking.Text(failure["eventType"]) != "downloadFailed"
            || string.IsNullOrWhiteSpace(Ranking.Text(failure["downloadId"])))
        {
            return "manual";
        }

        if (Progress.TryGetValue((sonarr, Id(failure)), out var progress))
        {
            var limit = progress.Phase == "retryChecking" ? TimeSpan.FromMinutes(10) : TimeSpan.FromMinutes(5);
            return now - progress.At < limit ? progress.Phase : "manual";
        }

        return DateTimeOffset.TryParse(Ranking.Text(failure["date"]), out var when) && now - when < Grace + TimeSpan.FromMinutes(2)
            ? "retryWaiting" : "manual";
    }

    private async Task TickApp(bool sonarr, PluginConfiguration config)
    {
        if (string.IsNullOrWhiteSpace(sonarr ? config.SonarrUrl : config.RadarrUrl)
            || string.IsNullOrWhiteSpace(sonarr ? config.SonarrApiKey : config.ApiKey))
        {
            return;
        }

        try
        {
            foreach (var old in Progress.Where(p => DateTimeOffset.UtcNow - p.Value.At > TimeSpan.FromHours(1)))
            {
                Progress.TryRemove(old.Key, out _);
            }

            var name = sonarr ? "release-picker-sonarr-retry" : "release-picker-retry";
            var path = Path.Combine(_dataPath, name + "-state.json");
            var history = await ReleasePickerController.RecentHistory(sonarr);
            State state;
            if (File.Exists(path))
            {
                state = JsonSerializer.Deserialize<State>(File.ReadAllText(path))
                    ?? throw new JsonException("Missing retry state.");
            }
            else
            {
                var oldPath = Path.Combine(_dataPath, name + "-cursor.txt");
                state = new State
                {
                    Cursor = File.Exists(oldPath) && long.TryParse(File.ReadAllText(oldPath), out var cursor)
                        ? cursor : history.Select(Id).DefaultIfEmpty().Max()
                };
                Save(path, state);
            }

            var tag = await ReleasePickerController.TagId(sonarr);
            if (tag is null)
            {
                return;
            }

            // Sonarr can record one failed download against several episodes. Use its newest event once.
            var failures = history.Where(r => Id(r) > state.Cursor && Ranking.Text(r["eventType"]) == "downloadFailed")
                .Where(r => !string.IsNullOrWhiteSpace(Ranking.Text(r["downloadId"])))
                .GroupBy(r => Ranking.Text(r["downloadId"]), StringComparer.OrdinalIgnoreCase)
                .Select(group => group.MaxBy(Id)!)
                .OrderBy(Id);
            foreach (var failure in failures)
            {
                if (DateTimeOffset.TryParse(Ranking.Text(failure["date"]), out var when))
                {
                    if (DateTimeOffset.UtcNow - when < Grace)
                    {
                        break;
                    }

                    var job = Ranking.Text(failure["downloadId"]).ToUpperInvariant();
                    if (!state.ProcessedJobs.ContainsKey(job))
                    {
                        var progressKey = (sonarr, Id(failure));
                        Progress[progressKey] = ("retrySearching", DateTimeOffset.UtcNow);
                        try
                        {
                            var phase = await Recover(sonarr, config, tag.Value, history, failure, state, path, job);
                            Progress[progressKey] = (phase, DateTimeOffset.UtcNow);
                        }
                        catch (ReleasePickerController.RadarrException e) when (e.StatusCode == 404)
                        {
                            Progress[progressKey] = ("manual", DateTimeOffset.UtcNow);
                        }
                        catch
                        {
                            Progress[progressKey] = ("manual", DateTimeOffset.UtcNow);
                            throw;
                        }
                        state.ProcessedJobs[job] = DateTimeOffset.UtcNow;
                    }
                }

                state.Cursor = Id(failure);
                Save(path, state);
            }
        }
        catch (Exception e) when (e is ReleasePickerController.RadarrException or HttpRequestException
            or TaskCanceledException or JsonException or InvalidOperationException or IOException)
        {
            _log.LogWarning("Release recovery for {App} will resume on the next poll: {Message}", sonarr ? "Sonarr" : "Radarr", e.Message);
        }
    }

    private async Task<string> Recover(bool sonarr, PluginConfiguration config, int tag, List<JsonNode> history,
        JsonNode failure, State state, string path, string job)
    {
        var idKey = sonarr ? "seriesId" : "movieId";
        var id = (int)Ranking.Num(failure[idKey]);
        var failedTitle = Ranking.Text(failure["sourceTitle"]);
        if (id <= 0 || string.IsNullOrWhiteSpace(failedTitle) || DownloadCoordinator.WasCancelled(sonarr, job))
        {
            return "manual";
        }

        var mediaHistory = history.Where(r => Ranking.Num(r[idKey]) == id).ToList();
        var jobHistory = mediaHistory.Where(r => string.Equals(Ranking.Text(r["downloadId"]), job,
            StringComparison.OrdinalIgnoreCase)).ToList();
        var grabs = jobHistory.Where(r => Ranking.Text(r["eventType"]) == "grabbed" && Id(r) < Id(failure)).ToList();
        if (grabs.Count == 0 || mediaHistory.Any(r => Id(r) > Id(failure)
            && Ranking.Text(r["eventType"]) is ("grabbed" or "downloadFolderImported")))
        {
            return "manual";
        }

        var media = await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, $"{(sonarr ? "series" : "movie")}/{id}");
        if (media?["tags"] is not JsonArray tags || !tags.Any(t => Ranking.Num(t) == tag)
            || (!sonarr && media["hasFile"]?.GetValue<bool>() == true))
        {
            return "manual";
        }

        var season = 0;
        var seasonCount = 0;
        var episodeNumbers = new HashSet<int>();
        if (sonarr)
        {
            var episodeIds = grabs.Select(r => (int)Ranking.Num(r["episodeId"]))
                .Concat(jobHistory.Select(r => (int)Ranking.Num(r["episodeId"]))).Where(n => n > 0).ToHashSet();
            var episodes = (await ReleasePickerController.Sonarr(HttpMethod.Get, $"episode?seriesId={id}"))!.AsArray();
            var target = episodes.Where(e => episodeIds.Contains((int)Ranking.Num(e?["id"]))).ToList();
            var seasons = target.Select(e => (int)Ranking.Num(e?["seasonNumber"])).Distinct().ToList();
            if (target.Count == 0 || target.Count != episodeIds.Count || seasons.Count != 1 || seasons[0] <= 0
                || target.Any(e => e?["hasFile"]?.GetValue<bool>() == true))
            {
                return "manual";
            }

            season = seasons[0];
            seasonCount = episodes.Count(e => Ranking.Num(e?["seasonNumber"]) == season);
            episodeNumbers = target.Select(e => (int)Ranking.Num(e?["episodeNumber"])).ToHashSet();
            if (episodeNumbers.Contains(0))
            {
                return "manual";
            }
        }

        var key = sonarr ? $"{id}:{season}:{string.Join(",", episodeNumbers.Order())}" : id.ToString();
        state.Chains.TryGetValue(key, out var previous);
        var used = previous is not null && DownloadCoordinator.SameTitle(previous.LastTitle, failedTitle) ? previous.Used : 0;
        if (used >= config.MaxRetries)
        {
            return "retryLimit";
        }

        var endpoint = sonarr ? $"release?seriesId={id}&seasonNumber={season}" : $"release?movieId={id}";
        var releases = (await ReleasePickerController.ArrCall(sonarr, HttpMethod.Get, endpoint))!.AsArray();
        var candidates = new JsonArray();
        foreach (var release in releases.OfType<JsonObject>())
        {
            if (sonarr && !MatchesEpisodes(release, season, seasonCount, episodeNumbers))
            {
                continue;
            }

            var candidate = (JsonObject)release.DeepClone();
            if (sonarr && candidate["fullSeason"]?.GetValue<bool>() == true)
            {
                candidate["seasonEpisodeCount"] = seasonCount;
            }
            candidates.Add(candidate);
        }

        var outcomes = await ReleasePickerController.PastOutcomes(id, sonarr);
        outcomes.Failed.UnionWith(mediaHistory.Where(r => Ranking.Text(r["eventType"]) == "downloadFailed")
            .Select(r => ReleasePickerController.Normalize(Ranking.Text(r["sourceTitle"]))));
        while (used < config.MaxRetries && Ranking.Pick(candidates, outcomes, config) is JsonNode pick)
        {
            var title = Ranking.Text(pick["title"]);
            try
            {
                var result = await DownloadCoordinator.Submit(sonarr, id, Ranking.Text(pick["guid"]),
                    (int)Ranking.Num(pick["indexerId"]), title, () =>
                    {
                        if (DownloadCoordinator.WasCancelled(sonarr, job))
                        {
                            return false;
                        }

                        // Persist the reservation before sending, so a restart never replays this failure.
                        state.Chains[key] = new Chain(++used, title, DateTimeOffset.UtcNow);
                        state.Cursor = Id(failure);
                        state.ProcessedJobs[job] = DateTimeOffset.UtcNow;
                        Save(path, state);
                        return true;
                    });
                _log.LogInformation("Release recovery for {Id}: {State}", id, result.State);
                return result.State switch
                {
                    "sent" or "active" => "retrySubmitted",
                    "uncertain" => "retryChecking",
                    _ => "manual"
                };
            }
            catch (DownloadCoordinator.GrabRefusedException e)
            {
                state.Chains[key] = new Chain(used, failedTitle, DateTimeOffset.UtcNow);
                Save(path, state);
                _log.LogInformation("Replacement refused for {Id}: {Message}", id, e.Message);
                outcomes.Failed.Add(ReleasePickerController.Normalize(title));
                candidates.Remove(pick);
            }
        }

        return used >= config.MaxRetries ? "retryLimit" : "retryNoRelease";
    }

    private static bool MatchesEpisodes(JsonObject release, int season, int seasonCount, HashSet<int> episodes) =>
        Ranking.Num(release["seasonNumber"]) == season
        && (release["fullSeason"]?.GetValue<bool>() == true ? episodes.Count == seasonCount
            : release["episodeNumbers"] is JsonArray numbers && episodes.SetEquals(numbers.Select(n => (int)Ranking.Num(n))));

    private static void Save(string path, State state)
    {
        foreach (var expired in state.Chains.Where(c => DateTimeOffset.UtcNow - c.Value.Updated > TimeSpan.FromDays(90))
            .Select(c => c.Key).ToList())
        {
            state.Chains.Remove(expired);
        }

        foreach (var expired in state.ProcessedJobs.Where(j => DateTimeOffset.UtcNow - j.Value > TimeSpan.FromDays(90))
            .Select(j => j.Key).ToList())
        {
            state.ProcessedJobs.Remove(expired);
        }

        File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(state));
        File.Move(path + ".tmp", path, overwrite: true);
    }
}
