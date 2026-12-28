using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.ReleasePicker;

public record AddRequest(int TmdbId);

public record ConnectionOptionsRequest(string Url, string? ApiKey, bool IsSeries = false);

public record AddSeriesRequest(int TvdbId);

public record GrabRequest(string Guid, int IndexerId, int MediaId = 0, string? Title = null);

public record AutoGrabRequest(int TmdbId = 0, int TvdbId = 0, bool IsSeries = false, int SeasonNumber = 1);

public record DismissRequest(int MovieId, bool IsSeries = false);

public record AbandonRequest(int Id, bool IsSeries, bool DeleteIfNew);

public record CancelRequest(int QueueId, bool Blocklist, bool IsSeries = false);

public record MarkFailedRequest(int HistoryId);

/// <summary>Admin-only proxy to Radarr. The API key never reaches these responses.</summary>
[ApiController]
[Route("ReleasePicker")]
[Authorize(Policy = Policies.RequiresElevation)]
public class ReleasePickerController : ControllerBase
{
    // Interactive search waits on every indexer, so allow longer than the 100 s default.
    private static readonly HttpClient Http = new(new SocketsHttpHandler { AllowAutoRedirect = false })
    {
        Timeout = TimeSpan.FromSeconds(180)
    };

    private static PluginConfiguration Config => Plugin.Instance!.Configuration;

    // The web client loads this before anyone signs in. It holds no data; every call it makes is admin-only.
    [HttpGet("search.js")]
    [AllowAnonymous]
    public ActionResult SearchScript()
    {
        Response.Headers.CacheControl = "no-cache";
        return File(
            typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.ReleasePicker.search.js")!,
            "text/javascript; charset=utf-8");
    }

    [HttpGet("Options")]
    public Task<ActionResult> Options() => Run(async () => new JsonObject
    {
        ["profiles"] = await Radarr(HttpMethod.Get, "qualityprofile"),
        ["rootFolders"] = await Radarr(HttpMethod.Get, "rootfolder")
    });

    [HttpGet("SonarrOptions")]
    public Task<ActionResult> SonarrOptions() => Run(async () => new JsonObject
    {
        ["profiles"] = await Sonarr(HttpMethod.Get, "qualityprofile"),
        ["rootFolders"] = await Sonarr(HttpMethod.Get, "rootfolder")
    });

    [HttpPost("ConnectionOptions")]
    public Task<ActionResult> ConnectionOptions([FromBody] ConnectionOptionsRequest request) => Run(async () =>
    {
        var url = request.Url.Trim().TrimEnd('/');
        var savedUrl = (request.IsSeries ? Config.SonarrUrl : Config.RadarrUrl).Trim().TrimEnd('/');
        var key = request.ApiKey?.Trim();
        if (string.IsNullOrEmpty(key) && string.Equals(url, savedUrl, StringComparison.Ordinal))
        {
            key = request.IsSeries ? Config.SonarrApiKey : Config.ApiKey;
        }

        return new JsonObject
        {
            ["profiles"] = await ArrCallAt(request.IsSeries, url, key, HttpMethod.Get, "qualityprofile"),
            ["rootFolders"] = await ArrCallAt(request.IsSeries, url, key, HttpMethod.Get, "rootfolder")
        };
    });

    private static bool HasSonarr =>
        !string.IsNullOrWhiteSpace(Config.SonarrUrl) && !string.IsNullOrWhiteSpace(Config.SonarrApiKey);

    [HttpGet("Preferences")]
    public ActionResult Preferences() => Ok(new
    {
        version = typeof(Plugin).Assembly.GetName().Version?.ToString(3),
        retentionDays = Math.Max(0, Config.RetentionDays),
        minSeeders = Math.Max(0, Config.MinSeeders),
        preferUsenet = Config.PreferUsenet,
        preferFresh = Config.PreferFresh,
        sonarrConfigured = HasSonarr
    });

    [HttpGet("Search")]
    public Task<ActionResult> Search([FromQuery] string? term, [FromQuery] string? q, [FromQuery] string? query)
    {
        // "term" is the documented parameter; "q" and "query" are accepted as aliases.
        var text = term ?? q ?? query;
        return string.IsNullOrWhiteSpace(text)
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Give a movie title in ?term=" }))
            : Run(async () => SlimLookup((await Radarr(HttpMethod.Get, "movie/lookup?term=" + Uri.EscapeDataString(text)))?.AsArray(), false));
    }

    [HttpGet("SeriesSearch")]
    public Task<ActionResult> SeriesSearch([FromQuery] string? term, [FromQuery] string? q, [FromQuery] string? query)
    {
        var text = term ?? q ?? query;
        if (string.IsNullOrWhiteSpace(text))
        {
            return Task.FromResult<ActionResult>(BadRequest(new { error = "Give a series title in ?term=" }));
        }

        return !HasSonarr
            ? Task.FromResult<ActionResult>(Content("[]", "application/json"))
            : Run(async () => SlimLookup((await Sonarr(HttpMethod.Get, "series/lookup?term=" + Uri.EscapeDataString(text)))?.AsArray(), true));
    }

    private static JsonArray SlimLookup(JsonArray? items, bool isSeries)
    {
        var result = new JsonArray();
        if (items is null)
        {
            return result;
        }

        foreach (var item in items)
        {
            if (item is null)
            {
                continue;
            }

            var poster = item["remotePoster"]?.ToString() ?? WebPoster(item);
            var slim = new JsonObject
            {
                ["title"] = item["title"]?.DeepClone(),
                ["year"] = item["year"]?.DeepClone(),
                ["remotePoster"] = poster is not null ? JsonValue.Create(poster) : null,
                ["overview"] = item["overview"]?.DeepClone()
            };
            if (isSeries)
            {
                slim["id"] = item["id"]?.DeepClone();
                slim["tvdbId"] = item["tvdbId"]?.DeepClone();
                if (item["seasons"] is JsonArray seasons)
                {
                    var slimSeasons = new JsonArray();
                    foreach (var s in seasons)
                    {
                        if (s?["seasonNumber"] is JsonNode sn)
                        {
                            slimSeasons.Add(new JsonObject { ["seasonNumber"] = sn.DeepClone() });
                        }
                    }
                    slim["seasons"] = slimSeasons;
                }
            }
            else
            {
                slim["tmdbId"] = item["tmdbId"]?.DeepClone();
                slim["hasFile"] = item["hasFile"]?.DeepClone();
            }

            result.Add(slim);
        }

        return result;
    }

    [HttpPost("Movies")]
    public Task<ActionResult> Add([FromBody] AddRequest request) =>
        request.TmdbId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid TMDB id." }))
            : Run(async () => (JsonNode?)await EnsureMovie(request.TmdbId));

    private static async Task<JsonObject> EnsureMovie(int tmdbId)
    {
        var existing = (await Radarr(HttpMethod.Get, $"movie?tmdbId={tmdbId}"))?.AsArray();
        if (existing is { Count: > 0 })
        {
            var id = existing[0]!["id"]!.GetValue<int>();
            await Radarr(HttpMethod.Put, "movie/editor", new JsonObject
            {
                ["movieIds"] = new JsonArray(id),
                ["tags"] = new JsonArray(await TagId() ?? await CreateTag()),
                ["applyTags"] = "add"
            });
            return new JsonObject { ["id"] = id, ["newlyAdded"] = false };
        }

        if (Config.QualityProfileId <= 0 || string.IsNullOrEmpty(Config.RootFolderPath))
        {
            throw new RadarrException("Choose a quality profile and root folder in the settings first.");
        }

        var movie = (await Radarr(HttpMethod.Get, $"movie/lookup/tmdb?tmdbId={tmdbId}"))!.AsObject();
        movie["qualityProfileId"] = Config.QualityProfileId;
        movie["rootFolderPath"] = Config.RootFolderPath;
        movie["minimumAvailability"] = "released";
        // Unmonitored and no search: Radarr must not grab anything the user did not pick.
        movie["monitored"] = false;
        movie["addOptions"] = new JsonObject { ["searchForMovie"] = false };
        movie["tags"] = new JsonArray(await TagId() ?? await CreateTag());
        var added = await Radarr(HttpMethod.Post, "movie", movie);
        return new JsonObject { ["id"] = added!["id"]!.GetValue<int>(), ["newlyAdded"] = true };
    }

    [HttpGet("Releases")]
    public Task<ActionResult> Releases([FromQuery] int movieId) => Run(async () =>
    {
        var releasesTask = Radarr(HttpMethod.Get, $"release?movieId={movieId}");
        var healthTask = PastOutcomes(movieId);
        await Task.WhenAll(releasesTask, healthTask);
        return SlimReleases(releasesTask.Result!.AsArray(), healthTask.Result);
    });

    [HttpPost("Series")]
    public Task<ActionResult> AddSeries([FromBody] AddSeriesRequest request) =>
        request.TvdbId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid TVDB id." }))
            : Run(async () => (JsonNode?)await EnsureSeries(request.TvdbId));

    private static async Task<JsonObject> EnsureSeries(int tvdbId)
    {
        var existing = (await Sonarr(HttpMethod.Get, $"series?tvdbId={tvdbId}"))?.AsArray();
        if (existing is { Count: > 0 })
        {
            var id = existing[0]!["id"]!.GetValue<int>();
            await Sonarr(HttpMethod.Put, "series/editor", new JsonObject
            {
                ["seriesIds"] = new JsonArray(id),
                ["tags"] = new JsonArray(await TagId(true) ?? await CreateTag(true)),
                ["applyTags"] = "add"
            });
            return new JsonObject
            {
                ["id"] = id,
                ["newlyAdded"] = false,
                ["seasons"] = existing[0]!["seasons"]?.DeepClone() ?? new JsonArray()
            };
        }

        if (Config.SonarrQualityProfileId <= 0 || string.IsNullOrEmpty(Config.SonarrRootFolderPath))
        {
            throw new RadarrException("Choose a Sonarr quality profile and root folder in the settings first.");
        }

        var lookup = (await Sonarr(HttpMethod.Get, $"series/lookup?term=tvdb:{tvdbId}"))!.AsArray();
        var series = lookup.FirstOrDefault()?.AsObject()
            ?? throw new RadarrException("Series not found in Sonarr.");
        series["qualityProfileId"] = Config.SonarrQualityProfileId;
        series["rootFolderPath"] = Config.SonarrRootFolderPath;
        series["seasonFolder"] = true;
        series["monitored"] = false;
        series["addOptions"] = new JsonObject
        {
            ["searchForMissingEpisodes"] = false,
            ["searchForCutoffUnmetEpisodes"] = false
        };
        series["tags"] = new JsonArray(await TagId(true) ?? await CreateTag(true));
        var added = await Sonarr(HttpMethod.Post, "series", series);
        return new JsonObject
        {
            ["id"] = added!["id"]!.GetValue<int>(),
            ["newlyAdded"] = true,
            ["seasons"] = added["seasons"]?.DeepClone() ?? new JsonArray()
        };
    }

    /// <summary>1-click: adds the movie or series, runs Ranking.Pick(), and grabs the #1 release immediately.</summary>
    [HttpPost("AutoGrab")]
    public Task<ActionResult> AutoGrab([FromBody] AutoGrabRequest request)
    {
        if (request.IsSeries ? request.TvdbId <= 0 : request.TmdbId <= 0)
        {
            return Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid media id." }));
        }

        if (request.IsSeries && request.SeasonNumber <= 0)
        {
            return Task.FromResult<ActionResult>(BadRequest(new { error = "Choose a season before using Download best." }));
        }

        return Run(async () =>
        {
            var ensured = request.IsSeries ? await EnsureSeries(request.TvdbId) : await EnsureMovie(request.TmdbId);
            var id = ensured["id"]!.GetValue<int>();
            JsonArray releases;
            Outcomes health;
            if (request.IsSeries)
            {
                var query = $"release?seriesId={id}&seasonNumber={request.SeasonNumber}";
                var seriesTask = Sonarr(HttpMethod.Get, $"series/{id}");
                var releasesTask = Sonarr(HttpMethod.Get, query);
                var healthTask = PastOutcomes(id, true);
                await Task.WhenAll(seriesTask, releasesTask, healthTask);
                health = healthTask.Result;
                var episodeCounts = new Dictionary<int, int>();
                if (seriesTask.Result?["seasons"] is JsonArray seasons)
                {
                    foreach (var s in seasons)
                    {
                        var num = (int)Ranking.Num(s?["seasonNumber"]);
                        var count = (int)Ranking.Num(s?["statistics"]?["totalEpisodeCount"]);
                        if (num > 0 && count > 0)
                        {
                            episodeCounts[num] = count;
                        }
                    }
                }
                releases = SlimReleases(releasesTask.Result!.AsArray(), health, episodeCounts);
                foreach (var partial in releases.Where(r => r?["fullSeason"]?.GetValue<bool>() != true
                    || Ranking.Num(r?["seasonNumber"]) != request.SeasonNumber).ToList())
                {
                    releases.Remove(partial);
                }
            }
            else
            {
                var releasesTask = Radarr(HttpMethod.Get, $"release?movieId={id}");
                var healthTask = PastOutcomes(id);
                await Task.WhenAll(releasesTask, healthTask);
                health = healthTask.Result;
                releases = SlimReleases(releasesTask.Result!.AsArray(), health);
            }

            string? refusal = null;
            for (var attempt = 0; attempt < 3 && Ranking.Pick(releases, health, Config) is JsonNode pick; attempt++)
            {
                try
                {
                    var result = await DownloadCoordinator.Submit(request.IsSeries, id, Ranking.Text(pick["guid"]),
                        (int)Ranking.Num(pick["indexerId"]), Ranking.Text(pick["title"]));
                    var response = result.ToJson();
                    response["id"] = id;
                    response["protocol"] = Ranking.Text(pick["protocol"]);
                    return response;
                }
                catch (DownloadCoordinator.GrabRefusedException e)
                {
                    // Arr refused this candidate before queuing it. Try the next eligible release.
                    refusal = e.Message;
                    health.Failed.Add(Normalize(Ranking.Text(pick["title"])));
                    releases.Remove(pick);
                }
            }

            var guidance = request.IsSeries
                ? "No eligible season pack could be sent. Open Choose release to review packs and individual episodes."
                : "No eligible release could be sent automatically. Open Choose release to review the available versions.";
            throw new RadarrException(refusal is null ? guidance : $"{guidance} {refusal}");
        });
    }

    [HttpGet("Seasons")]
    public Task<ActionResult> Seasons([FromQuery] int seriesId) =>
        seriesId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid series id." }))
            : Run(async () =>
    {
        var series = await Sonarr(HttpMethod.Get, $"series/{seriesId}");
        return series?["seasons"]?.DeepClone() ?? new JsonArray();
    });

    [HttpGet("SeriesReleases")]
    public Task<ActionResult> SeriesReleases([FromQuery] int seriesId, [FromQuery] int seasonNumber = -1) =>
        seriesId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid series id." }))
            : Run(async () =>
    {
        var query = seasonNumber >= 0
            ? $"release?seriesId={seriesId}&seasonNumber={seasonNumber}"
            : $"release?seriesId={seriesId}";
        var seriesTask = Sonarr(HttpMethod.Get, $"series/{seriesId}");
        var releasesTask = Sonarr(HttpMethod.Get, query);
        var healthTask = PastOutcomes(seriesId, true);
        await Task.WhenAll(seriesTask, releasesTask, healthTask);
        var episodeCounts = new Dictionary<int, int>();
        if (seriesTask.Result?["seasons"] is JsonArray seasons)
        {
            foreach (var s in seasons)
            {
                var num = (int)Ranking.Num(s?["seasonNumber"]);
                var count = (int)Ranking.Num(s?["statistics"]?["totalEpisodeCount"]);
                if (num > 0 && count > 0)
                {
                    episodeCounts[num] = count;
                }
            }
        }

        return SlimReleases(releasesTask.Result!.AsArray(), healthTask.Result, episodeCounts);
    });

    [HttpPost("SeriesGrab")]
    public Task<ActionResult> SeriesGrab([FromBody] GrabRequest request) => SubmitGrab(request, true);

    private static JsonArray SlimReleases(JsonArray releases, Outcomes health, Dictionary<int, int>? episodeCounts = null)
    {
        // Only what the picker shows: download links can carry indexer API keys.
        string[] keep = ["guid", "indexerId", "title", "size", "indexer", "protocol", "seeders", "age", "ageHours",
            "customFormatScore", "languages", "quality", "rejected", "rejections", "fullSeason", "seasonNumber", "episodeNumbers"];
        var result = new JsonArray();
        foreach (var release in releases)
        {
            var slim = new JsonObject();
            foreach (var key in keep)
            {
                if (release![key] is JsonNode val)
                {
                    slim[key] = val.DeepClone();
                }
            }

            if (episodeCounts is not null && release!["seasonNumber"] is JsonNode snNode)
            {
                var sn = (int)Ranking.Num(snNode);
                if (episodeCounts.TryGetValue(sn, out var epCount))
                {
                    slim["seasonEpisodeCount"] = epCount;
                }
            }

            // What is already known to have gone wrong. Radarr/Sonarr cannot tell whether a posting is complete.
            var indexer = release!["indexer"]?.ToString() ?? string.Empty;
            var record = health.Indexers.GetValueOrDefault(indexer);
            slim["failedBefore"] = health.Failed.Contains(Normalize(release["title"]?.ToString()));
            slim["indexerFailed"] = record.Failed;
            slim["indexerTotal"] = record.Total;
            slim["runtime"] = health.Runtime;

            var info = Ranking.Describe(slim);
            var level = Ranking.Level(slim, info, health, Config);
            var rankKey = new JsonArray();
            foreach (var v in Ranking.Key(slim, info, level, health, Config))
            {
                rankKey.Add(v);
            }
            slim["rankKey"] = rankKey;
            result.Add(slim);
        }

        return result;
    }

    /// <summary>Cleans up a newly added movie or series if the user closed the picker without grabbing anything.</summary>
    [HttpPost("Abandon")]
    public Task<ActionResult> Abandon([FromBody] AbandonRequest request) =>
        request.Id <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid id." }))
            : Run(async () =>
    {
        if (request.DeleteIfNew)
        {
            await DownloadCoordinator.Abandon(request.IsSeries, request.Id);
        }
        return new JsonObject { ["ok"] = true };
    });

    /// <summary>Takes a movie or series off the Requests list. Removes only the tag: no files, no item.</summary>
    [HttpPost("Dismiss")]
    public Task<ActionResult> Dismiss([FromBody] DismissRequest request) =>
        request.MovieId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid id." }))
            : Run(async () =>
    {
        if (await TagId(request.IsSeries) is int tag)
        {
            var editor = request.IsSeries ? "series/editor" : "movie/editor";
            var idKey = request.IsSeries ? "seriesIds" : "movieIds";
            await ArrCall(request.IsSeries, HttpMethod.Put, editor, new JsonObject
            {
                [idKey] = new JsonArray(request.MovieId),
                ["tags"] = new JsonArray(tag),
                ["applyTags"] = "remove"
            });
        }

        return new JsonObject { ["ok"] = true };
    });

    [HttpPost("Grab")]
    public Task<ActionResult> Grab([FromBody] GrabRequest request) => SubmitGrab(request, false);

    private Task<ActionResult> SubmitGrab(GrabRequest request, bool isSeries) => Run(async () =>
        (await DownloadCoordinator.Submit(isSeries, request.MediaId, request.Guid, request.IndexerId, request.Title)).ToJson());

    [HttpGet("Queue")]
    public Task<ActionResult> Queue([FromQuery] int movieId) =>
        Run(() => Radarr(HttpMethod.Get, $"queue/details?movieId={movieId}"));

    /// <summary>Movies and series picked through this plugin (tagged in Radarr/Sonarr) and where each one stands.</summary>
    [HttpGet("Requests")]
    public Task<ActionResult> Requests() => Run(async () =>
    {
        var result = new JsonArray();
        var seen = new HashSet<int>();
        var now = DateTimeOffset.UtcNow;

        if (await TagId() is int radarrTag)
        {
            await AppendRequests(result, false, radarrTag, seen, now);
        }

        if (HasSonarr)
        {
            try
            {
                if (await TagId(true) is int sonarrTag)
                {
                    await AppendRequests(result, true, sonarrTag, seen, now);
                }
            }
            catch (Exception e) when (e is RadarrException or HttpRequestException or TaskCanceledException or JsonException)
            {
            }
        }

        Forget(seen);
        return result;
    });

    private static async Task AppendRequests(JsonArray result, bool isSonarr, int tag, HashSet<int> seen, DateTimeOffset now)
    {
        var idKey = isSonarr ? "seriesId" : "movieId";
        var entriesTask = ArrCall(isSonarr, HttpMethod.Get, isSonarr ? "series" : "movie");
        var queueTask = ArrCall(isSonarr, HttpMethod.Get, "queue/details");
        var historyTask = RecentHistory(isSonarr);
        await Task.WhenAll(entriesTask, queueTask, historyTask);

        var items = entriesTask.Result!.AsArray()
            .Where(m => m!["tags"]?.AsArray().Any(t => t!.GetValue<int>() == tag) == true)
            .OrderByDescending(m => m!["added"]?.ToString(), StringComparer.Ordinal);
        var queue = queueTask.Result!.AsArray();
        var history = historyTask.Result;

        foreach (var media in items)
        {
            var id = media!["id"]!.GetValue<int>();
            var item = queue.Where(q => q![idKey]?.GetValue<int>() == id)
                .OrderBy(q => State(q, false) == "attention" ? 0 : 1)
                .FirstOrDefault();
            var hasFile = isSonarr
                ? Ranking.Num(media["statistics"]?["episodeFileCount"]) > 0
                : media["hasFile"]?.GetValue<bool>() == true;
            var latest = history.FirstOrDefault(r => r[idKey]?.GetValue<int>() == id
                && r["eventType"]?.ToString() is "grabbed" or "downloadFailed" or "downloadFolderImported" or "downloadIgnored");
            var type = latest?["eventType"]?.ToString();
            var failure = item is null && type is "downloadFailed" or "downloadIgnored" ? latest : null;
            var state = failure is not null ? "downloadFailed" : State(item, hasFile);
            if (item is null && (isSonarr || !hasFile) && type == "grabbed")
            {
                var recent = DateTimeOffset.TryParse(latest!["date"]?.ToString(), out var when)
                    && DateTimeOffset.UtcNow - when < TimeSpan.FromMinutes(10);
                state = recent ? "sent" : "lost";
            }

            var size = item?["size"]?.GetValue<double>() ?? 0;
            var grab = history.FirstOrDefault(r => r[idKey]?.GetValue<int>() == id && r["eventType"]?.ToString() == "grabbed");
            var progress = size > 0 ? (int)Math.Round(100 * (1 - ((item!["sizeleft"]?.GetValue<double>() ?? 0) / size))) : (int?)null;
            var release = (item?["title"] ?? latest?["sourceTitle"])?.ToString();
            var releaseKey = Normalize(release);

            double? speed = null;
            if (item?["id"] is JsonNode queueNode && state == "downloading" && size > 0)
            {
                var queueId = queueNode.GetValue<int>();
                var trackId = isSonarr ? -queueId : queueId;
                seen.Add(trackId);
                var (measured, idle) = Observe(trackId, item!["sizeleft"]?.GetValue<double>() ?? 0, now);
                speed = measured;
                if (idle >= StallAfter)
                {
                    state = "stalled";
                    speed = 0;
                    if (!string.IsNullOrEmpty(releaseKey))
                    {
                        Stalls[releaseKey] = (trackId, now - idle, progress ?? 0);
                    }
                }
            }

            var sends = string.IsNullOrEmpty(releaseKey)
                ? []
                : history.Where(r => r[idKey]?.GetValue<int>() == id && r["eventType"]?.ToString() == "grabbed"
                    && Normalize(r["sourceTitle"]?.ToString()) == releaseKey).ToList();
            var previous = sends.Count > 1 ? sends[1] : null;
            JsonNode? previousStall = null;
            var currentTrackId = item?["id"]?.GetValue<int>() is int qid ? (isSonarr ? -qid : qid) : -1;
            if (sends.Count > 1 && !string.IsNullOrEmpty(releaseKey) && Stalls.TryGetValue(releaseKey, out var stall) && stall.QueueId != currentTrackId)
            {
                previousStall = new JsonObject { ["at"] = stall.When.ToString("o"), ["progress"] = stall.Progress };
            }

            double? failedAfter = null;
            if (failure is not null && When(failure) is DateTimeOffset failedAt)
            {
                var sent = history.Where(r => r[idKey]?.GetValue<int>() == id && r["eventType"]?.ToString() == "grabbed"
                    && Normalize(r["sourceTitle"]?.ToString()) == Normalize(failure["sourceTitle"]?.ToString())
                    && When(r) is DateTimeOffset at && at <= failedAt).FirstOrDefault();
                if (When(sent) is DateTimeOffset sentAt)
                {
                    failedAfter = Math.Max(0, (failedAt - sentAt).TotalSeconds);
                }
            }

            var statusMessage = item?["statusMessages"] is JsonArray messages
                ? string.Join("; ", messages.SelectMany(m => m!["messages"]?.AsArray() ?? new JsonArray()).Select(m => m!.ToString()))
                : null;
            if (string.IsNullOrWhiteSpace(statusMessage))
            {
                statusMessage = null;
            }

            result.Add(new JsonObject
            {
                ["isSeries"] = isSonarr,
                ["movieId"] = isSonarr ? 0 : id,
                ["seriesId"] = isSonarr ? id : 0,
                ["tmdbId"] = media["tmdbId"]?.DeepClone(),
                ["tvdbId"] = media["tvdbId"]?.DeepClone(),
                ["title"] = media["title"]?.DeepClone(),
                ["year"] = media["year"]?.DeepClone(),
                ["overview"] = media["overview"]?.DeepClone(),
                ["poster"] = isSonarr ? WebPoster(media) : await Poster(media),
                ["hasFile"] = hasFile,
                ["monitored"] = media["monitored"]?.DeepClone(),
                ["state"] = state,
                ["recovery"] = failure is null ? null : RetryWorker.Phase(isSonarr, failure, Config, now),
                ["queueId"] = item?["id"]?.DeepClone(),
                ["grabHistoryId"] = grab?["id"]?.DeepClone(),
                ["progress"] = progress,
                ["release"] = (item?["title"] ?? latest?["sourceTitle"])?.DeepClone(),
                ["releaseAt"] = (item?["added"] ?? latest?["date"])?.DeepClone(),
                ["seasonNumber"] = (item?["seasonNumber"] ?? latest?["data"]?["seasonNumber"])?.DeepClone(),
                ["protocol"] = item?["protocol"]?.DeepClone(),
                ["clientState"] = item is null ? null : string.Join(" / ", new[] { item["status"]?.ToString(), item["trackedDownloadState"]?.ToString() }.Where(x => !string.IsNullOrEmpty(x))),
                ["speed"] = speed is double rate ? JsonValue.Create(rate) : null,
                ["attempt"] = sends.Count > 1 ? JsonValue.Create(sends.Count) : null,
                ["previousAt"] = previous?["date"]?.DeepClone(),
                ["previousStall"] = previousStall,
                ["failedAfter"] = failedAfter is double after ? JsonValue.Create(after) : null,
                ["client"] = (item?["downloadClient"] ?? Client(failure))?.DeepClone(),
                ["size"] = item?["size"]?.DeepClone(),
                ["timeLeft"] = state == "downloading" && (speed is null || speed > 0) ? item?["timeleft"]?.DeepClone() : null,
                ["detail"] = failure?["data"]?["message"]?.DeepClone() ?? item?["errorMessage"]?.DeepClone() ?? (statusMessage is not null ? JsonValue.Create(statusMessage) : null)
            });
        }
    }

    /// <summary>What Radarr/Sonarr recorded for the movies and series picked through this plugin, newest first.</summary>
    [HttpGet("History")]
    public Task<ActionResult> History() => Run(async () =>
    {
        var items = new List<JsonObject>();
        if (await TagId() is int radarrTag)
        {
            await AppendHistory(items, false, radarrTag);
        }

        if (HasSonarr)
        {
            try
            {
                if (await TagId(true) is int sonarrTag)
                {
                    await AppendHistory(items, true, sonarrTag);
                }
            }
            catch (Exception e) when (e is RadarrException or HttpRequestException or TaskCanceledException or JsonException)
            {
            }
        }

        var result = new JsonArray();
        foreach (var entry in items.OrderByDescending(e => e["date"]?.ToString(), StringComparer.Ordinal).Take(50))
        {
            result.Add(entry);
        }

        return result;
    });

    private static async Task AppendHistory(List<JsonObject> items, bool isSonarr, int tag)
    {
        var idKey = isSonarr ? "seriesId" : "movieId";
        var entriesTask = ArrCall(isSonarr, HttpMethod.Get, isSonarr ? "series" : "movie");
        var historyTask = RecentHistory(isSonarr);
        await Task.WhenAll(entriesTask, historyTask);

        var titles = entriesTask.Result!.AsArray()
            .Where(m => m!["tags"]?.AsArray().Any(t => t!.GetValue<int>() == tag) == true)
            .ToDictionary(m => m!["id"]!.GetValue<int>(), m => m!);

        foreach (var record in historyTask.Result)
        {
            if (record[idKey] is not JsonNode id || !titles.TryGetValue(id.GetValue<int>(), out var media))
            {
                continue;
            }

            var type = record["eventType"]?.ToString();
            items.Add(new JsonObject
            {
                ["isSeries"] = isSonarr,
                ["title"] = media["title"]?.DeepClone(),
                ["year"] = media["year"]?.DeepClone(),
                ["tmdbId"] = media["tmdbId"]?.DeepClone(),
                ["tvdbId"] = media["tvdbId"]?.DeepClone(),
                ["poster"] = isSonarr ? WebPoster(media) : await Poster(media),
                ["client"] = Client(record)?.DeepClone(),
                ["event"] = type switch
                {
                    "grabbed" => "grabbed",
                    "downloadFolderImported" => "imported",
                    "downloadFailed" => "downloadFailed",
                    "downloadIgnored" => "ignored",
                    "movieFileDeleted" or "episodeFileDeleted" => "deleted",
                    "movieFileRenamed" or "episodeFileRenamed" => "renamed",
                    _ => type
                },
                ["date"] = record["date"]?.DeepClone(),
                ["release"] = record["sourceTitle"]?.DeepClone(),
                ["quality"] = record["quality"]?["quality"]?["name"]?.DeepClone(),
                ["detail"] = type == "downloadFailed" ? record["data"]?["message"]?.DeepClone() : null
            });
        }
    }

    private static readonly ConcurrentDictionary<int, string> Posters = new();

    // Only a full web address works in the browser: Radarr's own cover paths need its API key.
    private static string? WebPoster(JsonNode? movie)
    {
        var poster = movie?["images"]?.AsArray().FirstOrDefault(i => i!["coverType"]?.ToString() == "poster");
        return new[] { movie?["remotePoster"], poster?["remoteUrl"], poster?["url"] }
            .Select(n => n?.ToString())
            .FirstOrDefault(u => u?.StartsWith("http", StringComparison.OrdinalIgnoreCase) == true);
    }

    private static async Task<string?> Poster(JsonNode movie)
    {
        if (WebPoster(movie) is string direct)
        {
            return direct;
        }

        if (movie["tmdbId"]?.GetValue<int>() is not int tmdbId)
        {
            return null;
        }

        if (!Posters.TryGetValue(tmdbId, out var found))
        {
            // The same source the search results use.
            try
            {
                found = WebPoster(await Radarr(HttpMethod.Get, $"movie/lookup/tmdb?tmdbId={tmdbId}"));
            }
            catch (Exception e) when (e is RadarrException or HttpRequestException or TaskCanceledException or JsonException)
            {
                return null;
            }

            if (found is not null)
            {
                Posters[tmdbId] = found;
            }
        }

        return found;
    }

    internal static async Task<List<JsonNode>> RecentHistory(bool sonarr = false) =>
        (await ArrCall(sonarr, HttpMethod.Get, "history?page=1&pageSize=1000&sortKey=date&sortDirection=descending"))!["records"]!
            .AsArray().Select(r => r!).OrderByDescending(r => r["date"]?.ToString(), StringComparer.Ordinal).ToList();

    internal static string Normalize(string? title) =>
        new((title ?? string.Empty).Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).ToArray());

    internal sealed record Outcomes(HashSet<string> Failed, Dictionary<string, (int Failed, int Total)> Indexers, int Runtime);

    /// <summary>Failed and blocklisted release names, each indexer's record, and the item's runtime.</summary>
    internal static async Task<Outcomes> PastOutcomes(int itemId, bool sonarr = false)
    {
        var failed = new HashSet<string>(StringComparer.Ordinal);
        var indexers = new Dictionary<string, (int Failed, int Total)>(StringComparer.Ordinal);
        var runtime = 0;
        // Health hints are extras: the release list must still show if one of these calls fails.
        try
        {
            var endpoint = sonarr ? $"series/{itemId}" : $"movie/{itemId}";
            var blocklistEndpoint = sonarr ? "blocklist?page=1&pageSize=200" : $"blocklist/movie?movieId={itemId}";
            var historyTask = RecentHistory(sonarr);
            var itemTask = ArrCall(sonarr, HttpMethod.Get, endpoint);
            var blocklistTask = ArrCall(sonarr, HttpMethod.Get, blocklistEndpoint);
            await Task.WhenAll(historyTask, itemTask, blocklistTask);

            var history = historyTask.Result;
            var broken = history.Where(r => r["eventType"]?.ToString() == "downloadFailed").ToList();
            var idKey = sonarr ? "seriesId" : "movieId";
            failed.UnionWith(broken.Where(r => Ranking.Num(r[idKey]) == itemId).Select(r => Normalize(r["sourceTitle"]?.ToString())));
            var brokenJobs = broken.Select(r => r["downloadId"]?.ToString()).Where(d => !string.IsNullOrEmpty(d)).ToHashSet();
            foreach (var grab in history.Where(r => r["eventType"]?.ToString() == "grabbed"))
            {
                if (grab["data"]?["indexer"]?.ToString() is { Length: > 0 } name)
                {
                    var (bad, total) = indexers.GetValueOrDefault(name);
                    indexers[name] = (bad + (brokenJobs.Contains(grab["downloadId"]?.ToString()) ? 1 : 0), total + 1);
                }
            }

            runtime = itemTask.Result?["runtime"]?.GetValue<int>() ?? 0;
            var blocklistNode = blocklistTask.Result;
            var entries = sonarr ? blocklistNode?["records"]?.AsArray() : blocklistNode?.AsArray();
            if (entries is not null)
            {
                foreach (var entry in entries)
                {
                    if (sonarr && entry?["seriesId"]?.GetValue<int>() != itemId)
                    {
                        continue;
                    }
                    failed.Add(Normalize(entry!["sourceTitle"]?.ToString()));
                }
            }
        }
        catch (Exception e) when (e is RadarrException or HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
        }

        failed.Remove(string.Empty);
        return new Outcomes(failed, indexers, runtime);
    }

    /// <summary>
    /// Does everything respond, and how have recent downloads gone? Radarr tests each download client and indexer;
    /// the last 30 days of history give a success rate and an effective speed per protocol. Radarr cannot test
    /// the Usenet provider itself: a low success rate is the sign of problems there.
    /// </summary>
    [HttpGet("Check")]
    public Task<ActionResult> Check() => Run(async () =>
    {
        var errors = new JsonArray();
        var result = new JsonObject { ["errors"] = errors };
        var protocols = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var kind in new[] { "downloadclient", "indexer" })
        {
            var items = new JsonArray();
            try
            {
                var known = (await Radarr(HttpMethod.Get, kind))!.AsArray();
                if (kind == "indexer")
                {
                    foreach (var indexer in known)
                    {
                        protocols[Ranking.Text(indexer?["name"])] = Ranking.Text(indexer?["protocol"]);
                    }
                }

                var tests = await Radarr(HttpMethod.Post, kind + "/testall") as JsonArray ?? new JsonArray();
                foreach (var test in tests)
                {
                    var id = (int)Ranking.Num(test?["id"]);
                    var item = known.FirstOrDefault(k => (int)Ranking.Num(k?["id"]) == id);
                    items.Add(new JsonObject
                    {
                        ["name"] = Ranking.Text(item?["name"]),
                        ["protocol"] = Ranking.Text(item?["protocol"]),
                        ["ok"] = test?["isValid"] is JsonValue valid && valid.TryGetValue<bool>(out var yes) && yes,
                        ["message"] = (test?["validationFailures"] as JsonArray)?.FirstOrDefault()?["errorMessage"]?.ToString() ?? string.Empty
                    });
                }
            }
            catch (RadarrException e)
            {
                errors.Add(kind + ": " + e.Message);
            }

            result[kind == "indexer" ? "indexers" : "clients"] = items;
        }

        result["stats"] = await RecentStats(protocols);
        return result;
    });

    private static async Task<JsonObject> RecentStats(Dictionary<string, string> protocols)
    {
        var stats = new JsonObject();
        try
        {
            var history = await RecentHistory();
            var cutoff = DateTimeOffset.UtcNow.AddDays(-30);
            DateTimeOffset? When(JsonNode record) =>
                DateTimeOffset.TryParse(Ranking.Text(record["date"]), out var date) ? date : null;
            var imported = history.Where(r => Ranking.Text(r["eventType"]) == "downloadFolderImported")
                .Where(r => !string.IsNullOrEmpty(Ranking.Text(r["downloadId"])))
                .GroupBy(r => Ranking.Text(r["downloadId"])).ToDictionary(g => g.Key, g => g.First());
            var failed = history.Where(r => Ranking.Text(r["eventType"]) == "downloadFailed")
                .Select(r => Ranking.Text(r["downloadId"])).ToHashSet();
            var counts = new Dictionary<string, (int Done, int Failed, List<double> Speeds)>();
            foreach (var grab in history.Where(r => Ranking.Text(r["eventType"]) == "grabbed"))
            {
                var started = When(grab);
                var id = Ranking.Text(grab["downloadId"]);
                if (started is null || started < cutoff || id.Length == 0
                    || !protocols.TryGetValue(Ranking.Text(grab["data"]?["indexer"]), out var protocol) || protocol.Length == 0)
                {
                    continue;
                }

                var (done, bad, speeds) = counts.TryGetValue(protocol, out var known) ? known : (0, 0, new List<double>());
                if (imported.TryGetValue(id, out var finish))
                {
                    done++;
                    var seconds = ((When(finish) ?? started) - started).Value.TotalSeconds;
                    var size = Ranking.Num(grab["data"]?["size"]);
                    if (size > 0 && seconds > 5)
                    {
                        speeds.Add(size / seconds / 1e6);
                    }
                }
                else if (failed.Contains(id))
                {
                    bad++;
                }

                counts[protocol] = (done, bad, speeds);
            }

            foreach (var (protocol, (done, bad, speeds)) in counts)
            {
                speeds.Sort();
                stats[protocol] = new JsonObject
                {
                    ["completed"] = done,
                    ["failed"] = bad,
                    ["speed"] = speeds.Count > 0 ? Math.Round(speeds[speeds.Count / 2], 1) : null
                };
            }
        }
        catch (Exception e) when (e is RadarrException or HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
        }

        return stats;
    }

    /// <summary>Radarr's own warnings, such as indexers or the download client being unavailable.</summary>
    [HttpGet("Health")]
    public Task<ActionResult> Health() => Run(() => Radarr(HttpMethod.Get, "health"));

    [HttpPost("Cancel")]
    public Task<ActionResult> Cancel([FromBody] CancelRequest request) =>
        request.QueueId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid queue id." }))
            : Run(async () =>
    {
        await DownloadCoordinator.Cancel(request.IsSeries, request.QueueId, request.Blocklist);
        return new JsonObject { ["ok"] = true };
    });

    /// <summary>"This file is bad": Radarr blocklists the release it came from.</summary>
    [HttpPost("MarkFailed")]
    public Task<ActionResult> MarkFailed([FromBody] MarkFailedRequest request) =>
        request.HistoryId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid history id." }))
            : Run(async () =>
    {
        await Radarr(HttpMethod.Post, $"history/failed/{request.HistoryId}");
        return new JsonObject { ["ok"] = true };
    });

    [HttpPost("Unmonitor")]
    public Task<ActionResult> Unmonitor([FromBody] DismissRequest request) =>
        request.MovieId <= 0
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Invalid id." }))
            : Run(async () =>
    {
        var editor = request.IsSeries ? "series/editor" : "movie/editor";
        var idKey = request.IsSeries ? "seriesIds" : "movieIds";
        await ArrCall(request.IsSeries, HttpMethod.Put, editor, new JsonObject
        {
            [idKey] = new JsonArray(request.MovieId),
            ["monitored"] = false
        });
        return new JsonObject { ["ok"] = true };
    });

    private static JsonNode? Client(JsonNode? record) =>
        record?["data"]?["downloadClientName"] ?? record?["data"]?["downloadClient"];

    // What the plugin saw of each queue job on earlier polls. Radarr does not report speed, so it is worked out from how
    // fast the remaining size shrinks; a job whose remaining size has not moved for StallAfter is called stalled.
    private static readonly TimeSpan StallAfter = TimeSpan.FromMinutes(3);
    private sealed class Track
    {
        public double Left;
        public DateTimeOffset Changed;
        public DateTimeOffset AnchorTime;
        public double AnchorLeft;
        public double? Speed;
    }

    private static readonly Dictionary<int, Track> Tracks = new();
    private static readonly ConcurrentDictionary<string, (int QueueId, DateTimeOffset When, int Progress)> Stalls = new();

    /// <summary>Speed in bytes per second (null until two readings are 20 s apart) and how long the job has not moved.</summary>
    private static (double? Speed, TimeSpan Idle) Observe(int queueId, double left, DateTimeOffset now)
    {
        lock (Tracks)
        {
            if (!Tracks.TryGetValue(queueId, out var track))
            {
                Tracks[queueId] = new Track { Left = left, Changed = now, AnchorTime = now, AnchorLeft = left };
                return (null, TimeSpan.Zero);
            }

            if (left != track.Left)
            {
                track.Changed = now;
                track.Left = left;
            }

            var seconds = (now - track.AnchorTime).TotalSeconds;
            if (seconds >= 5)
            {
                track.Speed = Math.Max(0, track.AnchorLeft - left) / seconds;
                track.AnchorTime = now;
                track.AnchorLeft = left;
            }

            return (track.Speed, now - track.Changed);
        }
    }

    private static void Forget(HashSet<int> seen)
    {
        lock (Tracks)
        {
            foreach (var gone in Tracks.Keys.Where(k => !seen.Contains(k)).ToList())
            {
                Tracks.Remove(gone);
            }
        }

        if (Stalls.Count > 200)
        {
            foreach (var kv in Stalls.Where(kv => !seen.Contains(kv.Value.QueueId)).ToList())
            {
                Stalls.TryRemove(kv.Key, out _);
            }
        }
    }

    private static DateTimeOffset? When(JsonNode? record) =>
        DateTimeOffset.TryParse(record?["date"]?.ToString(), out var when) ? when : null;

    private static string State(JsonNode? item, bool hasFile)
    {
        if (item is null)
        {
            return hasFile ? "downloaded" : "waiting";
        }

        var status = item["status"]?.ToString() ?? string.Empty;
        var tracked = item["trackedDownloadState"]?.ToString() ?? string.Empty;
        var health = item["trackedDownloadStatus"]?.ToString() ?? string.Empty;
        if (status is "failed" or "warning" or "delay" or "downloadClientUnavailable" or "fallback" || health is "warning" or "error" || tracked is "importBlocked" or "failedPending" or "failed")
        {
            return "attention";
        }

        if (tracked is "importPending" or "importing")
        {
            return "importing";
        }

        return status switch
        {
            "downloading" => "downloading",
            "completed" => "importing",
            "paused" => "paused",
            _ => "queued"
        };
    }

    private const string TagLabel = "release-picker";

    internal static async Task<int?> TagId(bool sonarr = false) => (await ArrCall(sonarr, HttpMethod.Get, "tag"))!.AsArray()
        .FirstOrDefault(t => t!["label"]?.ToString() == TagLabel)?["id"]?.GetValue<int>();

    private static async Task<int> CreateTag(bool sonarr = false) =>
        (await ArrCall(sonarr, HttpMethod.Post, "tag", new JsonObject { ["label"] = TagLabel }))!["id"]!.GetValue<int>();

    private async Task<ActionResult> Run(Func<Task<JsonNode?>> action)
    {
        try
        {
            return Content((await action())?.ToJsonString() ?? "null", "application/json");
        }
        catch (DownloadCoordinator.GrabRefusedException e)
        {
            return Error(e.Message, e.Expired ? "releaseExpired" : "releaseRefused");
        }
        catch (RadarrException e)
        {
            return Error(e.Message);
        }
        catch (TaskCanceledException)
        {
            return Error("Radarr did not answer in time. Check Radarr before retrying.");
        }
        catch (Exception e) when (e is HttpRequestException or JsonException or UriFormatException)
        {
            return Error("Could not talk to Radarr: " + e.Message);
        }
    }

    private ContentResult Error(string message, string? code = null)
    {
        var body = new JsonObject { ["error"] = message };
        if (code is not null)
        {
            body["code"] = code;
        }

        var result = Content(body.ToJsonString(), "application/json");
        result.StatusCode = 502;
        return result;
    }

    internal static Task<JsonNode?> Radarr(HttpMethod method, string path, JsonNode? body = null) =>
        ArrCall(false, method, path, body);

    internal static Task<JsonNode?> Sonarr(HttpMethod method, string path, JsonNode? body = null) =>
        ArrCall(true, method, path, body);

    internal static Task<JsonNode?> ArrCall(bool sonarr, HttpMethod method, string path, JsonNode? body = null, CancellationToken cancellationToken = default) =>
        ArrCallAt(sonarr, sonarr ? Config.SonarrUrl : Config.RadarrUrl, sonarr ? Config.SonarrApiKey : Config.ApiKey, method, path, body, cancellationToken);

    private static async Task<JsonNode?> ArrCallAt(bool sonarr, string baseUrl, string? apiKey, HttpMethod method, string path,
        JsonNode? body = null, CancellationToken cancellationToken = default)
    {
        var name = sonarr ? "Sonarr" : "Radarr";
        if (!Uri.TryCreate(baseUrl.TrimEnd('/') + "/api/v3/" + path, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
            || string.IsNullOrWhiteSpace(apiKey))
        {
            throw new RadarrException($"Set the {name} address and API key in the settings first.");
        }

        using var message = new HttpRequestMessage(method, uri);
        message.Headers.Add("X-Api-Key", apiKey.Trim());
        if (body is not null)
        {
            message.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        }

        using var response = await Http.SendAsync(message, cancellationToken);
        var text = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new RadarrException($"{name} answered {(int)response.StatusCode}. {Detail(text)}", (int)response.StatusCode);
        }

        return string.IsNullOrWhiteSpace(text) ? null : JsonNode.Parse(text);
    }

    private static string Detail(string text)
    {
        try
        {
            var node = JsonNode.Parse(text);
            var first = node is JsonArray array ? array.FirstOrDefault() : node;
            return (first?["errorMessage"] ?? first?["message"])?.ToString() ?? string.Empty;
        }
        catch (JsonException)
        {
            return string.Empty;
        }
    }

    internal sealed class RadarrException(string message, int? statusCode = null) : Exception(message)
    {
        internal int? StatusCode { get; } = statusCode;
    }
}
