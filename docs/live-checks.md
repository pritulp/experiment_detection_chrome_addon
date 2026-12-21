# Live checks: Experiment Detector 2.0

Run with `node scripts/live-check.mjs <urls>`: headless Chrome on a throwaway profile, the real `collect()` in the page's main world, the real `analyze()` in Node. Pass 2 pre-installs `src/hook.js` (Deep scan). Each site gets a warm-up visit first, because several sites serve a bot check to a brand-new profile. Date: 2026-12-20, logged out, homepage.

## Vendors (each checked on its own website, where it runs its own product)

| Site | Expected | Got | Result |
|---|---|---|---|
| builder.io | LaunchDarkly (bundled), feature flags | LaunchDarkly 5/5, 8 experiments / 407 flags, in-house weak 1/5 | ✅ |
| optimizely.com | Optimizely Web | Optimizely (Web) 5/5, 1 active experiment with variation name | ✅ |
| vwo.com (→ wingify.com) | VWO | VWO (Testing) 4/5 via `edge.wingify.net/tag` + `_wingify_code` | ✅ after fix |
| kameleoon.com | Kameleoon | Kameleoon (Web Experimentation) 4/5 | ✅ |
| statsig.com | Statsig | Statsig 5/5, 14 experiments / 73 gates (names hashed by Statsig v3) | ✅ |
| posthog.com | PostHog | PostHog 5/5, flags from `$flag_call_reported` | ✅ after fix |
| growthbook.io | GrowthBook | GrowthBook 5/5, 6 experiments / 9 features | ✅ after fix (was a false "mixed") |
| abtasty.com | AB Tasty | Cloudflare bot challenge in headless | ⚠️ not testable headless |
| adobe.com | Adobe Target | page blocked in headless (no stack loaded) | ⚠️ not testable headless |
| dynamicyield.com | Dynamic Yield | page blocked in headless | ⚠️ not testable headless |

## In-house sweep (sites from the user's in-house platform list)

| Site | Got | Notes |
|---|---|---|
| ebay.com | **In-house 4/5**, experiment #348238 | ✅ inline `experiments` array + `GHpre.ghxc` treatments |
| thetrainline.com | **Statsig 3/5**, 7 experiments | Real Statsig SDK on the page, even though Trainline has also been reported to run its own platform |
| booking.com | none | Assignments are server-side; only trace is the marketing-pixel param `exp_rmkt_test=global_on`. Honest "none". |
| airbnb.com | none | Faint traces only (`enable_satori_experiment`, empty `treatmentFlags`), with no assignments. Honest "none". |
| etsy, expedia, wayfair, zalando.de, skyscanner, walmart, yelp | page blocked in headless | ⚠️ Re-check in a real browser with the extension loaded |

## Bugs found by these checks (all fixed, each with a test)

1. VWO's current loader (`edge.wingify.net/tag/<id>.js`, `window._wingify_code`) was missing.
2. GrowthBook's own `experiment_viewed` dataLayer events, and copies of its experiments in unrelated globals, were counted as in-house.
3. Gatsby chunk maps with "experiments" in file paths were read as treatment names.
4. PostHog flags: newer posthog-js keeps only `$flag_call_reported`; flags are now read from it plus `posthog.getFeatureFlag()`.

## Known limitations

- Statsig v3 sends hashed names to the browser, so names show as "Name hidden (hashed by Statsig)".
- statsig.com: a localStorage key `EXP_<hash>` with `web_exp_id` shows as weak in-house (2/5, never in the headline). It is probably Statsig's own web-experiments storage, unconfirmed.
- Vendor docs could not be fetched for VWO (403), Kameleoon (expired cert), Dynamic Yield (DNS) and Adobe at.js (404). Those patterns rest on live checks (VWO, Kameleoon) or are unverified (Adobe Target, Dynamic Yield).
