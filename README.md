# Release Picker

Jellyfin 12 plugin (admins only): search a movie, add it to Radarr, choose the release, download it.

## Install
1. In Jellyfin: **Dashboard → Plugins → Repositories**, add
   `https://github.com/hillel-k/jellyfin-release-picker/releases/latest/download/manifest.json`
2. Install **Release Picker** from the catalog and restart Jellyfin.
3. Open **Release Picker** in the dashboard menu, enter the Radarr address and API key, press **Connect**, choose a profile and root folder, then **Save**.

## Search page
Admins also get a **Download with Radarr** row under Jellyfin's search results: click a movie, press **Choose release**, then **Download**. It works in the web client and apps built on it, not in native TV apps. Hard-refresh the browser after installing.

To do this the plugin adds one script tag to the web page as Jellyfin serves it. No file on disk is changed.

## Choosing a release
Filter by FR, MULTi, resolution, maximum size or name; CAM, disc and 3D releases are hidden by default. Sort by best match, French first, size, seeders or age. **Best match** puts accepted releases first, then HD, then French audio, then 1080p before 720p and 4K, then the smallest file that is not suspiciously small. Rejected releases and files over 30 GB need a second press. Badges are read from Radarr's data and the release name, so check the name when it matters.

## Requests page
**Requests** (**Demandes** in French) in Jellyfin's main menu shows history and lists the movies picked through this plugin and their state: waiting, queued, downloading, importing, downloaded or needs attention. They are tracked by a `release-picker` tag in Radarr, so movies added before 1.2.0 appear once you open **Choose release** on them again.

## API
Admin only. `GET /ReleasePicker/Search?term=<title>` (`q` and `query` also work).

## Library
Radarr imports the file; Jellyfin must see the same folder. In Radarr, add **Settings → Connect → Emby / Jellyfin** to refresh the library on import.

## Good to know
- Movies are added **unmonitored**, so Radarr never picks or upgrades a release on its own.
- Movies only, no series. No requests from non-admin users.
- The Radarr API key is stored in Jellyfin's plugin configuration.

## Use
This plugin only controls your own Radarr. It ships no content and no indexers. Use it only for content you have the right to download.

## License
[GPL-3.0](LICENSE)
