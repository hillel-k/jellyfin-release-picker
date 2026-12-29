# Release Picker

Jellyfin 12 plugin (admins only): search a movie, add it to Radarr, choose the release, download it.

## Install
1. In Jellyfin: **Dashboard → Plugins → Repositories**, add
   `https://github.com/hillel-k/jellyfin-release-picker/releases/latest/download/manifest.json`
2. Install **Release Picker** from the catalog and restart Jellyfin.
3. Open **Release Picker** in the dashboard menu and, on the **Settings** tab, enter the Radarr address and API key, press **Connect**, choose a profile and root folder, then **Save**.

## Search page
Admins also get a **Download with Radarr** row under Jellyfin's search results: click a movie, press **Choose release**, then **Download**. It works in the web client and apps built on it, not in native TV apps. Hard-refresh the browser after installing.

To do this the plugin adds one script tag to the web page as Jellyfin serves it. No file on disk is changed.

## Choosing a release
Filter by FR, MULTi, resolution, Usenet or torrent, maximum size or name; CAM, disc and 3D releases are hidden by default. Sort by best match, French first, size, seeders or age. **Best match** puts accepted releases first, then HD, then Usenet before torrent (switchable: torrents are only a fallback when no usable Usenet release exists), then French audio, then 1080p before 720p and 4K, then releases that look healthy, then **size fit**, then, for Usenet, how recent the post is (up to 2 weeks, 3 months, a year, under 1000 days, older; switchable with *Prefer newer Usenet posts*, because old posts are the ones most often taken down), then source (Blu-ray, then WEB-DL, WEBRip, HDTV), then torrents with 20 or more seeders. Size fit is measured in MB per minute of film, so long and short films score alike: the ideal for 1080p is about 2 GB for a 2 hour film (a little less for x265/HEVC, which needs fewer bytes for the same picture), 720p about 1.2 GB, 4K about 5 GB. Releases far outside that range, either starved or huge, rank last, and the automatic pick ignores them. Last tiebreak: the size closest to the middle of the range. Usenet is selected in the filters by default (it is skipped when a movie has no Usenet release). Set your retention (days), minimum seeders and protocol preference in the plugin settings. Rejected releases and files over 30 GB need a second press. Badges are read from Radarr's data and the release name, so check the name when it matters.

## Health hints
Radarr cannot check whether a Usenet post is complete, so nothing is ever called healthy. Each release shows **Already failed** (it failed before or is blocklisted), **Caution** with the reason (posted under 2 h ago, very old, unusually small, or an indexer whose downloads often fail) or **No known issue**.

## When a download fails

If Radarr or Sonarr refuses a release during the grab, the picker shows the reason on that row and leaves the other versions available. **Download best** and automatic recovery can try the next eligible version within their attempt limits.
The picker follows the submitted release and offers a fresh list when the download fails. For a stalled or import-blocked job, confirm **Cancel, block and choose another release** to replace it. The picker and Requests both show when automatic recovery is waiting, searching, or checking the replacement. They offer a manual choice if recovery stops. For movies, the picker waits for Jellyfin to index the imported file before offering to open it. Open Requests to check progress after closing the picker. If the submission response is lost, the picker checks the queue before offering another attempt.

## Requests page
**Requests** (**Demandes** in French) in Jellyfin's main menu shows history and lists the movies picked through this plugin and their state: waiting, queued, downloading, importing, downloaded or needs attention. They are tracked by a `release-picker` tag in Radarr, so movies added before 1.2.0 appear once you open **Choose release** on them again.

## Upload your own files
The plugin page has an **Upload** tab: pick a films or TV shows library and the title, drop in the video (and subtitle) files, check the folders and names that will be created and press **Upload**.

```
<library>/Title (2024)/Title (2024).mkv
<library>/Show (2020)/Season 01/Show S01E02.mkv
```

Subtitles keep their language from the file name (`film.fr.srt`). Files are sent in 8 MB pieces and written under a temporary name until complete, so proxy size limits do not apply and an interrupted upload resumes: keep the page open and press **Upload** again, or later pick the same title and files. An existing file is never replaced. Jellyfin needs write access to the library folder (with Docker, not a `:ro` mount). Radarr and Sonarr are not told about uploaded files. A temporary `.rpupload` file left by a closed page or a server restart can be deleted by hand.

## API
Admin only. `GET /ReleasePicker/Search?term=<title>` (`q` and `query` also work).

## Library
Radarr imports the file; Jellyfin must see the same folder. In Radarr, add **Settings → Connect → Emby / Jellyfin** to refresh the library on import.

## Good to know
- Movies are added **unmonitored**, so Radarr never picks or upgrades a release on its own.
- No requests from non-admin users.
- The Radarr API key is stored in Jellyfin's plugin configuration.

## Use
This plugin only controls your own Radarr. It ships no content and no indexers. Use it only for content you have the right to download.

## License
[GPL-3.0](LICENSE)

**Automatic retry.** The plugin waits 90 seconds after a confirmed download failure to give Radarr or Sonarr time to recover. It then searches for an eligible replacement, skips releases that already failed, and avoids sending a duplicate while an existing download is active. Sonarr replacements must cover the same known episode set. The extra-attempt limit (default 2) survives plugin restarts. Import-blocked jobs stay in the queue until you choose to replace or cancel them. Configure automatic retry and its limit in plugin settings. **Download best** on a season card requires an eligible full-season pack. Use **Choose release** to select individual episodes.

Clicking a movie on the search page starts the release search at once. The Requests page shows one card per film with its current state and, below, its history grouped by kind (failed, sent, imported).

**Check setup.** The Requests page has a Check setup button. It asks Radarr to test every download client and indexer, and shows the success rate and typical speed of your downloads over the last 30 days, per protocol (Usenet, torrent). Radarr cannot test your Usenet provider itself, so a low Usenet success rate is the sign to look at it.

**Stalled downloads.** On the Requests page the plugin watches how fast each job's remaining size shrinks. It shows the speed (worked out from Radarr's queue, since Radarr does not report one) and only shows a time left next to a real speed; with none it shows "— left". A job that has not moved for 3 minutes becomes **Stalled** with a reason (no peers for torrents, SABnzbd/provider for Usenet) and an **Another version** button that cancels, blocklists and reopens the picker after confirmation. A release sent more than once shows "Attempt N" and, when known, where the earlier try stalled. A failure for which Radarr gave no reason now says how soon after being sent it failed. Radarr's queue does not carry peers or last-activity times, so those cannot be shown without talking to the download client directly.
