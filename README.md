# Experiment Detector

A Chrome extension that shows how any website experiments. Open it on a site to see which experimentation and feature-flag platforms it runs, whether third-party vendors or an **in-house** platform. It also shows the site's marketing and analytics stack.

## What you see

- **Summary:** the experimentation platform the site runs (a named vendor, an in-house platform, or both), labeled Third-party / Built in-house, with signal bars showing how strong the evidence is.
- **Experimentation check:** Feature flags / gating, Web A/B testing, Product experimentation, In-house tooling.
- **Evidence:** how we know (each signal rated strong, medium or weak), plus the experiments and flags this browser was assigned.
- **Marketing & analytics stack:** analytics, CDP, tag manager, session replay, marketing and consent tools.

## What it detects

**Web A/B testing:** Optimizely Web, VWO, AB Tasty, Kameleoon, Convert, Adobe Target, Dynamic Yield, Monetate, SiteSpect, ABlyft, Webtrends Optimize, Mutiny, Intellimize, Unbounce Smart Traffic, Omniconvert, Oracle Maxymiser, Evolv AI, Conductrics, Varify.io, Google Optimize (sunset).

**Feature flags / gating:** LaunchDarkly, Split (Harness FME), Flagsmith, Unleash, ConfigCat, DevCycle, Flipt, CloudBees Feature Management, Firebase Remote Config, AWS AppConfig / Evidently, Vercel Flags, Hypertune.

**Product experimentation:** Statsig, Eppo, GrowthBook, PostHog, Amplitude Experiment, Optimizely Feature Experimentation, AB Tasty Feature Experimentation (Flagship), Kameleoon Full Stack, VWO Feature Management, ABsmartly.

**In-house platforms:** first-party experiment data with no vendor behind it. Examples are experiment/variant lists embedded in the page, experiment variables on `window`, the site's own assignment API (with Deep scan), and exposure events in the dataLayer. Detection uses page signals only, never the site's domain name. A vendor SDK that runs only on the site's servers looks the same from the browser, so an in-house verdict carries that caveat.

## Deep scan

Some sites bundle their vendor SDK into their own code or fetch assignments from their own servers. **Deep scan** (the toggle in the footer) asks Chrome for permission to read all sites. While it's on, a small script records experiment and flag network responses from page load onward. Reload a page once after turning it on. Turn it off at any time; the permission is removed with it.

## Privacy

All analysis happens locally in your browser. Nothing is collected, stored remotely or transmitted. The only setting saved is whether Deep scan is on. Long or sensitive values (lists, IPs, emails, tokens) are never displayed.

## Install (development)

1. `chrome://extensions` → enable **Developer mode**
2. **Load unpacked** → select this folder

## Development

```bash
npm test                                   # unit tests (Node 20+, no dependencies)
bash scripts/package.sh                    # builds dist/experiment-detector-<version>.zip
node scripts/live-check.mjs <url> [<url>]  # runs the real pipeline on live sites in headless Chrome
```

`test/pages/preview.html` renders the popup from test fixtures. Serve the repo root (`python3 -m http.server`) and open it.

## Credits

- Extension icons: [Ab test icons created by nangicon - Flaticon](https://www.flaticon.com/free-icons/ab-test)
- By [Pritul Patel](https://www.linkedin.com/in/pritul-patel)

## License

MIT License
