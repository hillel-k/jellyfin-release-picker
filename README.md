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
Filter by FR, MULTi, resolution, Usenet or torrent, maximum size or name; CAM, disc and 3D releases are hidden by default. Sort by best match, French first, size, seeders or age. **Best match** puts accepted releases first, then HD, then Usenet before torrent (switchable: torrents are only a fallback when no usable Usenet release exists), then French audio, then 1080p before 720p and 4K, then releases that look healthy, then **size fit**, then, for Usenet, how recent the post is (up to 2 weeks, 3 months, a year, under 1000 days, older; switchable with *Prefer newer Usenet posts*, because old posts are the ones most often taken down), then source (Blu-ray, then WEB-DL, WEBRip, HDTV), then torrents with 20 or more seeders. Size fit is measured in MB per minute of film, so long and short films score alike: the ideal for 1080p is about 2 GB for a 2 hour film (a little less for x265/HEVC, which needs fewer bytes for the same picture), 720p about 1.2 GB, 4K about 5 GB. Releases far outside that range, either starved or huge, rank last, and the automatic pick ignores them. Last tiebreak: the size closest to the middle of the range. Usenet is selected in the filters by default (it is skipped when a movie has no Usenet release). Set your retention (days), minimum seeders and protocol preference in the plugin settings. Rejected releases and files over 30 GB need a second press. Badges are read from Radarr's data and the release name, so check the name when it matters.

## Health hints
Radarr cannot check whether a Usenet post is complete, so nothing is ever called healthy. Each release shows **Already failed** (it failed before or is blocklisted), **Caution** with the reason (posted under 2 h ago, very old, unusually small, or an indexer whose downloads often fail) or **No known issue**.

## When a download fails
The picker follows a grab for five minutes and offers another release if it fails. Requests can cancel or block a stuck download, mark an imported file as bad, and shows Radarr's warnings.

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

**Automatic retry.** When a download requested through the picker fails, the plugin checks Radarr every minute and sends the next best release by itself (same ranking as Best match, never CAM or disc, nothing over 30 GB, never one that failed before). It waits 90 seconds first so Radarr's own re-download can act, skips movies already downloading, and stops after the number of extra attempts you set (default 2). Turn it off in the settings. Failures from before you installed this version are ignored.

Clicking a movie on the search page starts the release search at once. The Requests page shows one card per film with its current state and, below, its history grouped by kind (failed, sent, imported).

**Check setup.** The Requests page has a Check setup button. It asks Radarr to test every download client and indexer, and shows the success rate and typical speed of your downloads over the last 30 days, per protocol (Usenet, torrent). Radarr cannot test your Usenet provider itself, so a low Usenet success rate is the sign to look at it.

**Stalled downloads.** On the Requests page the plugin watches how fast each job's remaining size shrinks. It shows the speed (worked out from Radarr's queue, since Radarr does not report one) and only shows a time left next to a real speed; with none it shows "— left". A job that has not moved for 3 minutes becomes **Stalled** with a reason (no peers for torrents, SABnzbd/provider for Usenet) and an **Another version** button that cancels, blocklists and reopens the picker. A release sent more than once shows "Attempt N" and, when known, where the earlier try stalled. A failure for which Radarr gave no reason now says how soon after being sent it failed. Radarr's queue does not carry peers or last-activity times, so those cannot be shown without talking to the download client directly.

**Uploads.** The plugin page has an Upload section. An **NZB or torrent file** is held for ten minutes at a random link so Radarr can download it (set the *Jellyfin address as Radarr reaches it*), and Radarr is asked to take it through its release push; the movie must already be in Radarr and the release name must let Radarr recognise it. A **movie file** is saved in the *upload folder* you set (and the same folder as Radarr sees it), then Radarr is asked to import it and move it into your library. Only .nzb, .torrent and common video files are accepted, and only admins can upload. These two features rely on Radarr's release-push and import-scan commands; if Radarr refuses a file the reason is shown.

