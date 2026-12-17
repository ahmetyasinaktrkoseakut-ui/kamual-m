import * as cheerio from 'cheerio';
import { extractMetadataFromText, stripHtmlAndBbCode } from '../matcher';
import { JobListing } from '../types';

const MEMURLAR_URL = 'https://ilan.memurlar.net/';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,*/*',
};

function decodeWindows1254(buffer: ArrayBuffer): string {
  return new TextDecoder('windows-1254').decode(buffer);
}

export async function fetchMemurlarDetail(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const html = decodeWindows1254(await res.arrayBuffer());
    const $ = cheerio.load(html);
    $('script, style, nav, header, footer, aside').remove();
    const content =
      $('.Detail, .detail, #Content, article, main').text().trim() ||
      $('body').text().trim();
    return stripHtmlAndBbCode(content).slice(0, 12000);
  } catch {
    return null;
  }
}

export async function scrapeMemurlar(): Promise<JobListing[]> {
  const res = await fetch(MEMURLAR_URL, {
    headers: HEADERS,
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Memurlar.net HTTP ${res.status}`);
  }
  const html = decodeWindows1254(await res.arrayBuffer());
  const $ = cheerio.load(html);
  const items: JobListing[] = [];
  const seen = new Set<string>();

  $('a[href*="/ilan/"]').each((_, el) => {
    const rawHref = $(el).attr('href')?.trim();
    if (!rawHref) return;
    const idMatch = rawHref.match(/\/ilan\/(\d+)\//);
    if (!idMatch) return;

    const ilanId = idMatch[1];
    if (seen.has(ilanId)) return;

    const rawText = $(el).text().replace(/\s+/g, ' ').trim();
    if (!rawText || rawText.length < 10) return;
    seen.add(ilanId);

    const heading =
      $(el).find('h1, h2, h3, h4, strong, .title, span').first().text().replace(/\s+/g, ' ').trim() ||
      rawText;
    const title = heading.length >= 10 && heading.length <= 130 ? heading : rawText.slice(0, 115);
    const summary = rawText.length > title.length ? rawText : title;

    const fullUrl = rawHref.startsWith('http')
      ? rawHref
      : rawHref.startsWith('//')
        ? `https:${rawHref}`
        : `https://ilan.memurlar.net${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;

    const meta = extractMetadataFromText(summary);
    const instMatch = title.match(
      /^(.+?)(?:\s+\d+\s+(?:İşçi|Sözleşmeli|Memur|Personel|VHKİ|Uzman|Mühendis|Öğretim|Güvenlik|Zabıta|İtfaiye)|(?:\s+Öğretim\s+(?:Üyesi|Elemanı)))/i
    );
    const institution = instMatch ? instMatch[1].trim() : title.split(' ').slice(0, 3).join(' ');

    items.push({
      id: `mem_${ilanId}`,
      source: 'memurlar',
      sourceLabel: 'Memurlar.net',
      title,
      institution,
      category: meta.category,
      educationTags: meta.educationTags,
      kpssRequired: meta.kpssRequired,
      minKpssScore: meta.minKpssScore,
      quota: meta.quota,
      city: meta.city,
      dateRangeText: null,
      publishedAt: new Date().toISOString(),
      deadlineAt: null,
      url: fullUrl,
      applyUrl: fullUrl,
      logoUrl: null,
      rawSummary: summary,
    });
  });

  return items.slice(0, 50);
}
