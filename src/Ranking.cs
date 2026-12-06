using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>The same reading and ranking of releases as search.js, used to choose a replacement when nobody is watching.</summary>
internal static class Ranking
{
    private const double Gigabyte = 1073741824;
    private const string Subtitles = "VOSTFR|SUBFRENCH|VOST|SUBFR|FR SUBS?|FRENCH SUBS?";

    internal sealed record Info(int Resolution, int French, bool Junk);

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
        return new Info(resolution, french, cam || disc);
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

        var minimum = info.Resolution switch { 720 => 1.2, 1080 => 2.0, 2160 => 6.0, _ => 0.0 };
        if (minimum > 0 && past.Runtime > 0 && Num(release["size"]) * 8 / (past.Runtime * 60.0) / 1e6 < minimum)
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
            if (release is null || (release["rejected"] is JsonValue rejected && rejected.TryGetValue<bool>(out var no) && no))
            {
                continue;
            }

            var info = Describe(release);
            var size = Num(release["size"]);
            var level = Level(release, info, past, config);
            var torrent = Text(release["protocol"]) == "torrent";
            if (info.Junk || info.Resolution < 720 || level >= 2 || size <= 0 || size > 30 * Gigabyte
                || (torrent && Num(release["seeders"]) < config.MinSeeders))
            {
                continue;
            }

            var rank = info.Resolution switch { 1080 => 0, 720 => 1, 2160 => 2, _ => 3 };
            var floor = info.Resolution switch { 1080 => 1.5, 720 => 0.7, 2160 => 4.0, _ => 0.0 };
            var key = new[]
            {
                torrent == config.PreferUsenet ? 1 : 0,
                -(double)info.French,
                rank,
                level,
                torrent && Num(release["seeders"]) < 20 ? 1 : 0,
                size < floor * Gigabyte ? 1 : 0,
                size
            };
            if (bestKey is null || Compare(key, bestKey) < 0)
            {
                best = release;
                bestKey = key;
            }
        }

        return best;
    }

    private static int Compare(double[] a, double[] b)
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
