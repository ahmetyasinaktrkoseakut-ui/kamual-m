import * as cheerio from 'cheerio';
import {
  extractMetadataFromText,
  parseTurkishDateRangeToDeadline,
} from '../matcher';
import { JobListing } from '../types';

const SBB_URL = 'https://kamuilan.sbb.gov.tr/';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,*/*',
};

export async function scrapeSbb(): Promise<JobListing[]> {
  const res = await fetch(SBB_URL, {
    headers: HEADERS,
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`SBB Kamu İlan HTTP ${res.status}`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);
  const items: JobListing[] = [];
  const seen = new Set<string>();

  $('a[href^="ilanDetay.aspx"]').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (!href) return;

    const institution = $(el).find('span.black').text().replace(/\s+/g, ' ').trim();
    const patrol = $(el).find('span.patrol').text().replace(/\s+/g, ' ').trim();
    const dateRangeText = $(el).find('span.h5date').text().replace(/\s+/g, ' ').trim();
    const imgSrc = $(el).find('img').attr('src')?.split('#')[0]?.trim() || null;

    if (!institution && !patrol) return;
    const dedupKey = `${institution}|${patrol}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const fullTitle = `${institution} - ${patrol}`;
    const fullUrl = `${SBB_URL}${href.replace(/^\//, '')}`;
    const logoUrl = imgSrc
      ? `${SBB_URL}${imgSrc.replace(/^\.\//, '').replace(/^\//, '')}`
      : null;

    const meta = extractMetadataFromText(fullTitle);
    const deadlineAt = parseTurkishDateRangeToDeadline(dateRangeText || null);

    items.push({
      id: `sbb_${Buffer.from(dedupKey).toString('base64url').slice(0, 20)}`,
      source: 'sbb',
      sourceLabel: 'SBB Kamu İlan',
      title: fullTitle,
      institution: institution || 'Kamu Kurumu',
      category: meta.category === 'diger' ? 'sozlesmeli' : meta.category,
      educationTags: meta.educationTags,
      kpssRequired: meta.kpssRequired,
      minKpssScore: meta.minKpssScore,
      quota: meta.quota,
      city: meta.city,
      dateRangeText: dateRangeText || null,
      publishedAt: new Date().toISOString(),
      deadlineAt,
      url: fullUrl,
      applyUrl: fullUrl,
      logoUrl,
      rawSummary: `${institution} ${patrol} (${dateRangeText || 'Tarih ilanda'})`,
    });
  });

  return items;
}
