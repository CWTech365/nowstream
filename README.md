# NowStream

Watch live TV from an M3U playlist, in a guide like the one on your set-top box. NowStream runs on your own computer; phones, tablets and TVs at home open it in a browser or the Android app.

> **Your application** — created from [`xuple/evolayer-base-starter`](https://github.com/xuple/evolayer-base-starter), **not the public starter.** See `AGENTS.md` / `CLAUDE.md` for agent guidance and the starter→app boundary.

<!-- evolayer-application-profile:start -->
> **Operational profile: application.** Public registration, known demo credentials, and bundled example surfaces are disabled. Regenerate Wayfinder and ontology contracts, run the Starter verification gates, and deliberately update the exact Base pin when adopting a reviewed release.
<!-- evolayer-application-profile:end -->

## Download

| Your device | Download |
| --- | --- |
| Windows 10 or 11 (64-bit) | [NowStream-Windows-x64.exe](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Windows-x64.exe) |
| Mac with Apple silicon | [NowStream-macOS-Apple-silicon.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-macOS-Apple-silicon.tar.gz) |
| Linux PC | [NowStream-Linux-x64.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Linux-x64.tar.gz) |
| Raspberry Pi and other 64-bit ARM | [NowStream-Linux-arm64.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Linux-arm64.tar.gz) |
| Android phone, tablet or TV | [NowStream-Android.apk](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Android.apk) |
| iPhone or iPad | Use Safari, see [below](#on-your-phone-tablet-or-tv) |

The phone and TV apps show the NowStream running on your computer, so start with one of the first four.

**Windows.** Open the file. It is not code-signed, so Windows may show "Windows protected your PC": choose **More info**, then **Run anyway**. The first start takes about half a minute. NowStream then opens at `http://127.0.0.1:1560` and stays in the system tray, where you can quit it.

**Mac.** In Terminal, in the folder you downloaded to:

```bash
tar -xzf NowStream-macOS-Apple-silicon.tar.gz
xattr -dr com.apple.quarantine nowstream   # it is not signed by Apple
./nowstream/nowstream
```

There is no download for Intel Macs, because the server NowStream is built on has none.

**Linux.**

```bash
tar -xzf NowStream-Linux-x64.tar.gz
./nowstream/nowstream
```

## Your channels

On first start, paste the link to any M3U playlist. The suggested one is [iptv-org](https://github.com/iptv-org/iptv)'s list of publicly available channels. NowStream reads every channel in it, with logos, categories and countries, and checks for changes every 12 hours.

NowStream does not host or provide any video. Channels in public lists come and go: some are off air, and some only work in their own country. NowStream marks the ones that failed so you can hide them.

| Key | Does |
| --- | --- |
| Up, Down | Next and previous channel |
| Left | Back to the last channel |
| 0 to 9 | Tune to a channel number |
| Esc or G | Open and close the guide |
| F | Full screen |
| M | Mute |
| H | Add to favourites |

## Your colours and layout

Settings has four ready-made themes. **Make your own** asks for four colours, works out the rest, and warns you if something would be hard to read. Themes you save are offered on every device, and each device remembers which one it uses. To share one, copy its theme code.

**Change the layout** sets how channels are shown (list, logos or compact), where the small picture and categories go, the order of the categories, and the size of everything. Pick the TV size to read it from the sofa. Each device keeps its own layout.

## On your phone, tablet or TV

1. On the computer, right-click the NowStream tray icon and turn on **Share on home network**. On Mac and Linux, start it with `./nowstream/nowstream --share`. If the firewall asks, allow private networks.
2. Settings in NowStream now shows an address such as `http://192.168.1.20:1560`.
3. **Android:** install the APK and choose **Find my computer**. **iPhone and iPad:** open the address in Safari, then Share, **Add to Home Screen**. **Anything else:** open the address in a browser.

Anyone on your network can use it while sharing is on, because there is no login. Do not open the port to the internet.

## Settings for the server

Set these as environment variables before starting NowStream.

| Variable | Default | Meaning |
| --- | --- | --- |
| `NOWSTREAM_REFRESH_HOURS` | `12` | How often playlists are checked for changes |
| `NOWSTREAM_FIND_LOGOS` | `true` | Look for another logo when a channel has none, or one on Imgur, which does not serve the UK |
| `NOWSTREAM_ALLOW_PRIVATE_STREAMS` | `false` | Allow playlists and streams from your own network, such as a TV tuner |
| `NOWSTREAM_ALLOWED_HOSTS` | | Extra host names to answer to, separated by commas |

Your playlists and favourites are kept in `%LOCALAPPDATA%\NowStream\data` on Windows, `~/Library/Application Support/NowStream` on Mac and `~/.local/share/nowstream` on Linux. To uninstall, delete that folder and the download (on Windows, all of `%LOCALAPPDATA%\NowStream`).

## Development

NowStream is a Laravel, React and Inertia app on [EvoLayer Base](https://evodevops.com/evolayer-base/docs). You need PHP 8.4 or newer, Composer and Node 24.

```bash
composer install && npm install
cp .env.example .env && php artisan key:generate
touch database/database.sqlite && php artisan migrate
composer dev
```

| Where | What |
| --- | --- |
| `app/Support/Iptv` | Playlist parser, importer, logo finder, stream relay |
| `app/Http/Controllers/Tv`, `routes/tv.php` | Guide and relay endpoints |
| `resources/js/pages/player.tsx`, `resources/js/components/tv` | The TV interface |
| `resources/js/lib/playback.ts` | Chooses how to play each channel |
| `packaging` | The downloads, built and tried by `.github/workflows/release.yml` |

A browser plays a channel directly when it can. When the channel's server does not allow that, needs special headers, or only speaks plain http, the same stream goes through NowStream's relay.

Run `composer test`, `npm run types:check`, `composer lint:check`, `npm run lint:check` and `npm run format:check` before sending a change. On Windows, EvoLayer's own profile tests fail because it does not support changing managed files there; they pass on Linux and in CI.

## Licence

[MIT](LICENSE). The downloads include [FrankenPHP](https://github.com/php/frankenphp) (MIT), [PHP](https://www.php.net/license/) and the libraries they need. Channel logos and streams belong to their owners.
