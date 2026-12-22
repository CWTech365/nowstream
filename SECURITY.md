# Security

Please report a vulnerability privately with GitHub's **Report a vulnerability** button on the Security tab, not in a public issue. Only the latest release gets fixes.

What to know before running NowStream:

- There is no login. By default only the computer it runs on can connect. "Share on home network" (or `--share`) lets anyone on your network use it, so do not forward its port to the internet.
- The server fetches playlists and streams for you. It refuses addresses inside your own network unless `NOWSTREAM_ALLOW_PRIVATE_STREAMS=true`, and its relay only follows links it signed itself.
- Playlist links from paid providers often contain a login. NowStream stores the link in its local database and shows only the host name.
- Problems in EvoLayer Base itself belong to [`xuple/evolayer-base`](https://github.com/xuple/evolayer-base).
