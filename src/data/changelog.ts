import releasesData from './releases.json';

export type ReleaseHighlightType = 'feature' | 'improvement' | 'fix';

export interface ReleaseHighlight {
  type: ReleaseHighlightType;
  text: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  title: string;
  summary?: string;
  highlights: ReleaseHighlight[];
  releaseUrl?: string;
}

export const GITHUB_REPO: string = releasesData.githubRepo || 'xyzleonn/kinovault';
export const GITHUB_RELEASES_URL: string =
  releasesData.releasesUrl || `https://github.com/${GITHUB_REPO}/releases`;

export const CHANGELOG: ChangelogRelease[] = (releasesData.releases ?? []).map((rel) => ({
  version: rel.version,
  date: rel.date,
  title: rel.title,
  summary: rel.summary,
  highlights: (rel.highlights ?? []).map((h) => ({
    type:
      h.type === 'feature' || h.type === 'improvement' || h.type === 'fix'
        ? h.type
        : 'improvement',
    text: h.text,
  })),
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v${rel.version}`,
}));

/**
 * Parses markdown bullets and section headings from a GitHub Release body
 * into structured feature / improvement / fix highlights.
 */
export function parseGitHubReleaseBody(body?: string | null): ReleaseHighlight[] {
  if (!body || !body.trim()) return [];
  const lines = body.split(/\r?\n/);
  const result: ReleaseHighlight[] = [];
  let currentSection: ReleaseHighlightType = 'improvement';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Detect section headers like "### Neue Funktionen", "### Bugfixes", "### Verbesserungen"
    if (/^#{1,4}\s+/.test(line)) {
      const header = line.replace(/^#{1,4}\s+/, '').toLowerCase();
      if (/\b(neu|feature|features|highlights|hinzugefügt)\b/.test(header)) {
        currentSection = 'feature';
      } else if (/\b(fix|bug|bugs|behoben|fehler)\b/.test(header)) {
        currentSection = 'fix';
      } else if (/\b(optim|verbess|improv|perf|ui|ux|design)\b/.test(header)) {
        currentSection = 'improvement';
      }
      continue;
    }

    // Parse bullet lines "- ...", "* ...", "• ..."
    const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (!bulletMatch) continue;

    const cleanText = bulletMatch[1]
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim();
    if (!cleanText || cleanText.length < 4) continue;
    // Skip SHA256 or install boilerplate lines
    if (/^(sha256|xattr|checksums)/i.test(cleanText)) continue;

    let type: ReleaseHighlightType = currentSection;
    if (/^(✨|neu:|feat:|feature:)/i.test(cleanText)) {
      type = 'feature';
    } else if (/^(🐛|fix:|bugfix:|behoben:)/i.test(cleanText)) {
      type = 'fix';
    } else if (/^(⚡|perf:|ui:|optim)/i.test(cleanText)) {
      type = 'improvement';
    }

    result.push({
      type,
      text: cleanText.replace(/^(✨|🐛|⚡)\s*/, ''),
    });
  }

  return result.slice(0, 14);
}
