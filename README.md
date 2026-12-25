# Off-Duty Slip

[Open Off-Duty Slip](https://peterkuo.github.io/off-duty-slip/) · [All apps directory](https://peterkuo.github.io/webApps/)

A quiet vintage thermal receipt printer for iPhone, iPad, Android phones and tablets, and desktop browsers.

- **Off Duty:** Write 1–3 things you left undone or set aside today. Press and hold the vermilion stamp to feed out a thermal slip with subtle synthesized paper-feed sound. It simply prints *"That’s enough for today."*
- **Small Proofs:** Record 1–3 ordinary things (like eating lunch on time) and print a dated, numbered sawtooth stub.
- **No streaks:** There are no streak counters, charts, or guilt-inducing reminders.
- **Clean PNG export:** Tear off a slip and save a crisp, high-DPI PNG free of browser chrome or buttons.
- **Zero uploads & optional Clear on tab close:** Entries stay strictly in your browser. Enable **Clear on tab close** to keep entries in memory only and wipe them when you leave.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/off-duty-slip/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, entries, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** inside the installed app to upgrade it. If you have an active draft or print in progress, finish it or reopen after updating. Both modes keep their last complete copy offline. Clearing site data can remove cached versions.

With the page focused, press **Ctrl+S**, **⌘S**, or open **? → Download offline HTML** to save a standalone single-file copy that stays on the downloaded version even online.

For **iPhone and iPad**, open the site in Safari and choose **Share → Add to Home Screen**. For **Android phones and tablets**, open the site in Chrome and choose **⋮ → Install** or **Add to Home screen**. Launch once online to cache the app.

Automatic language detection uses the browser’s primary language, falling back to English if unsupported. The app ships with complete `en` and `zh-TW` copy plus 18 localized interface and system help shells.

## Version history

Open Help (`?`) and expand **Version history** while online to inspect archived releases when available. The current first release (`v001 · Beta`) has no earlier versions yet.

## Development

Requires Node.js 22.15+ (or 24+) and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). Static and chaos smoke checks live in the sibling `webapp-kit` (`stability-lint.mjs` and `stability-smoke.mjs`).

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
