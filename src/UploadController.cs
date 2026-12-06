using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Api;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>
/// Admin-only uploads: an NZB or torrent file Radarr is asked to download, or a movie file Radarr is asked to import.
/// </summary>
[ApiController]
[Route("ReleasePicker")]
[Authorize(Policy = Policies.RequiresElevation)]
public class UploadController : ControllerBase
{
    private const int MaxReleaseBytes = 10 * 1024 * 1024;
    private static readonly string[] VideoTypes = [".mkv", ".mp4", ".m4v", ".avi", ".mov", ".ts"];

    // Radarr downloads the uploaded file from a link with a random token that stops working after ten minutes.
    private static readonly ConcurrentDictionary<string, (byte[] Data, string Name, DateTimeOffset Expires)> Files = new();

    private static PluginConfiguration Config => Plugin.Instance!.Configuration;

    private ContentResult Fail(int status, string message)
    {
        var result = Content(new JsonObject { ["error"] = message }.ToJsonString(), "application/json");
        result.StatusCode = status;
        return result;
    }

    // Anonymous on purpose: Radarr cannot sign in. The link holds 192 random bits and expires.
    [HttpGet("File/{token}/{name}")]
    [AllowAnonymous]
    public ActionResult Download(string token, string name)
    {
        if (!Files.TryGetValue(token, out var file) || file.Expires < DateTimeOffset.UtcNow)
        {
            return NotFound();
        }

        Response.Headers.CacheControl = "no-store";
        return File(file.Data, file.Name.EndsWith(".nzb", StringComparison.OrdinalIgnoreCase) ? "application/x-nzb" : "application/x-bittorrent", file.Name);
    }

    [HttpPost("UploadRelease")]
    public async Task<ActionResult> UploadRelease([FromQuery] string? name, [FromQuery] string? title)
    {
        var file = Path.GetFileName(name ?? string.Empty);
        var extension = Path.GetExtension(file).ToLowerInvariant();
        if (extension is not (".nzb" or ".torrent"))
        {
            return Fail(400, "Choose an .nzb or .torrent file.");
        }

        if (string.IsNullOrWhiteSpace(Config.JellyfinUrl)
            || !Uri.TryCreate(Config.JellyfinUrl.Trim(), UriKind.Absolute, out var address)
            || (address.Scheme != Uri.UriSchemeHttp && address.Scheme != Uri.UriSchemeHttps))
        {
            return Fail(400, "Set the Jellyfin address (as Radarr reaches it) in the settings first.");
        }

        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int read;
        while ((read = await Request.Body.ReadAsync(chunk, HttpContext.RequestAborted)) > 0)
        {
            buffer.Write(chunk, 0, read);
            if (buffer.Length > MaxReleaseBytes)
            {
                return Fail(413, "That file is too large for an NZB or torrent.");
            }
        }

        var data = buffer.ToArray();
        var valid = extension == ".nzb"
            ? Encoding.UTF8.GetString(data, 0, Math.Min(data.Length, 4096)).Contains("<nzb", StringComparison.OrdinalIgnoreCase)
            : data.Length > 0 && data[0] == (byte)'d';
        if (!valid)
        {
            return Fail(400, "That file does not look like a valid " + extension + " file.");
        }

        foreach (var key in Files.Where(f => f.Value.Expires < DateTimeOffset.UtcNow).Select(f => f.Key).ToList())
        {
            Files.TryRemove(key, out _);
        }

        if (Files.Count >= 20)
        {
            return Fail(429, "Too many uploads in a short time. Try again in a few minutes.");
        }

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
        Files[token] = (data, file, DateTimeOffset.UtcNow.AddMinutes(10));
        var release = string.IsNullOrWhiteSpace(title) ? Path.GetFileNameWithoutExtension(file) : title.Trim();
        var link = address.ToString().TrimEnd('/') + "/ReleasePicker/File/" + token + "/" + Uri.EscapeDataString(file);
        try
        {
            var pushed = await ReleasePickerController.Radarr(HttpMethod.Post, "release/push", new JsonObject
            {
                ["title"] = release,
                ["downloadUrl"] = link,
                ["protocol"] = extension == ".nzb" ? "usenet" : "torrent",
                ["publishDate"] = DateTimeOffset.UtcNow.ToString("o"),
                ["indexer"] = "Release Picker upload"
            });
            var first = pushed is JsonArray list ? list.FirstOrDefault() : pushed;
            var rejections = new JsonArray();
            foreach (var reason in first?["rejections"] as JsonArray ?? new JsonArray())
            {
                if (!string.IsNullOrEmpty(reason?.ToString()))
                {
                    rejections.Add(reason!.ToString());
                }
            }

            var refused = (first?["approved"] is JsonValue approved && approved.TryGetValue<bool>(out var yes) && !yes)
                || (first?["rejected"] is JsonValue rejected && rejected.TryGetValue<bool>(out var no) && no);
            return Ok(new { title = release, accepted = !refused, rejections });
        }
        catch (ReleasePickerController.RadarrException e)
        {
            return Fail(502, e.Message);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            return Fail(502, "Could not talk to Radarr: " + e.Message);
        }
    }

    // A movie file straight from the browser: saved in the upload folder, then Radarr is told to import it.
    [HttpPost("UploadMovie")]
    [DisableRequestSizeLimit]
    public async Task<ActionResult> UploadMovie([FromQuery] string? name)
    {
        var file = Path.GetFileName(name ?? string.Empty);
        if (file.Length == 0 || file != name || file.StartsWith('.') || !VideoTypes.Contains(Path.GetExtension(file).ToLowerInvariant()))
        {
            return Fail(400, "Choose a video file (" + string.Join(", ", VideoTypes) + ").");
        }

        var folder = Config.UploadFolder.Trim();
        if (folder.Length == 0 || !Directory.Exists(folder))
        {
            return Fail(400, "Set an existing upload folder in the settings first.");
        }

        var target = Path.Combine(folder, file);
        if (System.IO.File.Exists(target))
        {
            return Fail(409, "A file with that name is already in the upload folder.");
        }

        var partial = target + ".part";
        try
        {
            await using (var output = new FileStream(partial, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                await Request.Body.CopyToAsync(output, HttpContext.RequestAborted);
                if (output.Length == 0)
                {
                    throw new IOException("The file was empty.");
                }
            }

            System.IO.File.Move(partial, target);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or OperationCanceledException)
        {
            try
            {
                System.IO.File.Delete(partial);
            }
            catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException)
            {
            }

            return Fail(500, "Could not save the file: " + e.Message);
        }

        var forRadarr = string.IsNullOrWhiteSpace(Config.UploadFolderForRadarr) ? folder : Config.UploadFolderForRadarr.Trim();
        var separator = forRadarr.Contains('\\') && !forRadarr.Contains('/') ? "\\" : "/";
        try
        {
            await ReleasePickerController.Radarr(HttpMethod.Post, "command", new JsonObject
            {
                ["name"] = "DownloadedMoviesScan",
                ["path"] = forRadarr.TrimEnd('/', '\\') + separator + file,
                ["importMode"] = "Move"
            });
            return Ok(new { saved = true, importing = true });
        }
        catch (Exception e) when (e is ReleasePickerController.RadarrException or HttpRequestException or TaskCanceledException or JsonException)
        {
            // The file is safe in the folder; only the import did not start.
            return Ok(new { saved = true, importing = false, warning = e.Message });
        }
    }
}
