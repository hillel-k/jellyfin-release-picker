using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.ReleasePicker;

public record AddRequest(int TmdbId);

public record GrabRequest(string Guid, int IndexerId);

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
    public ActionResult SearchScript() => File(
        typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.ReleasePicker.search.js")!,
        "text/javascript");

    [HttpGet("Options")]
    public Task<ActionResult> Options() => Run(async () => new JsonObject
    {
        ["profiles"] = await Radarr(HttpMethod.Get, "qualityprofile"),
        ["rootFolders"] = await Radarr(HttpMethod.Get, "rootfolder")
    });

    [HttpGet("Search")]
    public Task<ActionResult> Search([FromQuery] string? term, [FromQuery] string? q, [FromQuery] string? query)
    {
        // "term" is the documented parameter; "q" and "query" are accepted as aliases.
        var text = term ?? q ?? query;
        return string.IsNullOrWhiteSpace(text)
            ? Task.FromResult<ActionResult>(BadRequest(new { error = "Give a movie title in ?term=" }))
            : Run(() => Radarr(HttpMethod.Get, "movie/lookup?term=" + Uri.EscapeDataString(text)));
    }

    [HttpPost("Movies")]
    public Task<ActionResult> Add([FromBody] AddRequest request) => Run(async () =>
    {
        var existing = (await Radarr(HttpMethod.Get, $"movie?tmdbId={request.TmdbId}"))?.AsArray();
        if (existing is { Count: > 0 })
        {
            return new JsonObject { ["id"] = existing[0]!["id"]!.GetValue<int>() };
        }

        if (Config.QualityProfileId <= 0 || string.IsNullOrEmpty(Config.RootFolderPath))
        {
            throw new RadarrException("Choose a quality profile and root folder in the settings first.");
        }

        var movie = (await Radarr(HttpMethod.Get, $"movie/lookup/tmdb?tmdbId={request.TmdbId}"))!.AsObject();
        movie["qualityProfileId"] = Config.QualityProfileId;
        movie["rootFolderPath"] = Config.RootFolderPath;
        movie["minimumAvailability"] = "released";
        // Unmonitored and no search: Radarr must not grab anything the user did not pick.
        movie["monitored"] = false;
        movie["addOptions"] = new JsonObject { ["searchForMovie"] = false };
        var added = await Radarr(HttpMethod.Post, "movie", movie);
        return new JsonObject { ["id"] = added!["id"]!.GetValue<int>() };
    });

    [HttpGet("Releases")]
    public Task<ActionResult> Releases([FromQuery] int movieId) =>
        Run(() => Radarr(HttpMethod.Get, $"release?movieId={movieId}"));

    [HttpPost("Grab")]
    public Task<ActionResult> Grab([FromBody] GrabRequest request) => Run(async () =>
    {
        await Radarr(HttpMethod.Post, "release", new JsonObject
        {
            ["guid"] = request.Guid,
            ["indexerId"] = request.IndexerId
        });
        return new JsonObject { ["ok"] = true };
    });

    [HttpGet("Queue")]
    public Task<ActionResult> Queue([FromQuery] int movieId) =>
        Run(() => Radarr(HttpMethod.Get, $"queue/details?movieId={movieId}"));

    private async Task<ActionResult> Run(Func<Task<JsonNode?>> action)
    {
        try
        {
            return Content((await action())?.ToJsonString() ?? "null", "application/json");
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

    private ContentResult Error(string message)
    {
        var result = Content(new JsonObject { ["error"] = message }.ToJsonString(), "application/json");
        result.StatusCode = 502;
        return result;
    }

    private static async Task<JsonNode?> Radarr(HttpMethod method, string path, JsonNode? body = null)
    {
        if (!Uri.TryCreate(Config.RadarrUrl.TrimEnd('/') + "/api/v3/" + path, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
            || string.IsNullOrWhiteSpace(Config.ApiKey))
        {
            throw new RadarrException("Set the Radarr address and API key in the settings first.");
        }

        using var message = new HttpRequestMessage(method, uri);
        message.Headers.Add("X-Api-Key", Config.ApiKey.Trim());
        if (body is not null)
        {
            message.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        }

        using var response = await Http.SendAsync(message);
        var text = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode)
        {
            throw new RadarrException($"Radarr answered {(int)response.StatusCode}. {Detail(text)}");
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

    private sealed class RadarrException(string message) : Exception(message);
}
