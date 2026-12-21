// Helpers that turn raw flag/experiment keys and values into human-friendly text.

const EXPERIMENT_KEY = /(^|[-_.:])(exp|experiment|test|ab|abtest|split)s?([-_.:]|$)/i;
const EXPERIMENT_ID_FIELDS = ['treatedExperiment', 'experimentId', 'experiment_id', 'treatmentId'];
const EXPERIMENT_CONTAINERS = /^(experiments|treatments)$/i;
const MAX_VALUE_LENGTH = 40;

/** "experiments-start-trial-step" → "Start trial step" */
export function humanize(key) {
  const words = String(key)
    .replace(/^experiments?[-_.:]/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[-_.:\s]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
  if (!words.length) return String(key);
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function hasExperimentId(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && EXPERIMENT_ID_FIELDS.some((f) => value[f] !== undefined && value[f] !== null && value[f] !== '');
}

/** Is this flag/key an experiment (vs a plain feature flag)? */
export function isExperiment(key, value, ctx = {}) {
  if (ctx.vendorSaysExperiment) return true;
  if (EXPERIMENT_KEY.test(String(key))) return true;
  if (hasExperimentId(value)) return true;
  if (ctx.container && EXPERIMENT_CONTAINERS.test(ctx.container) && typeof value !== 'boolean') return true;
  return false;
}

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const IPV4 = /\b\d{1,3}(\.\d{1,3}){3}\b/;
const IPV6 = /\b[0-9a-f]{1,4}(:[0-9a-f]{0,4}){2,7}\b/i;
const URL_LIKE = /^[a-z][a-z0-9+.-]*:\/\//i;
const TOKEN_RUN = /[A-Za-z0-9_-]{24,}/g;

function looksLikeToken(s) {
  const runs = s.match(TOKEN_RUN) || [];
  return runs.some((r) => /[A-Za-z]/.test(r) && /\d/.test(r));
}

/** True for values that must never be shown: emails, IPs, URLs, tokens. */
export function isSensitive(value) {
  if (Array.isArray(value)) return value.some(isSensitive);
  if (typeof value !== 'string') return false;
  return EMAIL.test(value) || IPV4.test(value) || IPV6.test(value) || URL_LIKE.test(value) || looksLikeToken(value);
}

/** Text for the variant chip. Never leaks long, structured or sensitive values. */
export function displayVariant(value, index, variationName) {
  const hasIndex = index !== undefined && index !== null && index !== '';
  const generic = hasIndex ? `Variation ${index}` : 'Assigned';
  if (variationName && !isSensitive(variationName) && String(variationName).length <= MAX_VALUE_LENGTH) {
    return String(variationName);
  }
  if (typeof value === 'boolean') {
    const state = value ? 'on' : 'off';
    return hasIndex ? `${generic} · ${state}` : state;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const s = String(value);
    if (s === '' || s.length > MAX_VALUE_LENGTH || isSensitive(s)) return generic;
    return hasIndex ? `${generic} · ${s}` : s;
  }
  return generic;
}
