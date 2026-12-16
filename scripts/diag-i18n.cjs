const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const LOCALE = process.argv[2] || 'he';
const ROOT = 'src/data/pages';

// tokens that may legitimately stay identical to EN (UNTRANSLATED exemption)
const WHITE = new Set([
  'olagoon',
  'family',
  'oasis',
  'compact',
  'plunge',
  'grand',
  'lagoon',
  'australia',
  'montclair',
  'palawan',
  'rohs',
  'instagram',
  'youtube',
  'gold',
  'coast',
  'bali',
  'auckland',
  'okinawa',
]);

// keys whose string values are exempt from content checks (structure still checked)
const SKIP_KEYS = new Set([
  'link',
  'href',
  'url',
  'button_link',
  'image',
  'icon',
  'type',
  'variant',
  'src',
  'id',
  'key',
  'slug',
  'field',
  'color',
  'badge',
  'customer',
  'name',
  'value',
  'optionskey',
  'icon_bg',
  'images',
]);

// English function words — a hit inside a translated value means an English leak
const LEAK_WORDS = new Set([
  'the',
  'and',
  'for',
  'your',
  'our',
  'with',
  'from',
  'into',
  'onto',
  'every',
  'more',
  'most',
  'out',
  'how',
  'what',
  'when',
  'where',
  'why',
  'which',
  'who',
  'through',
  'their',
  'about',
]);

// 'for' is a native function word in Danish/Norwegian — cannot signal an EN leak there
if (LOCALE === 'da' || LOCALE === 'no') LEAK_WORDS.delete('for');

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const URL_RE = /https?:\/\/\S+|www\.\S+|(?:^|[\s"'(])\/[A-Za-z0-9\-_./?=&%]+/g;
const HASHTAG_RE = /#[\w-]+/g;
const BRAND_RE = /\bolagoon\b/gi;
const PLACEHOLDER_RE = /\{\{[^}]*\}\}/g;
const BADCHAR_RE = /[\u00AD\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const DBL_RE = /(?<![\p{L}\p{N}])([\p{L}]{2,})[\s\u00A0]+\1(?![\p{L}\p{N}])/giu;

// US address / ZIP detector — such values legitimately stay EN
const ADDRESS_RE = /\b\d{5}(?:-\d{4})?\b/;

function normalize(s) {
  return s.replace(/\s+/g, ' ').trim();
}
function stripExempt(s) {
  return s
    .replace(EMAIL_RE, ' ')
    .replace(URL_RE, ' ')
    .replace(HASHTAG_RE, ' ')
    .replace(BRAND_RE, ' ')
    .replace(PLACEHOLDER_RE, ' ');
}
function tagSeq(s) {
  const tags = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9-]*)/g;
  let m;
  while ((m = re.exec(s))) tags.push(m[1].toLowerCase() + (m[0].startsWith('</') ? '/' : ''));
  return tags;
}
function tagsToNul(s) {
  return s.replace(/<[^>]*>/g, '\u0000');
}
function isSkippedKey(key) {
  const k = key.toLowerCase();
  return SKIP_KEYS.has(k) || /_link$/.test(k);
}

function structDiff(enNode, locNode, p, issues) {
  const enType = Array.isArray(enNode) ? 'array' : enNode && typeof enNode === 'object' ? 'object' : typeof enNode;
  if (locNode === undefined) {
    issues.push('MISSING ' + p);
    return;
  }
  const locType = Array.isArray(locNode) ? 'array' : locNode && typeof locNode === 'object' ? 'object' : typeof locNode;
  if (enType !== locType) {
    issues.push('TYPE ' + p + ': ' + locType + ' (EN: ' + enType + ')');
    return;
  }
  if (enType === 'array') {
    const n = Math.max(enNode.length, locNode.length);
    for (let i = 0; i < n; i++) structDiff(enNode[i], locNode[i], p + '[' + i + ']', issues);
  } else if (enType === 'object') {
    for (const k of Object.keys(enNode)) structDiff(enNode[k], locNode[k], p + '.' + k, issues);
    for (const k of Object.keys(locNode)) if (!(k in enNode)) issues.push('EXTRA ' + p + '.' + k);
  }
}

function flatten(node, key, p, out) {
  if (Array.isArray(node)) {
    node.forEach((v, i) => flatten(v, key, p + '[' + i + ']', out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) flatten(node[k], k, p + '.' + k, out);
    return;
  }
  out.push({ path: p, key: key || '', value: node });
}

function checkFile(enFile, locFile, base) {
  const issues = [];
  let enData, locData;
  try {
    enData = yaml.load(fs.readFileSync(enFile, 'utf8'));
  } catch (e) {
    return ['PARSE_EN: ' + e.message];
  }
  if (!fs.existsSync(locFile)) return ['MISSING_FILE'];
  try {
    locData = yaml.load(fs.readFileSync(locFile, 'utf8'));
  } catch (e) {
    return ['PARSE_LOC: ' + e.message];
  }
  structDiff(enData, locData, '', issues);

  const enFlat = [];
  const locFlat = [];
  flatten(enData, '', '', enFlat);
  flatten(locData, '', '', locFlat);
  const locMap = new Map(locFlat.map((e) => [e.path, e]));
  const enMap = new Map(enFlat.map((e) => [e.path, e]));

  for (const en of enFlat) {
    const loc = locMap.get(en.path);
    if (!loc) continue; // MISSING already reported
    if (typeof en.value !== 'string' || typeof loc.value !== 'string') continue; // TYPE handled
    const lv = loc.value;
    const ev = en.value;
    if (BADCHAR_RE.test(lv)) {
      issues.push('BADCHAR ' + en.path);
      continue;
    }
    if (isSkippedKey(en.key)) continue;
    const stripped = stripExempt(lv);
    // LEAK: English function words left in translation
    const hits = new Set();
    for (const m of stripped.matchAll(/[\p{L}]{2,}/gu)) {
      const w = m[0].toLowerCase();
      if (LEAK_WORDS.has(w)) hits.add(w);
    }
    if (hits.size) issues.push('LEAK ' + en.path + ': ' + [...hits].join(','));
    // DOUBLING: adjacent repeated words (tags neutralized so cross-tag pairs do not match)
    const dblText = tagsToNul(stripExempt(lv));
    DBL_RE.lastIndex = 0;
    const dm = dblText.match(DBL_RE);
    if (dm) issues.push('DOUBLING ' + en.path + ': ' + dm[0].trim());
    // TAGSEQ: HTML tag sequence must mirror EN
    const enTags = tagSeq(ev);
    const locTags = tagSeq(lv);
    if (enTags.length || locTags.length) {
      if (enTags.join('|') !== locTags.join('|')) issues.push('TAGSEQ ' + en.path);
    }
    // UNTRANSLATED: value identical to EN (after exemptions) with a 4+ letter Latin token
    // containing lowercase (ALL-CAPS acronyms like ASTM/REACH/ISO legitimately stay EN)
    if (normalize(stripExempt(lv)) === normalize(stripExempt(ev)) && !ADDRESS_RE.test(ev)) {
      const tokens = (stripExempt(ev).match(/[A-Za-z]{4,}/g) || [])
        .filter((t) => /[a-z]/.test(t))
        .map((t) => t.toLowerCase());
      const nonWhite = tokens.filter((t) => !WHITE.has(t));
      if (nonWhite.length) issues.push('UNTRANSLATED ' + en.path + ': ' + nonWhite[0]);
    }
  }
  return issues;
}

const enFiles = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith('.yaml'))
  .sort();
let ok = 0;
let fail = 0;
for (const f of enFiles) {
  const base = f.replace(/\.yaml$/, '');
  const locFile = path.join(ROOT, LOCALE, f);
  const issues = checkFile(path.join(ROOT, f), locFile, base);
  if (issues.length === 0) {
    console.log('OK ' + f);
    ok++;
  } else {
    console.log('FAIL ' + f + ': ' + issues.join(' | '));
    fail++;
  }
}
console.log('locale=' + LOCALE + ' ok=' + ok + ' fail=' + fail);
