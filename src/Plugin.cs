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
}

public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    public Plugin(IApplicationPaths paths, IXmlSerializer xml) : base(paths, xml) => Instance = this;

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
        },
        // Listed second: the plugin's Settings link opens the first menu page.
        new PluginPageInfo
        {
            Name = "ReleaseRequests",
            DisplayName = "Release Requests",
            EnableInMainMenu = true,
            EmbeddedResourcePath = "Jellyfin.Plugin.ReleasePicker.requests.html"
        }
    };
}
