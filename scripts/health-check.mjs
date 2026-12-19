#!/usr/bin/env node
// Prüft die inoffiziellen Datenquellen, von denen KinoVault abhängt:
// JustWatch GraphQL (Discovery, siehe server/apiCore.ts) und Letterboxd
// (Filmseiten/Ratings, siehe server/apiCore.ts). Exit 1 bei Bruch, damit
// der Health-Check-Workflow ein Issue öffnen kann.
const UA = 'Mozilla/5.0 (compatible; KinoVaultHealthCheck/1.0)';
const failures = [];

async function checkJustWatch() {
  const query = `query GetPopularDiscover($country: Country!, $language: Language!, $first: Int!) {
    popularTitles(country: $country, first: $first) {
      edges { node { id content(country: $country, language: $language) { title posterUrl } } }
    }
  }`;
  const res = await fetch('https://apis.justwatch.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ operationName: 'GetPopularDiscover', query, variables: { country: 'DE', language: 'de', first: 1 } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const title = json?.data?.popularTitles?.edges?.[0]?.node?.content?.title;
  if (json.errors?.length || !title) throw new Error(`Unerwartete Antwort: ${JSON.stringify(json).slice(0, 300)}`);
  console.log(`JustWatch OK (erster Titel: ${title})`);
}

async function checkLetterboxd() {
  const res = await fetch('https://letterboxd.com/film/the-batman-part-ii/', {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  if (!html.includes('letterboxd') || html.length < 5000) throw new Error(`Unerwartete Antwort (${html.length} Bytes)`);
  console.log('Letterboxd OK');
}

for (const [name, fn] of [['JustWatch', checkJustWatch], ['Letterboxd', checkLetterboxd]]) {
  try { await fn(); } catch (e) { failures.push(`${name}: ${e.message}`); console.error(`${name} FEHLER: ${e.message}`); }
}
if (failures.length) { console.error(`\nHealth-Check fehlgeschlagen:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('Alle Datenquellen erreichbar.');
