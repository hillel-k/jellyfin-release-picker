# Release Picker

Jellyfin 12 plugin (admins only): search a movie, add it to Radarr, choose the release, download it.

## Install
1. In Jellyfin: **Dashboard → Plugins → Repositories**, add
   `https://github.com/hillel-k/jellyfin-release-picker/releases/latest/download/manifest.json`
2. Install **Release Picker** from the catalog and restart Jellyfin.
3. Open **Release Picker** in the dashboard menu, enter the Radarr address and API key, press **Connect**, choose a profile and root folder, then **Save**.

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
