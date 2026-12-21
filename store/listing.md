# Chrome Web Store listing: Experiment Detector 2.0.0

Package: `dist/experiment-detector-2.0.0.zip` (build with `bash scripts/package.sh`).
Screenshots (1280×800): `store/screenshot-summary.png`, `store/screenshot-evidence.png` (re-render from `store/shot.html`).

## Store listing tab

**Summary** (from the manifest, 132 characters max):
See which experimentation and feature-flag platforms a website runs: third-party vendors or an in-house platform.

**Description:**

Experiment Detector shows how any website experiments. Click the icon on a page to see which A/B testing, feature-flag and product-experimentation platforms it runs, and whether it uses a third-party vendor or an in-house platform.

What you see
• A clear verdict: the platform the site runs, labeled Third-party, Built in-house, or both, with signal bars showing how strong the evidence is.
• An experimentation check across feature flags / gating, web A/B testing, product experimentation and in-house tooling.
• The evidence: each signal rated strong, medium or weak, plus the experiments and feature flags this browser was assigned.
• The site's marketing and analytics stack: analytics, CDP, tag manager, session replay, marketing and consent tools.

What it detects
• Web A/B testing: Optimizely Web, VWO, AB Tasty, Kameleoon, Convert, Adobe Target, Dynamic Yield, Monetate, SiteSpect and more.
• Feature flags: LaunchDarkly, Split (Harness FME), Flagsmith, Unleash, ConfigCat, DevCycle, Firebase Remote Config and more.
• Product experimentation: Statsig, Eppo, GrowthBook, PostHog, Amplitude Experiment, Optimizely Feature Experimentation and more.
• In-house platforms: first-party experiment data with no vendor script behind it. A vendor SDK that runs only on a site's servers looks the same from the browser, so in-house results say so.

Deep scan (optional)
Some sites bundle their tools into their own code. Turning on Deep scan asks Chrome for permission to read sites, so the extension can notice experiment and flag responses from page load onward. It is off by default and can be turned off at any time, which removes the permission.

Privacy
All analysis happens on your computer. Nothing is collected, stored remotely or sent anywhere. The only setting saved is whether Deep scan is on.

**Category:** Developer Tools (keep the existing category if it differs).
**Language:** English.

## Privacy practices tab

**Single purpose:**
Show which experimentation, feature-flag and analytics platforms the current website uses, and whether its experimentation platform is third-party or in-house.

**Permission justifications:**
- `activeTab`: reads the current tab only when the user clicks the extension icon, to scan that page.
- `scripting`: runs the scanning function in the current page (after the user clicks) to read the page's experimentation and analytics signals, such as vendor scripts, page variables and cookie names.
- `storage`: saves one setting, whether Deep scan is on.
- Host permission `<all_urls>` (optional, requested at runtime only when the user turns on Deep scan): registers a script at page load that notices experiment and feature-flag network responses, which some sites fetch before the user clicks. It is removed when Deep scan is turned off.

**Remote code:** No, I am not using remote code. All code ships in the package.

**Data usage:** the extension does not collect or transmit any user data. Tick none of the data categories.

**Certifications** (the developer ticks these):
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL** (optional when no data is collected): https://github.com/pritulp/experiment_detection_chrome_addon#privacy
