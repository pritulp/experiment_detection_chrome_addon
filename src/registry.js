// Vendor + stack registry. Data only: patterns are best-effort from each vendor's
// public SDK/CDN behaviour; tier-1 vendors are covered by fixture tests.
//
// Vendor fields:
//   categories  default product's categories: 'flags' | 'web_ab' | 'product_exp'
//   products    sister products; `hints` are regexes tested against signal details to tell them apart
//   globals     window properties the SDK defines
//   scripts     regexes for script/resource URLs that load the SDK
//   endpoints   network endpoints the SDK calls ({match, method, parser})
//   storage     regexes for localStorage/sessionStorage keys
//   cookies     regexes for cookie names
//   dom         CSS selectors the SDK leaves in the page
//   parser      name of the item extractor in parsers.js (or null)

function vendor(v) {
  return {
    products: [], globals: [], scripts: [], endpoints: [], storage: [], cookies: [], dom: [],
    parser: null, tier: 2, ...v,
  };
}

export const VENDORS = [
  // ---------- Tier 1 ----------
  vendor({
    id: 'optimizely', name: 'Optimizely', mono: 'Op', color: '#0037ff', tier: 1,
    categories: ['web_ab'],
    products: [
      { id: 'web', name: 'Optimizely Web', categories: ['web_ab'], hints: [/cdn\.optimizely\.com\/js\//i, /^optimizely$/, /^optimizelyEdge$/, /optimizelyEndUserId/] },
      { id: 'fx', name: 'Optimizely Feature Experimentation', categories: ['flags', 'product_exp'], hints: [/datafiles\//i, /optimizelyDatafile|optimizelyClient|optimizelySdk|optimizely-sdk|@optimizely/i] },
    ],
    globals: ['optimizely', 'optimizelyEdge', 'optimizelySdk', 'optimizelyDatafile', 'optimizelyClient'],
    scripts: [/cdn\.optimizely\.com\//i, /optimizely-sdk|@optimizely\/(react-sdk|optimizely-sdk)/i],
    endpoints: [
      { match: /cdn\.optimizely\.com\/datafiles\/[^/?]+\.json/i, method: 'GET', parser: 'optimizely' },
      { match: /logx\.optimizely\.com/i, method: 'POST', parser: null },
    ],
    storage: [/^optimizely_data\$\$/],
    cookies: [/^optimizelyEndUserId$/, /^optimizelySession$/],
    parser: 'optimizely',
  }),
  vendor({
    id: 'vwo', name: 'VWO', mono: 'VW', color: '#e32c33', tier: 1,
    categories: ['web_ab'],
    products: [
      { id: 'web', name: 'VWO Testing', categories: ['web_ab'], hints: [/visualwebsiteoptimizer|_vwo_code|_vis_opt|_wingify_code|edge\.wingify\.net\/tag/i] },
      { id: 'fme', name: 'VWO Feature Management', categories: ['flags', 'product_exp'], hints: [/vwo-(fme|fullstack)|vwo-(js|node)-sdk|vwo-fme/i] },
    ],
    globals: ['_vwo_code', '_vwo_exp', '_vwo_exp_ids', 'VWO', '_vis_opt_queue', '_wingify_code'],
    scripts: [/dev\.visualwebsiteoptimizer\.com/i, /\.visualwebsiteoptimizer\.com/i, /edge\.wingify\.net\/tag\//i, /vwo-(js|fme)-sdk/i],
    storage: [/^_vwo/i, /^vwo_/i, /^_wingify/i],
    cookies: [/^_vwo_uuid/, /^_vis_opt_/, /^_vwo_/],
    dom: ['#_vis_opt_path_hides', '#vwoCode'],
    parser: 'vwo',
  }),
  vendor({
    id: 'abtasty', name: 'AB Tasty', mono: 'AB', color: '#5b2dee', tier: 1,
    categories: ['web_ab'],
    products: [
      { id: 'web', name: 'AB Tasty', categories: ['web_ab'], hints: [/try\.abtasty\.com|^ABTasty$|^_abtasty$|^ABTastyData$/] },
      { id: 'flagship', name: 'AB Tasty Feature Experimentation (Flagship)', categories: ['flags', 'product_exp'], hints: [/flagship/i] },
    ],
    globals: ['ABTasty', 'ABTastyData', '_abtasty'],
    scripts: [/try\.abtasty\.com/i, /\.abtasty\.com\//i, /flagship\.io/i],
    endpoints: [{ match: /decision\.flagship\.io\//i, method: 'POST', parser: null }],
    storage: [/^ABTasty/],
    cookies: [/^ABTasty/],
    parser: 'abtasty',
  }),
  vendor({
    id: 'kameleoon', name: 'Kameleoon', mono: 'Ka', color: '#25c16f', tier: 1,
    categories: ['web_ab'],
    products: [
      { id: 'web', name: 'Kameleoon Web Experimentation', categories: ['web_ab'], hints: [/\.kameleoon\.(eu|io)\/.*engine|^Kameleoon$/i] },
      { id: 'fullstack', name: 'Kameleoon Full Stack', categories: ['flags', 'product_exp'], hints: [/client-config|kameleoon.*(sdk|feature)/i] },
    ],
    globals: ['Kameleoon', 'kameleoonQueue', 'kameleoonS'],
    scripts: [/\.kameleoon\.(eu|io|com)\//i],
    endpoints: [{ match: /client-config\.kameleoon\.(com|eu|io)\//i, method: 'GET', parser: 'kameleoon' }],
    storage: [/^kameleoon/i],
    cookies: [/^kameleoonVisitorCode$/],
    parser: 'kameleoon',
  }),
  vendor({
    id: 'adobe_target', name: 'Adobe Target', mono: 'AT', color: '#fa0f00', tier: 1,
    categories: ['web_ab'],
    globals: ['targetGlobalSettings', 'mboxCreate', '__target_telemetry'],
    scripts: [/\.tt\.omtrdc\.net/i, /\/at\.js(\?|$)/i, /\/mbox\.js(\?|$)/i],
    endpoints: [{ match: /\.tt\.omtrdc\.net\/rest\/v1\/delivery/i, method: 'POST', parser: 'adobe_target' }],
    cookies: [/^mbox$/, /^at_check$/],
    dom: ['#at-body-style'],
    parser: 'adobe_target',
  }),
  vendor({
    id: 'dynamic_yield', name: 'Dynamic Yield', mono: 'DY', color: '#1d2b36', tier: 1,
    categories: ['web_ab'],
    globals: ['DY', 'DYO'],
    scripts: [/cdn(-eu)?\.dynamicyield\.com/i, /\.dynamicyield\.com\//i],
    endpoints: [{ match: /direct\.dy-api\.(com|eu)\//i, method: 'POST', parser: 'dynamic_yield' }],
    storage: [/^_dy/],
    cookies: [/^_dyid$/, /^_dyjsession$/, /^_dy_/, /^_dycst$/],
    parser: 'dynamic_yield',
  }),
  vendor({
    id: 'launchdarkly', name: 'LaunchDarkly', mono: 'LD', color: '#405bff', tier: 1,
    categories: ['flags'],
    globals: ['LDClient', 'ldclient'],
    scripts: [/launchdarkly/i],
    endpoints: [
      { match: /(app|clientsdk)\.launchdarkly\.com\/sdk\/evalx\//i, method: 'GET', parser: 'launchdarkly_evalx' },
      { match: /events\.launchdarkly\.com\//i, method: 'POST', parser: null },
    ],
    storage: [/^ld:/],
    parser: 'launchdarkly_evalx',
  }),
  vendor({
    id: 'statsig', name: 'Statsig', mono: 'St', color: '#194bfb', tier: 1,
    categories: ['flags', 'product_exp'],
    globals: ['statsig', 'Statsig', '__STATSIG__', 'StatsigClient'],
    scripts: [/statsigcdn|statsigapi\.net|@statsig\/|statsig-js/i],
    endpoints: [
      { match: /(featuregates\.org|statsigapi\.net|api\.statsig\.com|featureassets\.org|statsigcdn\.com|assetsconfigcdn\.org|beyondwickedmapping\.org)\/v1\/(initialize|rgstr)/i, method: 'POST', parser: 'statsig' },
      { match: /prodregistryv2\.org\/v1\/(initialize|rgstr)/i, method: 'POST', parser: 'statsig' },
    ],
    storage: [/^statsig\./i, /^STATSIG_/],
    cookies: [/^statsig/i],
    parser: 'statsig',
  }),
  vendor({
    id: 'posthog', name: 'PostHog', mono: 'PH', color: '#f54e00', tier: 1,
    categories: ['flags', 'product_exp'],
    globals: ['posthog'],
    scripts: [/posthog\.com\/static|posthog-js|\/array\.js/i],
    endpoints: [{ match: /posthog\.com\/(decide|flags)/i, method: 'POST', parser: 'posthog' }],
    storage: [/^ph_.*_posthog$/],
    cookies: [/^ph_.*_posthog$/],
    parser: 'posthog',
  }),
  vendor({
    id: 'growthbook', name: 'GrowthBook', mono: 'GB', color: '#7817d3', tier: 1,
    categories: ['flags', 'product_exp'],
    globals: ['growthbook', '_growthbook', 'GrowthBook', 'growthbook_config', 'growthbook_queue', 'gbEvents'],
    scripts: [/growthbook/i],
    endpoints: [{ match: /cdn\.growthbook\.io\/api\/features\//i, method: 'GET', parser: 'growthbook' }],
    storage: [/^gbFeaturesCache$/, /^growthbook/i],
    cookies: [/^gbuuid$/],
    parser: 'growthbook',
  }),
  vendor({
    id: 'eppo', name: 'Eppo', mono: 'Ep', color: '#4f46e5', tier: 1,
    categories: ['flags', 'product_exp'],
    globals: ['eppo', 'EppoSdk', 'eppoSdk'],
    scripts: [/geteppo\.com|@eppo\/|eppo-(js|client)-sdk/i],
    endpoints: [{ match: /fscdn\.eppo\.cloud\/api\/flag-config\//i, method: 'GET', parser: 'eppo' }],
    storage: [/^eppo/i],
    parser: 'eppo',
  }),
  vendor({
    id: 'split', name: 'Split (Harness FME)', mono: 'Sp', color: '#0c63f1', tier: 1,
    categories: ['flags', 'product_exp'],
    globals: ['splitio'],
    scripts: [/cdn\.split\.io|splitio|split-browser/i],
    endpoints: [{ match: /sdk\.split\.io\/api\/(splitChanges|memberships|mySegments)/i, method: 'GET', parser: 'split' }],
    storage: [/^SPLITIO/],
    parser: 'split',
  }),
  vendor({
    id: 'amplitude_experiment', name: 'Amplitude Experiment', mono: 'AE', color: '#1e61f0', tier: 1,
    categories: ['flags', 'product_exp'],
    products: [
      { id: 'feature', name: 'Amplitude Feature Experiment', categories: ['flags', 'product_exp'], hints: [/experiment-js-client|api\.lab|flag\.lab|amp-exp-/i] },
      { id: 'web', name: 'Amplitude Web Experimentation', categories: ['web_ab'], hints: [/experiment-tag|\.experiment\.js/i] },
    ],
    scripts: [/experiment-js-client|@amplitude\/experiment|experiment-tag|cdn\.amplitude\.com\/script\/.*experiment|amplitude.*experiment/i],
    endpoints: [
      { match: /api\.lab(\.eu)?\.amplitude\.com\/(sdk\/)?v\d\/vardata/i, method: 'GET', parser: 'amplitude_experiment' },
      { match: /flag\.lab(\.eu)?\.amplitude\.com\//i, method: 'GET', parser: null },
    ],
    storage: [/^amp-exp-/],
    parser: 'amplitude_experiment',
  }),

  // ---------- Tier 2: web A/B testing ----------
  vendor({ id: 'convert', name: 'Convert', mono: 'Cv', color: '#1e88e5', categories: ['web_ab'],
    globals: ['_conv_q', 'convert'], scripts: [/convertexperiments\.com/i], cookies: [/^_conv_/] }),
  vendor({ id: 'monetate', name: 'Monetate', mono: 'Mo', color: '#00a0df', categories: ['web_ab'],
    globals: ['monetateQ', 'monetateT'], scripts: [/monetate\.net/i], cookies: [/^mt\.v$/] }),
  vendor({ id: 'sitespect', name: 'SiteSpect', mono: 'SS', color: '#00467f', categories: ['web_ab'],
    globals: ['SS_VARIATIONS'], scripts: [/sitespect/i], cookies: [/^SSID$/, /^SSRT$/, /^SSSC$/] }),
  vendor({ id: 'ablyft', name: 'ABlyft', mono: 'Ay', color: '#ff5a5f', categories: ['web_ab'],
    globals: ['ablyft'], scripts: [/ablyft\.com/i] }),
  vendor({ id: 'webtrends_optimize', name: 'Webtrends Optimize', mono: 'WO', color: '#6a1b9a', categories: ['web_ab'],
    globals: ['WT_OPTIMIZE'], scripts: [/webtrends-optimize|ots\.webtrends-optimize/i], cookies: [/^_wt\./] }),
  vendor({ id: 'mutiny', name: 'Mutiny', mono: 'Mu', color: '#111827', categories: ['web_ab'],
    globals: ['mutiny', 'Mutiny'], scripts: [/mutinycdn\.com|mutinyhq/i] }),
  vendor({ id: 'intellimize', name: 'Intellimize', mono: 'In', color: '#5a3fd6', categories: ['web_ab'],
    globals: ['intellimize'], scripts: [/cdn\.intellimize\.co/i], cookies: [/^intellimize/] }),
  vendor({ id: 'unbounce', name: 'Unbounce Smart Traffic', mono: 'Ub', color: '#0033ff', categories: ['web_ab'],
    scripts: [/unbounce\.com|ubembed\.com/i] }),
  vendor({ id: 'omniconvert', name: 'Omniconvert', mono: 'Oc', color: '#ff6f00', categories: ['web_ab'],
    globals: ['_mktz'], scripts: [/omniconvert|mktz\.net/i] }),
  vendor({ id: 'maxymiser', name: 'Oracle Maxymiser', mono: 'Mx', color: '#c74634', categories: ['web_ab'],
    globals: ['mmcore'], scripts: [/maxymiser/i], cookies: [/^mmapi\./] }),
  vendor({ id: 'evolv', name: 'Evolv AI', mono: 'Ev', color: '#0b1f3a', categories: ['web_ab'],
    globals: ['evolv'], scripts: [/evolv\.ai|evolvai/i] }),
  vendor({ id: 'conductrics', name: 'Conductrics', mono: 'Cd', color: '#2e7d32', categories: ['web_ab'],
    globals: ['conductrics'], scripts: [/conductrics/i] }),
  vendor({ id: 'varify', name: 'Varify.io', mono: 'Va', color: '#00b894', categories: ['web_ab'],
    globals: ['varify'], scripts: [/varify\.io/i] }),
  vendor({ id: 'google_optimize', name: 'Google Optimize (sunset)', mono: 'GO', color: '#b4004e', categories: ['web_ab'],
    globals: ['google_optimize'], scripts: [/googleoptimize\.com|optimize\.js\?id=/i], cookies: [/^_gaexp$/] }),

  // ---------- Tier 2: feature flags ----------
  vendor({ id: 'flagsmith', name: 'Flagsmith', mono: 'Fs', color: '#6633ff', categories: ['flags'],
    globals: ['flagsmith'], scripts: [/flagsmith/i],
    endpoints: [{ match: /edge\.api\.flagsmith\.com\/api\/v1\/(flags|identities)/i, method: 'GET', parser: null }],
    storage: [/^BULLET_TRAIN_DB/, /^FLAGSMITH/i] }),
  vendor({ id: 'unleash', name: 'Unleash', mono: 'Un', color: '#1a4049', categories: ['flags'],
    globals: ['unleash'], scripts: [/unleash-proxy-client|@unleash\//i],
    endpoints: [{ match: /getunleash\.io|unleash-hosted\.com/i, method: 'GET', parser: null }],
    storage: [/^unleash:repository/] }),
  vendor({ id: 'configcat', name: 'ConfigCat', mono: 'CC', color: '#e2742b', categories: ['flags'],
    globals: ['configcat'], scripts: [/configcat/i],
    endpoints: [{ match: /cdn(-global|-eu)?\.configcat\.com\/configuration-files/i, method: 'GET', parser: null }],
    storage: [/^configcat/i] }),
  vendor({ id: 'devcycle', name: 'DevCycle', mono: 'DC', color: '#2a2e6d', categories: ['flags'],
    globals: ['DevCycle'], scripts: [/devcycle/i],
    endpoints: [{ match: /sdk-api\.devcycle\.com\//i, method: 'GET', parser: null }],
    storage: [/^dvc_/i] }),
  vendor({ id: 'flipt', name: 'Flipt', mono: 'Fl', color: '#7c3aed', categories: ['flags'],
    globals: ['flipt'], scripts: [/@flipt-io\/|flipt-client/i],
    endpoints: [{ match: /\/internal\/v1\/evaluation\/snapshot/i, method: 'GET', parser: null }] }),
  vendor({ id: 'cloudbees', name: 'CloudBees Feature Management', mono: 'CB', color: '#1d3557', categories: ['flags'],
    globals: ['Rox'], scripts: [/rollout\.io|rox-browser/i],
    endpoints: [{ match: /(conf|x-api)\.rollout\.io/i, method: 'GET', parser: null }] }),
  vendor({ id: 'firebase_remote_config', name: 'Firebase Remote Config', mono: 'FR', color: '#ffa000', categories: ['flags'],
    scripts: [/firebase[-.]remote-config/i],
    endpoints: [{ match: /firebaseremoteconfig\.googleapis\.com/i, method: 'POST', parser: null }] }),
  vendor({ id: 'aws_appconfig', name: 'AWS AppConfig / Evidently', mono: 'AW', color: '#ff9900', categories: ['flags'],
    scripts: [/evidently/i],
    endpoints: [{ match: /(appconfigdata|evidently)\.[a-z0-9-]+\.amazonaws\.com/i, method: 'GET', parser: null }] }),
  vendor({ id: 'vercel_flags', name: 'Vercel Flags', mono: 'Ve', color: '#000000', categories: ['flags'],
    endpoints: [{ match: /\/\.well-known\/vercel\/flags/i, method: 'GET', parser: null }],
    dom: ['script[data-flag-values]'] }),
  vendor({ id: 'hypertune', name: 'Hypertune', mono: 'Hy', color: '#0f172a', categories: ['flags'],
    globals: ['hypertune'], scripts: [/hypertune/i],
    endpoints: [{ match: /edge\.hypertune\.com/i, method: 'GET', parser: null }] }),

  // ---------- Tier 2: product experimentation ----------
  vendor({ id: 'absmartly', name: 'ABsmartly', mono: 'AS', color: '#00b2a9', categories: ['product_exp'],
    globals: ['absmartly'], scripts: [/absmartly/i],
    endpoints: [{ match: /absmartly\.io\/v1\/context/i, method: 'POST', parser: null }] }),
];

function tool(t) {
  return { globals: [], scripts: [], cookies: [], ...t };
}

// Marketing & analytics stack. Carries over the v1 analytics/TMS signatures, expanded.
export const STACK = [
  // Analytics
  tool({ id: 'ga', name: 'Google Analytics', mono: 'GA', color: '#e37400', category: 'Analytics',
    globals: ['gaGlobal', 'GoogleAnalyticsObject'], scripts: [/google-analytics\.com\/(analytics|ga)\.js/i, /googletagmanager\.com\/gtag\/js\?id=G-/i], cookies: [/^_ga$/, /^_ga_/] }),
  tool({ id: 'adobe_analytics', name: 'Adobe Analytics', mono: 'AA', color: '#fa0f00', category: 'Analytics',
    globals: ['s_c_il', 'AppMeasurement'], scripts: [/AppMeasurement/i, /\.sc\.omtrdc\.net|\.2o7\.net|s_code\.js/i], cookies: [/^s_ecid$/, /^AMCV_/] }),
  tool({ id: 'amplitude', name: 'Amplitude', mono: 'Am', color: '#1e61f0', category: 'Analytics',
    globals: ['amplitude', '__AMPLITUDE__'], scripts: [/cdn\.amplitude\.com|api2?\.amplitude\.com/i], cookies: [/^amp_/] }),
  tool({ id: 'mixpanel', name: 'Mixpanel', mono: 'Mx', color: '#7856ff', category: 'Analytics',
    globals: ['mixpanel'], scripts: [/cdn\.mxpnl\.com|api-js\.mixpanel\.com|cdn\.mixpanel\.com/i], cookies: [/^mp_.*_mixpanel$/] }),
  tool({ id: 'heap', name: 'Heap', mono: 'He', color: '#ff6b6b', category: 'Analytics',
    globals: ['heap'], scripts: [/heapanalytics\.com|cdn\.heapanalytics/i], cookies: [/^_hp2_/] }),
  tool({ id: 'posthog', name: 'PostHog', mono: 'PH', color: '#f54e00', category: 'Analytics',
    globals: ['posthog'], scripts: [/posthog\.com\/static|posthog-js/i], cookies: [/^ph_.*_posthog$/] }),
  tool({ id: 'pendo', name: 'Pendo', mono: 'Pe', color: '#ec2059', category: 'Analytics',
    globals: ['pendo'], scripts: [/cdn\.pendo\.io|pendo-io/i], cookies: [/^_pendo_/] }),
  tool({ id: 'snowplow', name: 'Snowplow', mono: 'Sn', color: '#6638b6', category: 'Analytics',
    globals: ['snowplow', 'GlobalSnowplowNamespace'], scripts: [/snowplow|sp\.js/i], cookies: [/^_sp_id\./] }),
  tool({ id: 'matomo', name: 'Matomo / Piwik PRO', mono: 'Ma', color: '#3152a0', category: 'Analytics',
    globals: ['Matomo', 'Piwik'], scripts: [/matomo\.(js|php)|piwik\.(js|php)|piwik\.pro/i], cookies: [/^_pk_id\./] }),
  // CDP
  tool({ id: 'segment', name: 'Segment', mono: 'Sg', color: '#52bd94', category: 'CDP',
    globals: ['AnalyticsNext', 'analyticsWriteKey', 'webpackChunk_segment_analytics_next'], scripts: [/cdn\.segment\.(com|io)\/analytics\.js|cdn\.segment\.com/i], cookies: [/^ajs_anonymous_id$/] }),
  tool({ id: 'mparticle', name: 'mParticle', mono: 'mP', color: '#2a2a2a', category: 'CDP',
    globals: ['mParticle'], scripts: [/jssdkcdns?\.mparticle\.com|mparticle/i] }),
  tool({ id: 'rudderstack', name: 'RudderStack', mono: 'RS', color: '#1f2d3d', category: 'CDP',
    globals: ['rudderanalytics'], scripts: [/cdn\.rudderlabs\.com|rudderstack/i], cookies: [/^rl_/] }),
  tool({ id: 'tealium_audiencestream', name: 'Tealium AudienceStream', mono: 'TA', color: '#2c7be5', category: 'CDP',
    scripts: [/collect\.tealiumiq\.com|datacloud\.tealiumiq\.com/i] }),
  // Tag managers
  tool({ id: 'gtm', name: 'Google Tag Manager', mono: 'GT', color: '#246fdb', category: 'Tag manager',
    globals: ['google_tag_manager'], scripts: [/googletagmanager\.com\/gtm\.js/i] }),
  tool({ id: 'adobe_launch', name: 'Adobe Launch', mono: 'AL', color: '#fa0f00', category: 'Tag manager',
    globals: ['_satellite'], scripts: [/assets\.adobedtm\.com/i] }),
  tool({ id: 'tealium_iq', name: 'Tealium iQ', mono: 'Tl', color: '#2c7be5', category: 'Tag manager',
    globals: ['utag', 'utag_data'], scripts: [/tags\.tiqcdn\.com|utag\.js/i], cookies: [/^utag_main/] }),
  tool({ id: 'ensighten', name: 'Ensighten', mono: 'En', color: '#00a3e0', category: 'Tag manager',
    globals: ['Bootstrapper'], scripts: [/nexus\.ensighten\.com/i] }),
  // Session replay
  tool({ id: 'hotjar', name: 'Hotjar', mono: 'Hj', color: '#ff3c00', category: 'Session replay',
    globals: ['hj', '_hjSettings'], scripts: [/static\.hotjar\.com/i], cookies: [/^_hjSession/] }),
  tool({ id: 'fullstory', name: 'FullStory', mono: 'FS', color: '#4c1d95', category: 'Session replay',
    globals: ['FS', '_fs_namespace'], scripts: [/fullstory\.com\/s\/fs\.js|edge\.fullstory\.com/i], cookies: [/^fs_uid$/] }),
  tool({ id: 'contentsquare', name: 'Contentsquare', mono: 'CS', color: '#3f4af1', category: 'Session replay',
    globals: ['CS_CONF', '_uxa'], scripts: [/t\.contentsquare\.net/i], cookies: [/^_cs_id$/] }),
  tool({ id: 'clarity', name: 'Microsoft Clarity', mono: 'Cl', color: '#0078d4', category: 'Session replay',
    globals: ['clarity'], scripts: [/clarity\.ms\/tag/i], cookies: [/^_clck$/] }),
  tool({ id: 'quantum_metric', name: 'Quantum Metric', mono: 'QM', color: '#1b1f3b', category: 'Session replay',
    globals: ['QuantumMetricAPI'], scripts: [/quantummetric\.com/i] }),
  tool({ id: 'logrocket', name: 'LogRocket', mono: 'LR', color: '#764abc', category: 'Session replay',
    globals: ['LogRocket'], scripts: [/cdn\.(lr-ingest|logrocket)\.(io|com)|lr-in\.com/i] }),
  tool({ id: 'glassbox', name: 'Glassbox', mono: 'Gb', color: '#00b0f0', category: 'Session replay',
    globals: ['_detector'], scripts: [/glassboxdigital|glassbox/i] }),
  // Marketing
  tool({ id: 'hubspot', name: 'HubSpot', mono: 'Hs', color: '#ff7a59', category: 'Marketing',
    globals: ['_hsq', '_hsp'], scripts: [/js\.hs-(scripts|banner|analytics)\.(com|net)|js\.hsforms\.net/i], cookies: [/^hubspotutk$/, /^__hstc$/] }),
  tool({ id: 'marketo', name: 'Marketo', mono: 'Mk', color: '#5c4c9f', category: 'Marketing',
    globals: ['Munchkin', 'MktoForms2'], scripts: [/munchkin\.marketo\.net|mktoweb/i], cookies: [/^_mkto_trk$/] }),
  tool({ id: 'pardot', name: 'Salesforce Pardot', mono: 'Pd', color: '#00a1e0', category: 'Marketing',
    globals: ['piAId'], scripts: [/pi\.pardot\.com|pardot\.com\/pd\.js/i] }),
  tool({ id: 'meta_pixel', name: 'Meta Pixel', mono: 'Me', color: '#1877f2', category: 'Marketing',
    globals: ['fbq'], scripts: [/connect\.facebook\.net\/.*fbevents\.js/i], cookies: [/^_fbp$/] }),
  tool({ id: 'linkedin_insight', name: 'LinkedIn Insight', mono: 'in', color: '#0a66c2', category: 'Marketing',
    globals: ['_linkedin_data_partner_id', 'lintrk'], scripts: [/snap\.licdn\.com/i] }),
  tool({ id: 'google_ads', name: 'Google Ads', mono: 'GA', color: '#4285f4', category: 'Marketing',
    scripts: [/googletagmanager\.com\/gtag\/js\?id=AW-|googleadservices\.com|googleads\.g\.doubleclick\.net/i], cookies: [/^_gcl_au$/] }),
  tool({ id: 'tiktok_pixel', name: 'TikTok Pixel', mono: 'Tt', color: '#010101', category: 'Marketing',
    globals: ['ttq'], scripts: [/analytics\.tiktok\.com/i], cookies: [/^_ttp$/] }),
  tool({ id: 'bing_uet', name: 'Microsoft Ads (UET)', mono: 'UE', color: '#00809d', category: 'Marketing',
    globals: ['UET', 'uetq'], scripts: [/bat\.bing\.com/i], cookies: [/^_uetsid$/] }),
  // Consent
  tool({ id: 'onetrust', name: 'OneTrust', mono: 'OT', color: '#6cc04a', category: 'Consent',
    globals: ['OneTrust', 'OptanonWrapper'], scripts: [/cdn\.cookielaw\.org|optanon/i], cookies: [/^OptanonConsent$/] }),
  tool({ id: 'cookiebot', name: 'Cookiebot', mono: 'Cb', color: '#1032cf', category: 'Consent',
    globals: ['Cookiebot'], scripts: [/consent\.cookiebot\.com/i], cookies: [/^CookieConsent$/] }),
  tool({ id: 'trustarc', name: 'TrustArc', mono: 'TA', color: '#00a3e0', category: 'Consent',
    globals: ['truste'], scripts: [/consent\.trustarc\.com|truste\.com/i], cookies: [/^notice_behavior$/] }),
  tool({ id: 'didomi', name: 'Didomi', mono: 'Di', color: '#0d47a1', category: 'Consent',
    globals: ['Didomi', 'didomiOnReady'], scripts: [/sdk\.privacy-center\.org/i], cookies: [/^didomi_token$/] }),
  tool({ id: 'usercentrics', name: 'Usercentrics', mono: 'Uc', color: '#0045a5', category: 'Consent',
    globals: ['UC_UI', 'usercentrics'], scripts: [/app\.usercentrics\.eu|usercentrics/i] }),
];

export const STACK_CATEGORIES = ['Analytics', 'CDP', 'Tag manager', 'Session replay', 'Marketing', 'Consent'];

/** JSON-safe input for collect(): which globals to read and which GET endpoints may be re-fetched. */
export function buildCollectorConfig() {
  const globals = new Set();
  for (const v of VENDORS) v.globals.forEach((g) => globals.add(g));
  for (const t of STACK) t.globals.forEach((g) => globals.add(g));
  const getEndpoints = [];
  for (const v of VENDORS) {
    for (const e of v.endpoints) if (e.method === 'GET' && e.parser) getEndpoints.push(e.match.source);
  }
  const domSelectors = [...new Set(VENDORS.flatMap((v) => v.dom))];
  return { globals: [...globals], getEndpoints, domSelectors };
}
