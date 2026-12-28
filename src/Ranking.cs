using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>The same reading and ranking of releases as search.js, used to choose a replacement when nobody is watching.</summary>
internal static class Ranking
{
    private const double Gigabyte = 1073741824;
    private const string Subtitles = "VOSTFR|SUBFRENCH|VOST|SUBFR|FR SUBS?|FRENCH SUBS?";

    internal sealed record Info(int Resolution, int French, bool Junk, int Source, bool Efficient);

    internal static double Num(JsonNode? node) => node is JsonValue value && value.TryGetValue<double>(out var number) ? number : 0;

    internal static string Text(JsonNode? node) => node?.ToString() ?? string.Empty;

    private static bool Has(string pattern, string text) => Regex.IsMatch(text, " (" + pattern + ")(?= )");

    internal static Info Describe(JsonNode release)
    {
        var full = " " + Regex.Replace(Text(release["title"]), @"[._\-\[\]()+]+", " ").ToUpperInvariant() + " ";
        // Only read tags after the year, so words in the movie title do not count.
        var years = Regex.Matches(full, @" (19|20)\d\d(?= )");
        var name = years.Count > 0
            ? full.Substring(full.LastIndexOf(years[years.Count - 1].Value, StringComparison.Ordinal) + 5)
            : full;
        name = " " + name.Trim() + " ";

        var quality = release["quality"]?["quality"];
        var qualityName = Text(quality?["name"]);
        var resolution = (int)Num(quality?["resolution"]);
        if (resolution == 0)
        {
            var found = Regex.Match(name, @" (2160|1080|720|576|480)[PI] ");
            if (found.Success)
            {
                resolution = int.Parse(found.Groups[1].Value);
            }
        }

        var subtitled = Has(Subtitles, name);
        var withoutSubtitles = Regex.Replace(name, " (" + Subtitles + ")(?= )", string.Empty);
        var dubbed = Has("TRUEFRENCH|FRENCH|VFF|VFQ|VFI|VF2|VOF|VF", withoutSubtitles);
        var tagged = release["languages"] is JsonArray languages && languages.Any(l => Text(l?["name"]) == "French");
        var multi = Has("MULTI", name);
        var disc = qualityName == "BR-DISK" || Has("BR DISK|BRDISK|COMPLETE BLURAY|3D|MVC", name);
        var cam = Has("CAM|CAMRIP|HDCAM|TS|HDTS|TELESYNC|TC|TELECINE|SCREENER|DVDSCR", name)
            || qualityName is "CAM" or "TELESYNC" or "TELECINE" or "DVDSCR";
        var french = dubbed || (tagged && !subtitled) ? 2 : multi ? 1 : 0;
        var efficient = Has("AV1|X265|H265|H 265|HEVC", name);
        var source = Has("REMUX|BLURAY|BDRIP|BRRIP", name) ? 0 : Has("WEB DL|WEBDL", name) ? 1 : Has("WEBRIP|WEB", name) ? 2 : Has("HDTV", name) ? 3 : 4;
        return new Info(resolution, french, cam || disc, source, efficient);
    }

    /// <summary>
    /// How well the file size fits what looks good for its resolution, in MB per minute so long and short films score alike.
    /// Band 0 is inside the ideal range (about 2 GB for a 2 hour 1080p film), 3 is far outside it. Ratio is how far outside (1 = inside).
    /// Distance is how far from the middle of the range, and Floor is the size under which the release is starved.
    /// </summary>
    internal static (int Band, double Distance, double Ratio, double PerMinute, double Floor) Fit(JsonNode release, Info info, int runtime)
    {
        var isFull = release["fullSeason"] is JsonValue fs && fs.TryGetValue<bool>(out var full) && full;
        var epCount = release["episodeNumbers"] is JsonArray eps ? eps.Count : 0;
        var episodes = isFull
            ? (Num(release["seasonEpisodeCount"]) is > 0 and var sec ? (int)sec : 10)
            : (epCount > 0 ? epCount : 1);
        var isSeries = release["fullSeason"] is not null || epCount > 0;
        var baseRuntime = runtime > 0 ? runtime : (isSeries ? 45 : 115);
        var perMinute = Num(release["size"]) / 1048576.0 / (baseRuntime * episodes);
        var (low, high, floor) = info.Resolution switch
        {
            1080 => info.Efficient ? (12.5, 24.0, 8.0) : (14.0, 28.0, 11.0),
            720 => info.Efficient ? (8.0, 14.0, 5.0) : (10.0, 18.0, 7.0),
            2160 => (35.0, 70.0, 25.0),
            _ => (0.0, 0.0, 0.0)
        };
        if (low == 0 || perMinute <= 0)
        {
            return (0, 0, 1, perMinute, floor);
        }

        var ratio = perMinute < low ? low / perMinute : perMinute > high ? perMinute / high : 1.0;
        var band = ratio <= 1 ? 0 : ratio <= 1.4 ? 1 : ratio <= 2 ? 2 : 3;
        return (band, Math.Abs(Math.Log(perMinute / Math.Sqrt(low * high))), ratio, perMinute, floor);
    }

    /// <summary>2 = will almost certainly not download, 1 = risky, 0 = nothing known against it.</summary>
    internal static int Level(JsonNode release, Info info, ReleasePickerController.Outcomes past, PluginConfiguration config)
    {
        if (past.Failed.Contains(ReleasePickerController.Normalize(Text(release["title"]))))
        {
            return 2;
        }

        var level = 0;
        var usenet = Text(release["protocol"]) == "usenet";
        var torrent = Text(release["protocol"]) == "torrent";
        var age = Num(release["age"]);
        var hours = usenet && release["ageHours"] is not null ? Num(release["ageHours"]) : age * 24;
        if (usenet && hours < 2)
        {
            level = Math.Max(level, 1);
        }

        if (usenet && config.RetentionDays > 0)
        {
            if (age > config.RetentionDays)
            {
                level = 2;
            }
            else if (age > config.RetentionDays * 0.9)
            {
                level = Math.Max(level, 1);
            }
        }
        else if (usenet && age > 2500)
        {
            level = Math.Max(level, 1);
        }

        var seeders = Num(release["seeders"]);
        if (torrent && seeders == 0)
        {
            level = 2;
        }
        else if (torrent && seeders < config.MinSeeders)
        {
            level = Math.Max(level, 1);
        }

        var fit = Fit(release, info, past.Runtime);
        var isFull = release["fullSeason"] is JsonValue fs && fs.TryGetValue<bool>(out var full) && full;
        var hasKnownEpisodes = !isFull || Num(release["seasonEpisodeCount"]) > 0;
        if (past.Runtime > 0 && hasKnownEpisodes && fit.Floor > 0 && fit.PerMinute < fit.Floor)
        {
            level = Math.Max(level, 1);
        }

        var (bad, total) = past.Indexers.GetValueOrDefault(Text(release["indexer"]));
        if (total >= 5 && (double)bad / total >= 0.4)
        {
            level = Math.Max(level, 1);
        }

        return level;
    }

    internal static double[] Key(JsonNode release, Info info, int level, ReleasePickerController.Outcomes past, PluginConfiguration config)
    {
        var rejected = release["rejected"] is JsonValue rej && rej.TryGetValue<bool>(out var r) && r;
        var failedBefore = past.Failed.Contains(ReleasePickerController.Normalize(Text(release["title"])));
        var fit = Fit(release, info, past.Runtime);
        var torrent = Text(release["protocol"]) == "torrent";
        var seeders = Num(release["seeders"]);
        var age = Num(release["age"]);
        var stale = torrent || !config.PreferFresh ? 0 : age <= 14 ? 0 : age <= 90 ? 1 : age <= 365 ? 2 : age <= 1000 ? 3 : 4;
        var isFull = release["fullSeason"] is JsonValue fs && fs.TryGetValue<bool>(out var full) && full;
        var isSeries = release["fullSeason"] is not null || (release["episodeNumbers"] is JsonArray eps && eps.Count > 0);
        var notFullSeason = isSeries && !isFull ? 1 : 0;
        var rank = info.Resolution switch { 1080 => 0, 720 => 1, 2160 => 2, _ => 3 };

        return
        [
            failedBefore ? 1 : 0,
            rejected ? 1 : 0,
            info.Junk ? 1 : 0,
            info.Resolution >= 720 ? 0 : 1,
            level >= 2 || (torrent && seeders < config.MinSeeders) ? 1 : 0,
            notFullSeason,
            torrent == config.PreferUsenet ? 1 : 0,
            -(double)info.French,
            level,
            rank,
            fit.Band,
            stale,
            info.Source,
            torrent && seeders < 20 ? 1 : 0,
            fit.Distance,
            Num(release["size"])
        ];
    }

    /// <summary>
    /// The release the picker's Best match would put first, among those safe to download without asking:
    /// accepted, not failed before, not CAM or disc, HD, alive, under 30 GB. Null when none qualifies.
    /// </summary>
    internal static JsonNode? Pick(JsonArray releases, ReleasePickerController.Outcomes past, PluginConfiguration config)
    {
        JsonNode? best = null;
        double[]? bestKey = null;
        foreach (var release in releases)
        {
            if (release is null || string.IsNullOrWhiteSpace(Text(release["guid"])) || Num(release["indexerId"]) <= 0
                || (release["rejected"] is JsonValue rejected && rejected.TryGetValue<bool>(out var no) && no))
            {
                continue;
            }

            var info = Describe(release);
            var size = Num(release["size"]);
            var level = Level(release, info, past, config);
            var fit = Fit(release, info, past.Runtime);
            var protocol = Text(release["protocol"]);
            var torrent = protocol == "torrent";
            if (protocol is not ("torrent" or "usenet") || info.Junk || info.Resolution < 720 || level >= 2 || size <= 0 || size > 30 * Gigabyte
                || fit.Ratio > 3 || (torrent && Num(release["seeders"]) < config.MinSeeders))
            {
                continue;
            }

            var key = Key(release, info, level, past, config);
            if (bestKey is null || Compare(key, bestKey) < 0)
            {
                best = release;
                bestKey = key;
            }
        }

        return best;
    }

    internal static int Compare(double[] a, double[] b)
    {
        for (var i = 0; i < a.Length; i++)
        {
            if (a[i] != b[i])
            {
                return a[i] < b[i] ? -1 : 1;
            }
        }

        return 0;
    }
}
