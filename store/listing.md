# Chrome Web Store listing: Experiment Detector 2.0.0

Package: `dist/experiment-detector-2.0.0.zip` (build with `bash scripts/package.sh`).
Screenshots (1280×800): `store/screenshot-summary.png`, `store/screenshot-evidence.png` (re-render from `store/shot.html`).

## Store listing tab

**Summary** (from the manifest, 132 characters max):
See which experimentation and feature-flag platforms a website runs: third-party vendors or an in-house platform.

**Description** (plain text; paste as is):

```
See how any website experiments

Experiment Detector shows which A/B testing, feature-flag and product-experimentation platforms a website runs, and whether it uses a third-party vendor or a platform built in-house. One click on the toolbar icon gives you a clear answer, the evidence behind it, and the site's analytics and marketing stack.

What you see
• A clear verdict: the platform the site runs, labeled Third-party, Built in-house, or both.
• Signal bars that show how strong the evidence is, from weak signal to strong evidence.
• An experimentation check across feature flags, web A/B testing, product experimentation and in-house tooling.
• The evidence: each signal rated strong, medium or weak, such as the vendor's script, its cookies or its network calls.
• The experiments and feature flags your browser was assigned, with their names, IDs and the variant you got, kept in separate tabs.
• The site's marketing and analytics stack: analytics, CDP, tag manager, session replay, marketing pixels and consent tools.

What it detects (38 experimentation platforms)
• Web A/B testing: Optimizely Web, VWO, AB Tasty, Kameleoon, Adobe Target, Dynamic Yield, Convert, Monetate, SiteSpect, ABlyft, Webtrends Optimize, Mutiny, Intellimize, Unbounce Smart Traffic, Omniconvert, Oracle Maxymiser, Evolv AI, Conductrics, Varify.io.
• Feature flags: LaunchDarkly, Split (Harness FME), Flagsmith, Unleash, ConfigCat, DevCycle, Flipt, CloudBees Feature Management, Firebase Remote Config, AWS AppConfig, Vercel Flags, Hypertune.
• Product experimentation: Statsig, Eppo, GrowthBook, PostHog, Amplitude Experiment, Optimizely Feature Experimentation, ABsmartly.
• In-house platforms: experiment data the site serves itself, with no vendor script behind it.
• Marketing and analytics stack (37 tools): Google Analytics, Adobe Analytics, Amplitude, Mixpanel, Segment, Google Tag Manager, Adobe Launch, Tealium, Hotjar, FullStory, Microsoft Clarity, HubSpot, Marketo, OneTrust and more.

Great for
• Marketers: see how other companies test and personalize their sites.
• Product managers: understand how a product team ships and tests features.
• Developers and QA: check whether odd behavior comes from an active experiment or flag.
• UX designers: see which variant of a page you are looking at.
• Analysts: understand a site's experimentation and analytics setup.

How it works
When you click the icon, the extension scans the current page for the signatures of known platforms: their scripts, the variables they create, their cookies and local storage entries, and their network calls. It reads the experiment and flag data those tools expose to your browser and rates how strong each signal is.

Deep scan (optional)
Some sites bundle their tools into their own code or load assignments before you click. Deep scan catches more on those sites. Turning it on asks Chrome for permission to read the sites you visit, so the extension can notice experiment and flag responses from page load onward. It is off by default. Turning it off removes the permission. Reload a page once after turning it on.

A note on accuracy
Detection is based on what a site exposes to the browser, so results are informational. A site can hide its tools, and some vendors hide experiment names. Experiments that run only on a site's servers leave little trace. For the same reason, a vendor SDK that runs only on a site's servers looks the same as an in-house platform, and in-house results say so.

Privacy
All analysis happens on your computer. Nothing is collected, stored remotely or sent anywhere. The only setting saved is whether Deep scan is on. Long or sensitive values such as emails, IP addresses and tokens are never displayed. Without Deep scan, the extension runs only on the current tab, when you click its icon.

Credits
Extension icons: Ab test icons created by nangicon - Flaticon
```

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
