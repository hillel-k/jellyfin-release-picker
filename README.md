# Release Picker

Jellyfin 12 plugin (admins only): search a movie, add it to Radarr, choose the release, download it.

## Install
1. Open the latest successful **build** run under Actions and download the `ReleasePicker_1.0.0.0` artifact.
2. Unzip `Jellyfin.Plugin.ReleasePicker.dll` into `<jellyfin config>/plugins/ReleasePicker_1.0.0.0/`.
3. Restart Jellyfin. **Release Picker** appears under Plugins in the dashboard menu.
4. Enter the Radarr address and API key, press **Connect**, choose a profile and root folder, then **Save**.

## Library
Radarr imports the file; Jellyfin must see the same folder. In Radarr, add **Settings → Connect → Emby / Jellyfin** to refresh the library on import.

## Good to know
- Movies are added **unmonitored**, so Radarr never picks or upgrades a release on its own.
- Movies only, no series. No requests from non-admin users.
- The Radarr API key is stored in Jellyfin's plugin configuration.
