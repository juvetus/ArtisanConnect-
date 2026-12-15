import type { CollectedNotice } from './opportunity-sources.js';

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeUrl(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    url.hostname = url.hostname.replace(/^www\./, '');
    return `${url.hostname}${url.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return normalize(value);
  }
}

function deadlineKey(value: Date | null): string {
  return value && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : '';
}

export function buildOpportunityFingerprint(notice: CollectedNotice): string {
  const reference = normalize(notice.reference);
  const organization = normalize(notice.organization);
  const deadline = deadlineKey(notice.deadline);
  if (reference) return `reference:${reference}:${organization}:${deadline}`;

  return [
    'notice',
    normalize(notice.title),
    organization,
    deadline,
    normalizeUrl(notice.sourceUrl),
  ].join(':');
}

export function shouldAlertRepeatedFailure(runs: Array<{ status: string }>): boolean {
  if (runs.length < 3) return false;
  return runs.slice(0, 3).every((run) => run.status === 'failed')
    && (runs.length < 4 || runs[3].status !== 'failed');
}
