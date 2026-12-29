using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Jellyfin.Data.Enums;
using MediaBrowser.Common.Api;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.ReleasePicker;

public record UploadFile(string Name, long Size, long Modified = 0, int? Season = null, int Episode = 0, int EpisodeEnd = 0);

public record UploadRequest(string LibraryId, string Location, string Title, int Year, string? Provider, string? ProviderId, UploadFile[] Files);

/// <summary>
/// Admin-only upload of video files into a Jellyfin library. Files arrive in pieces, so proxy size limits do not
/// matter, and are written under a temporary name until complete. An existing file is never replaced.
/// </summary>
[ApiController]
[Route("ReleasePicker/Upload")]
[Authorize(Policy = Policies.RequiresElevation)]
public class UploadController(ILibraryManager libraries, ILibraryMonitor monitor) : ControllerBase
{
    internal const int MaxPiece = 16 * 1024 * 1024;
    private const string PartSuffix = ".rpupload";
    private const long FreeMargin = 200L * 1024 * 1024;
    private static readonly TimeSpan Idle = TimeSpan.FromHours(24);
    private static readonly ConcurrentDictionary<string, Session> Sessions = new();

    private sealed class Target
    {
        public required string Path { get; init; }
        public required string Part { get; init; }
        public required long Size { get; init; }
        public long Received => System.IO.File.Exists(Part) ? new FileInfo(Part).Length : 0;
    }

    private sealed class Session
    {
        public required string Id { get; init; }
        public required string Location { get; init; }
        public required List<Target> Files { get; init; }
        public SemaphoreSlim Lock { get; } = new(1, 1);
        public DateTimeOffset Touched { get; set; } = DateTimeOffset.UtcNow;
        public bool Finished { get; set; }
    }

    private sealed class Refused(string message, int status = 400) : Exception(message)
    {
        public int Status { get; } = status;
    }

    [HttpGet("Libraries")]
    public ActionResult Libraries()
    {
        var result = new JsonArray();
        foreach (var folder in libraries.GetVirtualFolders())
        {
            if (Kind(folder.CollectionType) is not string kind)
            {
                continue;
            }

            var locations = new JsonArray();
            foreach (var location in folder.Locations)
            {
                var writable = Writable(location);
                locations.Add(new JsonObject
                {
                    ["path"] = location,
                    ["writable"] = writable,
                    ["free"] = writable ? Free(location) : null
                });
            }

            result.Add(new JsonObject
            {
                ["id"] = folder.ItemId,
                ["name"] = folder.Name,
                ["kind"] = kind,
                ["locations"] = locations
            });
        }

        return Json(result);
    }

    /// <summary>Where each file would go. Changes nothing.</summary>
    [HttpPost("Plan")]
    public ActionResult Plan([FromBody] UploadRequest request) => Guarded(() =>
    {
        var (files, warnings) = Build(request);
        return Describe(null, files, warnings);
    });

    /// <summary>Opens an upload, or picks up the pieces an interrupted one left behind.</summary>
    [HttpPost("Start")]
    public ActionResult Start([FromBody] UploadRequest request) => Guarded(() =>
    {
        Sweep();
        var (files, warnings) = Build(request);
        var needed = files.Sum(f => f.Size - f.Received);
        if (Free(request.Location) is long free && free < needed + FreeMargin)
        {
            throw new Refused($"Not enough free space: {Gigabytes(needed)} needed, {Gigabytes(free)} free.");
        }

        var parts = files.Select(f => f.Part).ToHashSet(StringComparer.Ordinal);
        var session = Sessions.Values.FirstOrDefault(s => !s.Finished && s.Files.Select(f => f.Part).ToHashSet(StringComparer.Ordinal).SetEquals(parts));
        if (session is null)
        {
            session = new Session { Id = Guid.NewGuid().ToString("N"), Location = request.Location, Files = files };
            Sessions[session.Id] = session;
        }

        foreach (var file in session.Files)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(file.Part)!);
            using var stream = new FileStream(file.Part, FileMode.OpenOrCreate, FileAccess.Write);
        }

        session.Touched = DateTimeOffset.UtcNow;
        return Describe(session.Id, session.Files, warnings);
    });

    /// <summary>One piece of one file. The offset must be where the file currently ends.</summary>
    [HttpPut("{id}/{index:int}")]
    public async Task<ActionResult> Piece(string id, int index, [FromQuery] long offset)
    {
        if (!Sessions.TryGetValue(id, out var session) || session.Finished || index < 0 || index >= session.Files.Count)
        {
            return Error("This upload is no longer open. Start it again to resume.", 404);
        }

        await session.Lock.WaitAsync(HttpContext.RequestAborted);
        try
        {
            var file = session.Files[index];
            session.Touched = DateTimeOffset.UtcNow;
            if (!System.IO.File.Exists(file.Part))
            {
                return Error("This upload is no longer open. Start it again to resume.", 404);
            }

            var received = file.Received;
            if (offset != received)
            {
                return Json(new JsonObject { ["received"] = received });
            }

            await using var stream = new FileStream(file.Part, FileMode.Open, FileAccess.Write);
            stream.Seek(offset, SeekOrigin.Begin);
            var buffer = new byte[128 * 1024];
            var total = 0L;
            int read;
            while ((read = await Request.Body.ReadAsync(buffer, HttpContext.RequestAborted)) > 0)
            {
                total += read;
                if (total > MaxPiece || offset + total > file.Size)
                {
                    stream.SetLength(offset);
                    return Error("The piece is larger than expected.", 400);
                }

                await stream.WriteAsync(buffer.AsMemory(0, read), HttpContext.RequestAborted);
            }

            await stream.FlushAsync(HttpContext.RequestAborted);
            return Json(new JsonObject { ["received"] = stream.Length });
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return Error("Could not write the file: " + e.Message, 500);
        }
        finally
        {
            session.Lock.Release();
        }
    }

    /// <summary>Gives the complete files their real names and tells Jellyfin to look at them.</summary>
    [HttpPost("{id}/Finish")]
    public async Task<ActionResult> Finish(string id)
    {
        if (!Sessions.TryGetValue(id, out var session))
        {
            return Error("This upload is no longer open. Start it again to resume.", 404);
        }

        await session.Lock.WaitAsync(HttpContext.RequestAborted);
        try
        {
            if (session.Finished)
            {
                return Json(Describe(id, session.Files, []));
            }

            // A retry after a failed rename skips the files already moved.
            var waiting = session.Files.Where(f => System.IO.File.Exists(f.Part) || !System.IO.File.Exists(f.Path)).ToList();
            foreach (var file in waiting)
            {
                if (!System.IO.File.Exists(file.Part) || file.Received != file.Size)
                {
                    return Error("Some files are not complete yet.", 409);
                }

                if (System.IO.File.Exists(file.Path))
                {
                    return Error("A file with this name appeared in the library: " + file.Path, 409);
                }
            }

            foreach (var file in waiting)
            {
                System.IO.File.Move(file.Part, file.Path, false);
            }

            // A change is only picked up inside a folder Jellyfin already knows; an empty library is not one yet.
            if (libraries.FindByPath(session.Location, true) is null)
            {
                libraries.QueueLibraryScan();
            }
            else
            {
                foreach (var file in session.Files)
                {
                    monitor.ReportFileSystemChanged(file.Path);
                }
            }

            session.Finished = true;
            return Json(Describe(id, session.Files, []));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return Error("Could not move the file into the library: " + e.Message, 500);
        }
        finally
        {
            session.Lock.Release();
        }
    }

    /// <summary>The library item for a finished upload, once Jellyfin has scanned it.</summary>
    [HttpGet("{id}/Item")]
    public ActionResult Item(string id)
    {
        if (!Sessions.TryGetValue(id, out var session) || !session.Finished)
        {
            return Error("Unknown upload.", 404);
        }

        var video = session.Files.FirstOrDefault(f => UploadNames.IsVideo(f.Path));
        var item = video is null ? null : libraries.FindByPath(video.Path, false);
        return Json(new JsonObject { ["itemId"] = item?.Id.ToString("N") });
    }

    /// <summary>Cancels: removes the temporary files and the folders that are left empty.</summary>
    [HttpDelete("{id}")]
    public async Task<ActionResult> Cancel(string id)
    {
        if (Sessions.TryGetValue(id, out var session))
        {
            await session.Lock.WaitAsync(HttpContext.RequestAborted);
            try
            {
                if (!session.Finished)
                {
                    Discard(session);
                }

                Sessions.TryRemove(id, out _);
            }
            finally
            {
                session.Lock.Release();
            }
        }

        return Json(new JsonObject { ["ok"] = true });
    }

    private static void Discard(Session session)
    {
        foreach (var file in session.Files)
        {
            try
            {
                System.IO.File.Delete(file.Part);
                for (var folder = Path.GetDirectoryName(file.Part);
                    folder is not null && folder.Length > session.Location.TrimEnd('/', '\\').Length
                        && Directory.Exists(folder) && !Directory.EnumerateFileSystemEntries(folder).Any();
                    folder = Path.GetDirectoryName(folder))
                {
                    Directory.Delete(folder);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
            }
        }
    }

    private static void Sweep()
    {
        foreach (var session in Sessions.Values.Where(s => DateTimeOffset.UtcNow - s.Touched > Idle).ToList())
        {
            if (!session.Finished)
            {
                Discard(session);
            }

            Sessions.TryRemove(session.Id, out _);
        }
    }

    private (List<Target> Files, List<string> Warnings) Build(UploadRequest request)
    {
        var library = libraries.GetVirtualFolders().FirstOrDefault(f => f.ItemId == request.LibraryId);
        var kind = library is null ? null : Kind(library.CollectionType);
        if (library is null || kind is null || !library.Locations.Contains(request.Location))
        {
            throw new Refused("Choose a films or TV shows library.");
        }

        if (!Writable(request.Location))
        {
            throw new Refused($"Jellyfin cannot write to {request.Location}. Check the folder permissions (with Docker, a read-only mount).");
        }

        var title = UploadNames.Clean(request.Title);
        if (title.Length == 0)
        {
            throw new Refused("Choose a title.");
        }

        var files = request.Files ?? [];
        if (files.Length is 0 or > 200 || files.Any(f => f is null || f.Name is null || f.Size <= 0))
        {
            throw new Refused("Choose between 1 and 200 files that are not empty.");
        }

        if (files.FirstOrDefault(f => !UploadNames.IsVideo(f.Name) && !UploadNames.IsSubtitle(f.Name)) is UploadFile other)
        {
            throw new Refused($"Not a video or subtitle file: {other.Name}");
        }

        var series = kind == "tvshows";
        if (!series && files.Count(f => UploadNames.IsVideo(f.Name)) > 1)
        {
            throw new Refused("A film takes one video file, plus its subtitles.");
        }

        var warnings = new List<string>();
        var folder = UploadNames.Folder(title, request.Year);
        var existing = Existing(request, series);
        var root = Path.Combine(request.Location, folder);
        if (series && existing is not null)
        {
            // Keep a show in one folder, whatever it was called before.
            root = existing;
            warnings.Add("Adding to the folder this show already has.");
        }
        else if (existing is not null)
        {
            warnings.Add("This film already seems to be in the library: " + existing);
        }
        else if (!series && Directory.Exists(root) && Directory.EnumerateFiles(root).Any(UploadNames.IsVideo))
        {
            warnings.Add("This folder already holds a video.");
        }

        var targets = new List<Target>();
        foreach (var file in files)
        {
            var directory = root;
            var name = folder;
            if (series)
            {
                if (file.Season is not (>= 0 and <= 200) || file.Episode is < 0 or > 9999 || (file.Season > 0 && file.Episode == 0))
                {
                    throw new Refused($"Give the season and episode of {file.Name}.");
                }

                var season = file.Season.Value;
                directory = SeasonFolder(root, season);
                name = UploadNames.Episode(title, season, file.Episode, file.EpisodeEnd);
                var marker = new Regex($@"S0*{season}[ ._-]*E0*{file.Episode}(?![0-9])", RegexOptions.IgnoreCase);
                if (UploadNames.IsVideo(file.Name) && Directory.Exists(directory)
                    && Directory.EnumerateFiles(directory).Any(p => UploadNames.IsVideo(p) && marker.IsMatch(Path.GetFileName(p))))
                {
                    warnings.Add($"S{season:00}E{file.Episode:00} is already in the library.");
                }
            }

            var extension = Path.GetExtension(file.Name).ToLowerInvariant();
            var suffix = UploadNames.IsSubtitle(file.Name) ? UploadNames.SubtitleSuffix(file.Name) : string.Empty;
            var path = Path.Combine(directory, name + suffix + extension);
            if (System.IO.File.Exists(path))
            {
                throw new Refused("This file is already in the library and will not be replaced: " + path, 409);
            }

            if (targets.Any(t => string.Equals(t.Path, path, StringComparison.OrdinalIgnoreCase)))
            {
                throw new Refused($"Two files would both be named {Path.GetFileName(path)}. Upload one of them, or rename it with its language (.fr, .en).");
            }

            // Size and date in the temporary name: only the very same file resumes it.
            targets.Add(new Target { Path = path, Part = $"{path}.{file.Size}-{file.Modified}{PartSuffix}", Size = file.Size });
        }

        return (targets, warnings);
    }

    /// <summary>The folder (show) or file (film) the library already has for this title id.</summary>
    private string? Existing(UploadRequest request, bool series)
    {
        if (string.IsNullOrWhiteSpace(request.Provider) || string.IsNullOrWhiteSpace(request.ProviderId))
        {
            return null;
        }

        var prefix = Path.TrimEndingDirectorySeparator(request.Location) + Path.DirectorySeparatorChar;
        return libraries.GetItemList(new InternalItemsQuery
        {
            IncludeItemTypes = [series ? BaseItemKind.Series : BaseItemKind.Movie],
            Recursive = true
        })
            .Where(i => i.Path?.StartsWith(prefix, StringComparison.Ordinal) == true
                && i.ProviderIds.Any(p => string.Equals(p.Key, request.Provider, StringComparison.OrdinalIgnoreCase) && p.Value == request.ProviderId))
            .Select(i => i.Path)
            .FirstOrDefault(p => series ? Directory.Exists(p) : System.IO.File.Exists(p));
    }

    /// <summary>"Season 01", or the existing "Season 1".</summary>
    private static string SeasonFolder(string root, int season) =>
        (Directory.Exists(root)
            ? Directory.EnumerateDirectories(root).FirstOrDefault(d => Regex.IsMatch(Path.GetFileName(d), $@"^(season|saison)\s*0*{season}$", RegexOptions.IgnoreCase))
            : null)
        ?? Path.Combine(root, UploadNames.Season(season));

    private static string? Kind(CollectionTypeOptions? type) => type switch
    {
        CollectionTypeOptions.movies => "movies",
        CollectionTypeOptions.tvshows => "tvshows",
        _ => null
    };

    private static bool Writable(string location)
    {
        if (!Directory.Exists(location))
        {
            return false;
        }

        try
        {
            var probe = Path.Combine(location, $".{Guid.NewGuid():N}{PartSuffix}");
            using (new FileStream(probe, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose))
            {
            }

            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    // Some network shares do not report their free space; the upload then fails when the disk is full.
    private static long? Free(string location)
    {
        try
        {
            return new DriveInfo(location).AvailableFreeSpace;
        }
        catch (Exception e) when (e is IOException or ArgumentException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    private static string Gigabytes(long bytes) => $"{bytes / 1e9:0.0} GB";

    private static JsonObject Describe(string? id, List<Target> files, List<string> warnings)
    {
        var list = new JsonArray();
        foreach (var file in files)
        {
            list.Add(new JsonObject
            {
                ["path"] = file.Path,
                ["size"] = file.Size,
                ["received"] = System.IO.File.Exists(file.Path) ? file.Size : file.Received
            });
        }

        return new JsonObject
        {
            ["id"] = id,
            ["pieceSize"] = MaxPiece / 2,
            ["files"] = list,
            ["warnings"] = new JsonArray(warnings.Distinct().Select(w => (JsonNode?)JsonValue.Create(w)).ToArray())
        };
    }

    private ActionResult Guarded(Func<JsonNode> action)
    {
        try
        {
            return Json(action());
        }
        catch (Refused e)
        {
            return Error(e.Message, e.Status);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return Error("Could not write to the library: " + e.Message, 500);
        }
    }

    private ContentResult Json(JsonNode node) => Content(node.ToJsonString(), "application/json");

    private ContentResult Error(string message, int status)
    {
        var result = Json(new JsonObject { ["error"] = message });
        result.StatusCode = status;
        return result;
    }
}
