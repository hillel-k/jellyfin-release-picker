using System.Text;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.ReleasePicker;

/// <summary>Turns what was picked on the settings page into the names Jellyfin recognizes. The browser never sends a path.</summary>
internal static class UploadNames
{
    private static readonly HashSet<string> Videos = new(StringComparer.OrdinalIgnoreCase)
        { ".mkv", ".mp4", ".m4v", ".avi", ".mov", ".ts", ".m2ts", ".wmv", ".webm", ".mpg", ".mpeg" };

    private static readonly HashSet<string> Subtitles = new(StringComparer.OrdinalIgnoreCase)
        { ".srt", ".ass", ".ssa", ".vtt", ".sub", ".idx", ".sup" };

    private static readonly Dictionary<string, string> Languages = new(StringComparer.OrdinalIgnoreCase)
    {
        ["fr"] = "fr", ["fre"] = "fr", ["fra"] = "fr", ["french"] = "fr", ["vf"] = "fr", ["vff"] = "fr", ["vfq"] = "fr",
        ["en"] = "en", ["eng"] = "en", ["english"] = "en", ["he"] = "he", ["heb"] = "he", ["hebrew"] = "he",
        ["es"] = "es", ["spa"] = "es", ["de"] = "de", ["ger"] = "de", ["deu"] = "de", ["it"] = "it", ["ita"] = "it",
        ["pt"] = "pt", ["por"] = "pt", ["nl"] = "nl", ["dut"] = "nl", ["ru"] = "ru", ["rus"] = "ru",
        ["ar"] = "ar", ["ara"] = "ar", ["ja"] = "ja", ["jpn"] = "ja"
    };

    internal static bool IsVideo(string name) => Videos.Contains(Path.GetExtension(name));

    internal static bool IsSubtitle(string name) => Subtitles.Contains(Path.GetExtension(name));

    /// <summary>A title made safe as one file or folder name on Linux, Windows and network shares.</summary>
    internal static string Clean(string? title)
    {
        var text = (title ?? string.Empty).Replace(": ", " - ", StringComparison.Ordinal);
        text = new string(text.Select(c => char.IsControl(c) || "<>:\"/\\|?*".Contains(c) ? ' ' : c).ToArray());
        text = Regex.Replace(text, @"\s+", " ").Trim().Trim('.').Trim();

        // File systems limit a name to 255 bytes; leave room for the year, the id and the extension.
        var result = new StringBuilder();
        var bytes = 0;
        foreach (var rune in text.EnumerateRunes())
        {
            bytes += rune.Utf8SequenceLength;
            if (bytes > 150)
            {
                break;
            }

            result.Append(rune.ToString());
        }

        return result.ToString().TrimEnd(' ', '.');
    }

    /// <summary>"Title (2024)", or the title alone when the year is unknown.</summary>
    internal static string Folder(string title, int year) => year is >= 1870 and <= 2200 ? $"{title} ({year})" : title;

    internal static string Season(int season) => $"Season {season:00}";

    internal static string Episode(string title, int season, int episode, int episodeEnd) =>
        $"{title} S{season:00}E{episode:00}" + (episodeEnd > episode ? $"-E{episodeEnd:00}" : string.Empty);

    /// <summary>".fr.forced" and the like, read from the end of the original subtitle name.</summary>
    internal static string SubtitleSuffix(string original)
    {
        var tokens = Path.GetFileNameWithoutExtension(original).Split('.', ' ', '_', '-', '[', ']', '(', ')');
        string? language = null;
        var flags = new List<string>();
        // Only the tail counts, so a title word such as "It" is not read as a language.
        foreach (var token in tokens.Where(t => t.Length > 0).Reverse().Take(3))
        {
            var lower = token.ToLowerInvariant();
            if (lower is "forced" or "sdh")
            {
                flags.Insert(0, lower);
            }
            else if (Languages.TryGetValue(lower, out var code))
            {
                language = code;
                break;
            }
            else
            {
                break;
            }
        }

        return (language is null ? string.Empty : "." + language) + string.Concat(flags.Select(f => "." + f));
    }
}
