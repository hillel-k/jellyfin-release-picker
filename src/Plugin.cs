using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.ReleasePicker;

public class PluginConfiguration : BasePluginConfiguration
{
    public string RadarrUrl { get; set; } = string.Empty;
    public string ApiKey { get; set; } = string.Empty;
    public int QualityProfileId { get; set; }
    public string RootFolderPath { get; set; } = string.Empty;
    public string SonarrUrl { get; set; } = string.Empty;
    public string SonarrApiKey { get; set; } = string.Empty;
    public int SonarrQualityProfileId { get; set; }
    public string SonarrRootFolderPath { get; set; } = string.Empty;
    // Ranking: how long the Usenet provider keeps posts, the fewest seeders worth trusting, and which protocol wins a tie.
    public int RetentionDays { get; set; } = 3000;
    public int MinSeeders { get; set; } = 5;
    public bool PreferUsenet { get; set; } = true;
    // Among Usenet posts of the same size fit, the newer one first: old posts are the ones most often removed.
    public bool PreferFresh { get; set; } = true;
    // When a download fails, send the next best release without waiting for someone to open the picker.
    public bool AutoRetry { get; set; } = true;
    public int MaxRetries { get; set; } = 2;
}

public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths paths, IXmlSerializer xml) : base(paths, xml)
    {
        Instance = this;
    }

    public static Plugin? Instance { get; private set; }

    public override string Name => "Release Picker";

    public override Guid Id => Guid.Parse("7b0f5c1e-3a52-4d8e-9c6a-2f4b8e1d9a37");

    public IEnumerable<PluginPageInfo> GetPages() => new[]
    {
        new PluginPageInfo
        {
            // Same as the plugin name, like other plugins, so configurationpage?name=Release%20Picker works.
            Name = Name,
            DisplayName = "Release Picker",
            EnableInMainMenu = true,
            EmbeddedResourcePath = "Jellyfin.Plugin.ReleasePicker.page.html"
        }
    };
}
