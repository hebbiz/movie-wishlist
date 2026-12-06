// Authored fixtures only: not archived source HTML or verified availability.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'parse5';
import { movieSameAsEvidence, parseMovieSameAsID, parseBoundedMovieJSON } from '../netlify/lib/media-advice/identity/kinobaza-movie-identity.mjs';
import { assistedIdentity, fetchAssistedKinobaza } from '../netlify/lib/kinobaza-card.mjs';
import { CARD, markup } from './assisted-kinobaza.fixture.mjs';
import { safeIdentityDiagnostic } from '../shared/media-advice/media-advice-diagnostics.mjs';
import { composeDiscovery } from '../netlify/lib/media-discovery-compose.mjs';
import { presentMediaGroups } from '../src/media-advice/media-advice-presentation.mjs';
import { linkChoicesFor, makePreview, applyPreview } from '../src/media-advice/media-advice.mjs';
import { paragraphBlock, netflixCatalogueBlock } from './kinobaza-localization.fixture.mjs';

const film = { identityTitle: 'Вигаданий фільм', originalTitle: 'Authored original', year: 2001,
  imdbId: 'tt999900001', tmdbId: 999900001, directorCount: 1, directorAliases: ['Authored director'],
  directorPeople: [{ namespace: 'tmdb:person', personId: 999900001, names: ['Authored director'] }] };
const movie = (extra = {}) => ({ '@context': 'https://schema.org', '@type': 'Movie', '@id': CARD + '#movie', url: CARD,
  name: film.identityTitle, sameAs: ['https://www.imdb.com/title/' + film.imdbId + '/', 'https://www.themoviedb.org/movie/' + film.tmdbId], ...extra });
const script = data => `<script type="application/ld+json">${typeof data === 'string' ? data : JSON.stringify(data)}</script>`;
const source = (data = movie(), options = {}) => markup({ director: 'Unknown authored spelling', ...options }).replace('</head>', script(data) + (options.extraScripts ?? '') + '</head>');
const nodes = html => {
  const all = [], stack = [parse(html, { sourceCodeLocationInfo: true })];
  while (stack.length) { const node = stack.pop(); all.push(node); if (!['script', 'style', 'template', 'noscript', 'iframe'].includes(node.tagName)) stack.push(...node.childNodes ?? []); }
  return all;
};
const noCrosswalk = () => ({ status: 'unresolved' });
const inspect = (data, options, selected = film) => assistedIdentity(nodes(source(data, options)), selected, CARD, { directorAliasLookup: noCrosswalk });

for (const [description, data] of [
  ['root Movie', movie()], ['root array', [movie()]],
  ['immediate graph', { '@context': 'https://schema.org', '@graph': [movie({ '@context': undefined })] }],
  ['typed url reference', movie({ url: { '@id': CARD } })],
]) test(`owned ${description} provides typed same-system IDs and exact title/year bypass`, () => {
  const result = inspect(data);
  assert.equal(result.status, 'matched'); assert.equal(result.reason, 'explicit-stable-title-year-match');
  assert.equal(result.diagnostics.strategy, 'stable-id-title-year'); assert.equal(result.diagnostics.comparisons.stableIdMatch, true);
  assert.equal(result.observed.stableIdCount, 2); assert.equal(result.diagnostics.gates['director-alias'], 'not-evaluated');
  const evidence = movieSameAsEvidence(nodes(source(data)), CARD);
  assert.equal(evidence.status, 'available');
  assert.deepEqual(evidence.records.map(record => record.provenance), ['jsonld-owned-movie-sameas', 'jsonld-owned-movie-sameas']);
});

for (const [description, data] of [
  ['missing ID', movie({ sameAs: undefined })], ['Wikipedia only', movie({ sameAs: 'https://uk.wikipedia.org/wiki/Authored' })],
  ['Person', movie({ '@type': 'Person' })], ['another Movie URL', movie({ url: CARD + '-other' })],
  ['nested recommendation', { '@context': 'https://schema.org', '@type': 'WebPage', recommendation: movie() }],
  ['nested director Movie', { '@context': 'https://schema.org', '@type': 'Person', subjectOf: movie() }],
  ['nested graph', { '@context': 'https://schema.org', '@graph': [{ '@graph': [movie()] }] }],
]) test(`${description} cannot donate IDs; old title/year/director route is preserved`, () => {
  assert.equal(inspect(data).reason, 'director-alias-unestablished');
  const baseline = inspect(data, { director: 'Authored director' });
  assert.equal(baseline.status, 'matched'); assert.equal(baseline.reason, 'explicit-title-year-director-match');
});

for (const tag of ['nav', 'aside', 'footer', 'template', 'noscript', 'iframe']) test(`${tag} JSON-LD cannot prove or conflict with the primary film`, () => {
  const html = markup({ director: 'Unknown authored spelling' }).replace('</body>', `<${tag}>${script(movie())}</${tag}></body>`);
  const result = assistedIdentity(nodes(html), film, CARD, { directorAliasLookup: noCrosswalk });
  assert.equal(result.status, 'unresolved'); assert.equal(result.reason, 'director-alias-unestablished');
});

for (const [description, data] of [
  ['two agreeing owned Movies', [movie(), movie()]],
  ['two conflicting owned Movies', { '@context': 'https://schema.org', '@graph': [movie(), movie({ sameAs: ['https://www.imdb.com/title/tt999900002/'] })] }],
  ['unsupported context', movie({ '@context': { '@vocab': 'https://attacker.invalid/' } })],
  ['conflicting own @id', movie({ '@id': CARD + '-other#movie' })],
  ['mixed Person/Movie type', movie({ '@type': ['Movie', 'Person'] })],
  ['name disagreement with source', movie({ name: 'Other Movie' })],
]) test(`${description} is critical ambiguity, not a convenient stable-ID match`, () => {
  const result = inspect(data, { director: 'Authored director' });
  assert.equal(result.status, 'unresolved'); assert.equal(result.reason, 'source-identity-structure-incomplete');
  assert.equal(result.diagnostics.movieSameAs.status, 'ambiguous');
});

for (const sameAs of [
  ['https://www.imdb.com/title/tt999900002/'],
  ['https://www.imdb.com/title/tt999900001/', 'https://www.themoviedb.org/movie/999900002'],
  ['https://www.imdb.com/title/tt999900001/', 'https://www.imdb.com/title/tt999900002/'],
]) test(`owned ID conflict ${sameAs.join(', ')} cannot be bypassed by exact title/year/director`, () => {
  const result = inspect(movie({ sameAs }), { director: 'Authored director' });
  assert.equal(result.status, 'mismatch'); assert.equal(result.reason, 'source-stable-id-conflict');
  assert.equal(result.diagnostics.comparisons.stableIdConflict, true);
});

test('labelled and semantic IDs share conflict precedence without cross-namespace numeric comparison', () => {
  const label = '<tr><td>IMDb:</td><td>tt999900002</td></tr>';
  assert.equal(inspect(movie(), { stable: label }).reason, 'source-stable-id-conflict');
  const selected = { ...film, tmdbId: 999900002 };
  assert.equal(inspect(movie(), {}, selected).reason, 'source-stable-id-conflict');
  const none = { ...film, tmdbId: null };
  assert.equal(inspect(movie({ sameAs: ['https://www.themoviedb.org/movie/999900001'] }), {}, none).reason, 'director-alias-unestablished');
});

for (const bad of [
  'https://www.imdb.com/name/nm999900001/', 'http://www.imdb.com/title/tt999900001/',
  'https://www.themoviedb.org/person/999900001', 'https://www.themoviedb.org/movie/0',
  'https://www.imdb.com/title/tt999900001/?private=DO_NOT_PUBLISH',
  'https://www.imdb.com:443/title/tt999900001/', 'https://www.imdb.com/title/%74t999900001/',
]) test(`owned malformed known-ID URL is withheld: ${bad.split('?')[0]}`, () => {
  assert.equal(parseMovieSameAsID(bad), null);
  const result = inspect(movie({ sameAs: [bad] }), { director: 'Authored director' });
  assert.equal(result.status, 'unresolved'); assert.equal(result.reason, 'malformed-source-stable-id');
  assert.doesNotMatch(JSON.stringify(result), /DO_NOT_PUBLISH|sameAs":\[/);
});

for (const sameAs of [{ '@id': 'https://www.imdb.com/title/tt999900001/' }, ['', ...Array(32).fill('https://example.invalid/')]]) test('sameAs ambiguous shape does not authorize a film', () => {
  const result = inspect(movie({ sameAs }), { director: 'Authored director' });
  assert.equal(result.reason, 'malformed-source-stable-id'); assert.notEqual(result.status, 'matched');
});

test('arbitrary broken optional JSON preserves old success but disables all positive sameAs proof', () => {
  const extraScripts = script('{"@type":"Organization",invalid');
  const unknown = inspect(movie(), { extraScripts });
  assert.equal(unknown.reason, 'director-alias-unestablished');
  assert.equal(unknown.diagnostics.comparisons.stableIdMatch, false);
  assert.equal(inspect(movie(), { extraScripts, director: 'Authored director' }).reason, 'explicit-title-year-director-match');
  const conflict = inspect(movie({ sameAs: ['https://www.imdb.com/title/tt999900002/'] }), { extraScripts, director: 'Authored director' });
  assert.equal(conflict.reason, 'source-stable-id-conflict');
});

test('duplicate JSON keys, including escaped keys in unrelated objects, fail closed without lax JSON.parse', () => {
  for (const raw of ['{"@context":"https://schema.org","@type":"Movie","url":"' + CARD + '","sameAs":[],"same\\u0041s":[]}',
    '{"@type":"Organization","url":"one","url":"two"}']) {
    assert.throws(() => parseBoundedMovieJSON(raw), /json-duplicate-key/);
    const result = inspect(movie(), { extraScripts: script(raw), director: 'Authored director' });
    assert.equal(result.status, 'unresolved'); assert.equal(result.diagnostics.movieSameAs.reason, 'semantic-json-duplicate-key');
  }
});

test('bounded JSON never fetches contexts and excessive optional data cannot donate proof', () => {
  assert.throws(() => parseBoundedMovieJSON('['.repeat(40) + ']'.repeat(40)), /json-limit/);
  const result = inspect(movie(), { extraScripts: Array(8).fill(script({ '@type': 'Organization' })).join('') });
  assert.equal(result.reason, 'director-alias-unestablished');
  assert.equal(result.diagnostics.movieSameAs.reason, 'semantic-script-limit');
});

test('same ID with another H1 year requires director and records variance; datePublished supplies no year', () => {
  const published = movie({ datePublished: '2017-07-19' });
  assert.equal(inspect(published).status, 'matched');
  assert.deepEqual(inspect(published).diagnostics.years, { selected: 2001, source: 2001, delta: 0 });
  assert.equal(inspect(published).diagnostics.movieSameAs.datePublished, '2017-07-19');
  assert.equal(inspect(published, { year: 2002 }).reason, 'director-alias-unestablished');
  const proven = inspect(published, { year: 2002, director: 'Authored director' });
  assert.equal(proven.status, 'matched'); assert.equal(proven.reason, 'explicit-stable-and-structural-match');
  assert.equal(proven.diagnostics.years.delta, 1);
  assert.equal(inspect(published, { year: 'missing' }).reason, 'source-title-year-missing');
});

test('sameAs does not bypass explicit title/original, sequel or canonical conflicts', () => {
  assert.equal(inspect(movie({ name: 'Other Latin Film' }), { title: 'Other Latin Film' }).reason, 'source-title-conflict');
  assert.equal(inspect(movie(), { original: 'Other Original' }).reason, 'source-original-title-unestablished');
  assert.equal(inspect(movie({ name: film.identityTitle + ' 2' }), { title: film.identityTitle + ' 2' }).reason, 'source-title-conflict');
  assert.equal(inspect(movie(), { url: CARD + '-other' }).reason, 'source-canonical-conflict');
});

test('Roman and Ukrainian г/ґ bridges preserve exact year and director requirements', () => {
  for (const [expected, heading, original] of [
    ['Гладіатор II', 'Гладіатор ІІ', 'Gladiator II'], ['Конг', 'Конґ', 'Kong'],
  ]) {
    const selected = { ...film, identityTitle: expected, originalTitle: original, titleAliases: [expected, original] };
    assert.equal(inspect(movie({ name: heading }), { title: heading, original }, selected).reason, 'director-alias-unestablished');
    assert.equal(inspect(movie({ name: heading }), { title: heading, original, director: 'Authored director' }, selected).status, 'matched');
    assert.notEqual(inspect(movie({ name: heading }), { title: heading, original, year: 2002, director: 'Authored director' }, selected).status, 'matched');
  }
});

const alternateHeading = 'Інший переклад';
const alternateReason = 'explicit-owned-id-original-year-translation-match';
const alternateStrategy = 'owned-id-original-year-translation';
const alternateSource = (data = movie({ name: alternateHeading }), options = {}) => source(data, { title: alternateHeading, ...options });
const alternateIdentity = (html = alternateSource(), selected = film, options = {}) =>
  assistedIdentity(nodes(html), selected, CARD, { directorAliasLookup: noCrosswalk, ...options });
const assertAlternate = result => {
  assert.equal(result.status, 'matched'); assert.equal(result.reason, alternateReason);
  assert.equal(result.diagnostics.strategy, alternateStrategy);
  assert.equal(result.diagnostics.comparisons.headingAliasMatch, false);
  assert.equal(result.diagnostics.comparisons.originalAliasMatch, true);
  assert.equal(result.diagnostics.comparisons.yearEqual, true);
  assert.equal(result.diagnostics.comparisons.stableIdMatch, true);
  assert.equal(result.diagnostics.comparisons.stableIdConflict, false);
  assert.equal(result.diagnostics.movieSameAs.status, 'available');
  assert.equal(result.diagnostics.gates['heading-alias'], 'not-evaluated');
  for (const gate of ['director-presence', 'director-scope', 'director-alias']) assert.equal(result.diagnostics.gates[gate], 'not-evaluated');
  assert.equal(result.directorAliasEvidence, undefined, 'film proof does not fabricate a person alias proof');
  const sanitized = safeIdentityDiagnostic(result.diagnostics);
  assert.equal(sanitized.strategy, alternateStrategy, 'the content-free diagnostic allowlist preserves the distinct route');
  assert.doesNotMatch(JSON.stringify(sanitized), /https?:|tt999900001|999900001|Вигаданий|Інший переклад|Authored original/);
};

for (const [namespace, sameAs] of [
  ['IMDb', ['https://www.imdb.com/title/' + film.imdbId + '/']],
  ['TMDb', ['https://www.themoviedb.org/movie/' + film.tmdbId]],
  ['both', movie().sameAs],
]) for (const director of ['Unknown authored spelling', '']) test(`owned ${namespace} plus exact original/year confirms an alternate Cyrillic heading without director spelling: ${director || 'missing'}`, () => {
  const result = alternateIdentity(alternateSource(movie({ name: alternateHeading, sameAs }), { director }));
  assertAlternate(result);
  assert.equal(result.diagnostics.comparisons.directorAliasMatch, director ? false : null);
});

test('owned ID/original/year proof permits missing trusted director metadata and a Movie name matching the exact original', () => {
  assertAlternate(alternateIdentity(alternateSource(movie({ name: film.originalTitle })),
    { ...film, directorCount: null, directorAliases: [], directorPeople: [] }));
});

const alternateFailures = [
  ['conflicting IMDb', { data: movie({ name: alternateHeading, sameAs: ['https://www.imdb.com/title/tt999900002/'] }) }, 'source-stable-id-conflict'],
  ['matching IMDb with conflicting TMDb', { data: movie({ name: alternateHeading, sameAs: ['https://www.imdb.com/title/' + film.imdbId + '/', 'https://www.themoviedb.org/movie/999900002'] }) }, 'source-stable-id-conflict'],
  ['two same-system IDs', { data: movie({ name: alternateHeading, sameAs: ['https://www.imdb.com/title/' + film.imdbId + '/', 'https://www.imdb.com/title/tt999900002/'] }) }, 'source-stable-id-conflict'],
  ['conflicting labelled ID', { changes: { stable: '<tr><td>IMDb:</td><td>tt999900002</td></tr>' } }, 'source-stable-id-conflict'],
  ['Person IDs', { data: movie({ '@type': 'Person', name: alternateHeading }) }, 'director-alias-unestablished'],
  ['another Movie URL', { data: movie({ name: alternateHeading, url: CARD + '-other' }) }, 'director-alias-unestablished'],
  ['nested Movie', { data: { '@context': 'https://schema.org', '@type': 'WebPage', recommendation: movie({ name: alternateHeading }) } }, 'director-alias-unestablished'],
  ['unknown selected IDs', { selected: { ...film, imdbId: null, tmdbId: null } }, 'director-alias-unestablished'],
  ['unknown selected namespace', { data: movie({ name: alternateHeading, sameAs: ['https://www.themoviedb.org/movie/' + film.tmdbId] }), selected: { ...film, tmdbId: null } }, 'director-alias-unestablished'],
  ['missing IDs', { data: movie({ name: alternateHeading, sameAs: undefined }) }, 'director-alias-unestablished'],
  ['labelled-only matching ID', { data: movie({ name: alternateHeading, sameAs: undefined }), changes: { stable: '<tr><td>IMDb:</td><td>' + film.imdbId + '</td></tr>' } }, 'director-alias-unestablished'],
  ['unrelated original', { changes: { original: 'Another original' } }, 'source-title-conflict'],
  ['known alias instead of actual original', { changes: { original: 'Known alternate' }, selected: { ...film, titleAliases: ['Known alternate'] } }, 'source-title-conflict'],
  ['wrong primary year despite matching ID/datePublished', { data: movie({ name: alternateHeading, datePublished: '2001-01-01' }), changes: { year: 2002 }, selected: { ...film, identityContext: { tmdbId: film.tmdbId, releaseEvidence: [{ year: 2002, date: '2002-01-01', type: 1, country: 'US' }] } } }, 'source-year-conflict-unknown-translation'],
  ['missing selected year', { selected: { ...film, year: null } }, 'selected-year-missing'],
  ['canonical conflict', { changes: { url: CARD + '-other' } }, 'source-canonical-conflict'],
  ['duplicate canonical', { transform: html => html.replace('</head>', '<link rel="canonical" href="' + CARD + '"></head>') }, 'source-canonical-ambiguous'],
  ['duplicate H1', { transform: html => html.replace('</h1>', '</h1><h1>' + alternateHeading + ' (2001)</h1>') }, 'source-identity-structure-incomplete'],
  ['duplicate agreeing original H2', { transform: html => html.replace('</h2>', '</h2><h2>' + film.originalTitle + '</h2>') }, 'source-original-title-scope-unestablished'],
  ['competing original H2', { transform: html => html.replace('</h2>', '</h2><h2>Another original</h2>') }, 'source-original-title-scope-unestablished'],
  ['two owned Movies', { data: [movie({ name: alternateHeading }), movie({ name: alternateHeading })] }, 'source-identity-structure-incomplete'],
  ['unsupported semantic context', { data: movie({ name: alternateHeading, '@context': { '@vocab': 'https://schema.org/' } }) }, 'source-identity-structure-incomplete'],
  ['unowned semantic name', { data: movie({ name: 'Another Movie' }) }, 'source-identity-structure-incomplete'],
  ['malformed optional JSON', { changes: { extraScripts: script('{"@type":"Organization",invalid') } }, 'director-alias-unestablished'],
  ['duplicate JSON authority', { changes: { extraScripts: script('{"@type":"Organization","url":"one","url":"two"}') } }, 'source-identity-structure-incomplete'],
  ['malformed known-ID URL', { data: movie({ name: alternateHeading, sameAs: ['https://www.imdb.com/title/' + film.imdbId + '/?private=DO_NOT_PUBLISH'] }) }, 'malformed-source-stable-id'],
  ['non-string sameAs', { data: movie({ name: alternateHeading, sameAs: { '@id': 'https://www.imdb.com/title/' + film.imdbId + '/' } }) }, 'malformed-source-stable-id'],
  ['new sequel number', { data: movie({ name: alternateHeading + ' 2' }), changes: { title: alternateHeading + ' 2' } }, 'source-title-conflict'],
  ['new Roman part', { data: movie({ name: alternateHeading + ' II' }), changes: { title: alternateHeading + ' II' } }, 'source-title-conflict'],
  ['mixed-script heading', { data: movie({ name: 'Інший Authored переклад' }), changes: { title: 'Інший Authored переклад' } }, 'source-title-conflict'],
];
for (const [description, { data = movie({ name: alternateHeading }), changes, selected = film, transform = value => value }, reason] of alternateFailures) {
  test(`owned-ID alternate-heading route withholds ${description}`, async () => {
    const html = transform(alternateSource(data, changes));
    const checked = alternateIdentity(html, selected);
    assert.notEqual(checked.status, 'matched'); assert.equal(checked.reason, reason);
    let calls = 0;
    const fetched = await fetchAssistedKinobaza(CARD, selected, async () => {
      calls++; return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }, { directorAliasLookup: noCrosswalk });
    assert.equal(calls, 1, 'the authored card is read once without a retry');
    assert.notEqual(fetched.identity.status, 'matched'); assert.deepEqual(fetched.candidates, []);
    assert.equal(fetched.localization, undefined, 'a rejected identity cannot donate language blocks');
    assert.doesNotMatch(JSON.stringify(safeIdentityDiagnostic(checked.diagnostics)), /DO_NOT_PUBLISH/);
  });
}

test('alternate-heading owned-ID proof still refuses ambiguous director fields even alongside a matching labelled ID', () => {
  for (const stable of ['', '<tr><td>IMDb:</td><td>' + film.imdbId + '</td></tr>']) {
    for (const changes of [
      { stable: stable + '<tr><td>Режисер:</td><td>Another authored director</td></tr>' },
      { stable, director: 'First person, Second person' },
      { stable, director: '<a href="/persons/authored-one">One</a>, unscoped additional person' },
    ]) {
      const result = alternateIdentity(alternateSource(undefined, changes));
      assert.equal(result.status, 'unresolved'); assert.equal(result.reason, 'director-scope-unestablished');
    }
  }
});

test('a remembered linked-person conflict vetoes alternate-heading film proof without a new profile request', async () => {
  const pointer = { sourceURL: 'https://kinobazaua.com/persons/authored-director', sourceAlias: 'Unknown authored spelling' };
  const html = alternateSource(undefined, { director: '<a href="' + pointer.sourceURL + '">' + pointer.sourceAlias + '</a>' });
  const directorConflictLookup = observed => { assert.deepEqual(observed, pointer); return true; };
  const checked = alternateIdentity(html, film, { directorConflictLookup });
  assert.equal(checked.status, 'unresolved'); assert.equal(checked.reason, 'director-known-person-conflict');
  let requests = 0, personRequests = 0;
  const fetched = await fetchAssistedKinobaza(CARD, film, async () => {
    requests++; return new Response(html, { headers: { 'content-type': 'text/html' } });
  }, { directorAliasLookup: noCrosswalk, directorConflictLookup, verifyDirector: async () => { personRequests++; } });
  assert.equal(requests, 1); assert.equal(personRequests, 0);
  assert.deepEqual(fetched.candidates, []); assert.equal(fetched.localization, undefined);
});

test('alternate-heading identity unlocks only the same authored source language/link rows through presentation and exact preview', async () => {
  const selected = { ...film, id: 'authored-alternate-heading' };
  const megogoURL = 'https://megogo.net/ua/view/999900001-authored.html?exact=%2f&x=1#Keep';
  const netflixURL = 'https://www.netflix.com/title/999900002?exact=%2F&x=1#Keep';
  const blocks = paragraphBlock('megogo', '(укр. аудіо [5.1])', megogoURL.replaceAll('&', '&amp;')) +
    netflixCatalogueBlock({ href: netflixURL.replaceAll('&', '&amp;'), caption: '(укр. субтитри)' });
  const html = alternateSource(undefined, { blocks }).replace(/<div id="availabilityAccordion">[\s\S]*<\/body>/,
    '<div id="availabilityAccordion"></div></body>');
  let requests = 0, personRequests = 0;
  const fetched = await fetchAssistedKinobaza(CARD, selected, async (url, init) => {
    requests++; assert.equal(url, CARD); assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'manual');
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  }, { directorAliasLookup: noCrosswalk, verifyDirector: async () => { personRequests++; } });
  assertAlternate(fetched.identity); assert.equal(requests, 1); assert.equal(personRequests, 0);
  assert.equal(fetched.localization.blocks.length, 2);
  const discovery = composeDiscovery(selected, { tmdb: { result: null }, motn: { result: null }, kinobaza: { result: fetched } });
  const shown = presentMediaGroups(discovery.rows, { filmId: selected.id });
  assert.deepEqual(shown.map(info => info.group.key).sort(), ['megogo', 'netflix']);
  for (const [key, href, audio, subtitles] of [['megogo', megogoURL, '+', '?'], ['netflix', netflixURL, '?', '+']]) {
    const info = shown.find(candidate => candidate.group.key === key);
    assert.equal(info.comparison.audio.symbol, audio); assert.equal(info.comparison.subtitles.symbol, subtitles);
    assert.equal(info.comparison.availability.symbol, '◐', 'language claims do not become independently verified availability');
    const choices = linkChoicesFor(info); assert.equal(choices.length, 1); assert.equal(choices[0].href, href);
    const form = { recommended_medium: 'DVD', purchase_url: 'https://manual.example.invalid/original' };
    const before = { ...form }, preview = makePreview(info.transferRow, form);
    assert.equal(preview.after.purchase_url, href); assert.deepEqual(form, before);
    assert.deepEqual(applyPreview(preview, form), { recommended_medium: key === 'megogo' ? 'Megogo' : 'Netflix', purchase_url: href });
    assert.deepEqual(form, before, 'the authored preview/apply path does not perform Save or write the form');
  }
});

test('semantic ID route distinguishes credited cardinality from ambiguous fields', () => {
  const selected = { ...film, directorCount: 2, directorPeople: [...film.directorPeople, { namespace: 'tmdb:person', personId: 999900002, names: ['Another Person'] }] };
  assert.equal(inspect(movie(), {}, selected).reason, 'explicit-stable-title-year-match');
  assert.equal(inspect(movie(), { stable: '<tr><td>Режисер:</td><td>Second Person</td></tr>' }).reason, 'director-scope-unestablished');
  assert.equal(inspect(movie(), { director: '<a href="https://kinobazaua.com/persons/person-one">Person One</a>, <a href="https://kinobazaua.com/persons/person-two">Person Two</a>' }).reason, 'explicit-stable-title-year-match');
});

test('server-known exact linked-person conflict blocks new semantic bypass, not ordinary spelling uncertainty', async () => {
  const pointer = { sourceURL: 'https://kinobazaua.com/persons/authored-director', sourceAlias: 'Unknown authored spelling' };
  const html = source(movie(), { director: '<a href="' + pointer.sourceURL + '">' + pointer.sourceAlias + '</a>' });
  let conflictChecks = 0;
  const directorConflictLookup = observed => { conflictChecks++; assert.deepEqual(observed, pointer); return true; };
  const result = assistedIdentity(nodes(html), film, CARD, { directorAliasLookup: noCrosswalk, directorConflictLookup });
  assert.equal(conflictChecks, 1); assert.equal(result.status, 'unresolved'); assert.equal(result.reason, 'director-known-person-conflict');
  assert.equal(result.diagnostics.failedGate, 'director-alias');
  for (const lookup of [undefined, () => false, () => ({ status: 'unresolved' })]) {
    const ordinary = assistedIdentity(nodes(html), film, CARD, { directorAliasLookup: noCrosswalk, directorConflictLookup: lookup });
    assert.equal(ordinary.reason, 'explicit-stable-title-year-match');
  }
  let requests = 0, personRequests = 0;
  const fetched = await fetchAssistedKinobaza(CARD, film, async () => { requests++; return new Response(html, { headers: { 'content-type': 'text/html' } }); },
    { directorAliasLookup: noCrosswalk, directorConflictLookup, verifyDirector: async () => { personRequests++; } });
  assert.equal(requests, 1); assert.equal(personRequests, 0); assert.equal(fetched.identity.reason, 'director-known-person-conflict');
  assert.deepEqual(fetched.candidates, []);
});

test('HTML through extraction retains precise film link and track values for semantic identity route', async () => {
  let requests = 0;
  const result = await fetchAssistedKinobaza(CARD, film, async (url, init) => {
    requests++; assert.equal(url, CARD); assert.equal(init.redirect, 'manual');
    return new Response(source(), { headers: { 'content-type': 'text/html' } });
  }, { directorAliasLookup: noCrosswalk });
  assert.equal(requests, 1); assert.equal(result.identity.reason, 'explicit-stable-title-year-match');
  assert.ok(result.candidates.some(candidate => candidate.href === 'https://tv.apple.com/ua/movie/authored/umc.cmc.authoronly?at=AUTHOR%2fONLY'));
  assert.ok(result.localization.blocks.length > 0);
  assert.doesNotMatch(JSON.stringify(safeIdentityDiagnostic(result.identity.diagnostics)), /https?:|tt999900001|999900001|DO_NOT_PUBLISH/);
});
