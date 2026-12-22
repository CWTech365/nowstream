<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packaging/brand/lockup-on-dark.svg">
    <img src="packaging/brand/lockup-on-light.svg" alt="NowStream" width="420">
  </picture>
</p>

<p align="center">
  <b>Live TV from any M3U playlist, in a guide like the one on your set-top box.</b><br>
  It runs on your own computer. Your phone, tablet and TV can watch from it too.
</p>

<p align="center">
  <a href="https://github.com/CWTech365/nowstream/releases/latest"><img src="https://img.shields.io/github/v/release/CWTech365/nowstream?label=version&color=f4b335" alt="Latest version"></a>
  <a href="https://github.com/CWTech365/nowstream/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/CWTech365/nowstream/tests.yml?branch=main&label=tests" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/CWTech365/nowstream" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="#set-it-up">Set it up</a> ·
  <a href="#turn-it-off">Turn it off</a> ·
  <a href="#watch-on-your-phone-tablet-or-tv">Phone, tablet or TV</a> ·
  <a href="#if-something-does-not-work">Help</a> ·
  <a href="#development">Development</a>
</p>

![The NowStream guide, with channels on the left and a lighthouse at sunset playing on the right](docs/images/guide.png)

| Full picture | Logo layout |
| --- | --- |
| ![A channel filling the screen, with its name and controls along the bottom](docs/images/watching.png) | ![The guide with channels shown as a grid of logos](docs/images/grid.png) |

<sub>The channels in these pictures are made up. NowStream does not come with any channels of its own.</sub>

## Set it up

NowStream runs on one computer, and everything else at home watches from it. Start with that computer.

| Your computer | Download |
| --- | --- |
| Windows 10 or 11 (64-bit) | [NowStream-Windows-x64.exe](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Windows-x64.exe) |
| Mac with Apple silicon | [NowStream-macOS-Apple-silicon.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-macOS-Apple-silicon.tar.gz) |
| Linux PC | [NowStream-Linux-x64.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Linux-x64.tar.gz) |
| Raspberry Pi and other 64-bit ARM | [NowStream-Linux-arm64.tar.gz](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Linux-arm64.tar.gz) |

### Windows

1. Open the file you downloaded.
2. If Windows says "Windows protected your PC", choose **More info**, then **Run anyway**. It says this because the file is not code-signed.
3. Press **Install**. You do not need to be an administrator.
4. NowStream opens in its own window. The first time takes up to a minute.
5. Press **Connect playlist** to use the suggested list, or paste the link to your own first.

<img src="docs/images/install.png" alt="A question: Install NowStream? with a box for a desktop shortcut and the buttons Open without installing and Install" width="420">

Next time, open **NowStream** from the Start menu or the desktop. You can delete the file you downloaded.

### Mac

Open Terminal and paste these lines:

```bash
cd ~/Downloads
tar -xzf NowStream-macOS-Apple-silicon.tar.gz
xattr -dr com.apple.quarantine nowstream   # it is not signed by Apple
./nowstream/nowstream
```

NowStream opens in your browser. Next time, only the first and last lines are needed.

### Linux and Raspberry Pi

In a terminal, in the folder you downloaded to:

```bash
tar -xzf NowStream-Linux-*.tar.gz
./nowstream/nowstream
```

Next time, only the last line is needed.

## Turn it off

**On Windows, close the window.** That turns NowStream off, unless you are sharing it with your other devices. Then it keeps running for them, and you turn it off with the power button as below.

**In a browser, closing the page does not stop NowStream.** When you are finished:

<img src="docs/images/off.png" alt="A question: Turn off NowStream? with the buttons Keep watching and Turn off" width="420">

1. On the computer NowStream runs on, open the guide and press the **power button** in the top bar.
2. Press **Turn off**. The page then says "NowStream is off", and you can close it.

If you have already closed the window or page:

- **Windows:** right-click the NowStream icon near the clock and choose **Quit**. It may be behind the small **^** arrow.
- **Mac and Linux:** press Ctrl+C in the terminal window you started it from.

Shutting down the computer stops it too. When NowStream is off, nothing of it is left running and its port is closed. Your channels and favourites are kept for next time.

## Watch on your phone, tablet or TV

You do this once. The computer has to be on, with NowStream running, whenever you watch.

<img src="docs/images/share.png" alt="Settings, showing a code to scan and the address to type" width="420">

1. On the computer, open **Settings** (the cog) and press **Share with my other devices**.
2. If the computer asks about the firewall, choose **Allow** for private networks. NowStream's server is called FrankenPHP, so that is the name you may see.
3. Connect the other device to the same Wi-Fi.
4. Follow the steps for your device:

| Device | What to do |
| --- | --- |
| iPhone or iPad | Point the camera at the code and open the link in Safari. To keep it like an app, press **Share**, then **Add to Home Screen**. |
| Android phone or tablet | Point the camera at the code. Or install [NowStream-Android.apk](https://github.com/CWTech365/nowstream/releases/latest/download/NowStream-Android.apk) and choose **Find my computer**. |
| Android TV | Install the same APK and choose **Find my computer**. |
| Anything else with a web browser | Type the address shown under the code. |

<img src="docs/images/phone.png" alt="NowStream on a phone, with the picture at the top and the channels below" width="260">

**Nothing is installed on an iPhone or iPad.** The computer does the work and Safari shows it, which is why the computer has to stay on.

**You do not need to open a port on your router**, and you should not. There is no login, so anyone who can reach NowStream can use it. Sharing only opens it to your own network; press **Stop sharing** in Settings to close it again. Other devices cannot turn NowStream off or change sharing.

## If something does not work

| What happens | What to do |
| --- | --- |
| A phone cannot open the address | Check it is on the same Wi-Fi and not a guest network, and that the computer is awake with NowStream running. Then check the firewall, below. |
| You closed the Windows firewall question, or chose Cancel | Open **Windows Security**, then **Firewall & network protection**, **Allow an app through firewall**, **Change settings**. Tick **Private** for frankenphp, then OK. Windows may ask again after you update NowStream. |
| The address worked before but not today | Your router may have given the computer a new address. Open Settings on the computer and scan the new code. |
| "Port 1560 is already in use" | Another program is using it, or NowStream is still running. Turn that off, or restart the computer. |
| NowStream opens in the browser instead of a window | Your Windows does not have Microsoft's WebView2. Everything works in the browser too. To get the window, install the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/consumer/) and open NowStream again. |
| A channel does not play | Channels in public lists come and go, and some only work in their own country. Try another, or tick **Hide off air**. |

## Your channels

On first start, paste the link to any M3U playlist. The suggested one is [iptv-org](https://github.com/iptv-org/iptv)'s list of publicly available channels. NowStream reads every channel in it, with logos, categories and countries, and checks for changes every 12 hours.

NowStream does not host or provide any video. It marks channels that failed so you can hide them.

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

<img src="docs/images/theme.png" alt="Making a theme from four colours, with a preview" width="380">

Settings has four ready-made themes. **Make your own** asks for four colours, works out the rest, and warns you if something would be hard to read. Themes you save are offered on every device, and each device remembers which one it uses. To share one, copy its theme code.

**Change the layout** sets how channels are shown (list, logos or compact), where the small picture and categories go, the order of the categories, and the size of everything. Pick the TV size to read it from the sofa. Each device keeps its own layout.

## Update or remove it

To update, download the new version and open it. Your playlists, favourites and themes are kept. On Mac and Linux, turn NowStream off first and delete the old `nowstream` folder before unpacking the new one.

To remove it on Windows, open **Settings**, **Apps**, **Installed apps**, find NowStream and choose **Uninstall**. It asks whether to delete your channels too.

On Mac and Linux, turn it off, then delete the `nowstream` folder and the one with your data. This is where each system keeps the data:

| | Folder |
| --- | --- |
| Windows | `%LOCALAPPDATA%\NowStream` |
| Mac | `~/Library/Application Support/NowStream` |
| Linux | `~/.local/share/nowstream` |

## Settings for the server

Set these as environment variables before starting NowStream.

| Variable | Default | Meaning |
| --- | --- | --- |
| `NOWSTREAM_REFRESH_HOURS` | `12` | How often playlists are checked for changes |
| `NOWSTREAM_FIND_LOGOS` | `true` | Look for another logo when a channel has none, or one on Imgur, which does not serve the UK |
| `NOWSTREAM_ALLOW_PRIVATE_STREAMS` | `false` | Allow playlists and streams from your own network, such as a TV tuner |
| `NOWSTREAM_ALLOWED_HOSTS` | | Extra host names to answer to, separated by commas |

## Development

> **Your application** — created from [`xuple/evolayer-base-starter`](https://github.com/xuple/evolayer-base-starter), **not the public starter.** See `AGENTS.md` / `CLAUDE.md` for agent guidance and the starter→app boundary.

<!-- evolayer-application-profile:start -->
> **Operational profile: application.** Public registration, known demo credentials, and bundled example surfaces are disabled. Regenerate Wayfinder and ontology contracts, run the Starter verification gates, and deliberately update the exact Base pin when adopting a reviewed release.
<!-- evolayer-application-profile:end -->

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

[MIT](LICENSE). The downloads include [FrankenPHP](https://github.com/php/frankenphp) (MIT), [PHP](https://www.php.net/license/) and the libraries they need, and the Windows one includes Microsoft's [WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) SDK (BSD). Channel logos and streams belong to their owners.
