# Releasing NowStream

1. Run the verification suite in [`AGENTS.md`](AGENTS.md) and check playback in a real browser: tune in, zap, type a number, open the guide, and look at the phone layout.
2. Run the `release` workflow by hand. It builds every download and starts each one without publishing.
3. Tag the commit `vX.Y.Z` and push the tag. The same workflow then publishes the release.

To update FrankenPHP, change the version in `.github/workflows/release.yml` and the checksums in `packaging/frankenphp.sha256`. GitHub shows the checksum of each file on FrankenPHP's release page. The bundled PHP must be a version `composer.lock` supports.
