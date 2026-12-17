import * as cheerio from 'cheerio';
import { extractMetadataFromText, normalizeTr, stripHtmlAndBbCode } from '../matcher';
import { JobListing } from '../types';

const RSS_URL = 'https://kariyerkapisi.gov.tr/RSS';
const DETAIL_API_URL = 'https://api.kariyerkapisi.gov.tr/api/ilan/GetIlanPreviewPublic';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/xml,text/xml,application/json,*/*',
};

export interface KariyerKapisiPreview {
  logo_Path?: string;
  kurumAdi?: string;
  birimAdi?: string;
  ilanBaslik?: string;
  ilanMetni?: string;
  ilN_NO?: string;
  ilanTuru?: string;
  basTarih?: string;
  bitTarih?: string;
  eDevletServisURL?: string | null;
  eDevletteGorunsun?: number;
  basvuruLinki?: string | null;
  kontenjan?: number | null;
}

export async function fetchKariyerKapisiDetail(
  guid: string
): Promise<KariyerKapisiPreview | null> {
  try {
    const res = await fetch(DETAIL_API_URL, {
      method: 'POST',
      headers: {
        'User-Agent': HEADERS['User-Agent'],
        'Content-Type': 'application/json',
        Origin: 'https://kariyerkapisi.gov.tr',
        Referer: 'https://kariyerkapisi.gov.tr/',
      },
      body: JSON.stringify({ IlanGuid: guid }),
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as KariyerKapisiPreview;
    return data && data.ilanBaslik ? data : null;
  } catch {
    return null;
  }
}

export async function scrapeKariyerKapisi(): Promise<JobListing[]> {
  const res = await fetch(RSS_URL, {
    headers: HEADERS,
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Kariyer Kapısı HTTP ${res.status}`);
  }
  const xml = await res.text();
  const $ = cheerio.load(xml, { xmlMode: true });
  const items: JobListing[] = [];

  $('item').each((_, el) => {
    const title = $(el).find('title').text().trim();
    const link = $(el).find('link').text().trim();
    const categoryText = $(el).find('category').text().trim();
    const description = $(el).find('description').text().trim();
    const pubDate = $(el).find('pubDate').text().trim();
    const enclosureUrl = $(el).find('enclosure').attr('url') || null;

    if (!title || !link) return;

    const guidMatch = link.match(/[?&]i=([0-9a-f-]{20,})/i);
    const guid = guidMatch ? guidMatch[1] : undefined;

    const parts = title.split(' - ');
    const institution = parts.length > 1 ? parts[0].trim() : 'Kamu Kurumu';
    const meta = extractMetadataFromText(`${title} ${categoryText} ${description}`);

    let category = meta.category;
    const catNorm = normalizeTr(categoryText);
    if (catNorm.includes('sözleşmeli')) category = 'sozlesmeli';
    else if (catNorm.includes('işçi')) category = 'isci';
    else if (catNorm.includes('akademik')) category = 'akademik';
    else if (catNorm.includes('memur')) category = 'memur';

    const parsedPub = pubDate ? new Date(pubDate) : null;
    const publishedAt =
      parsedPub && !Number.isNaN(parsedPub.getTime()) ? parsedPub.toISOString() : null;

    items.push({
      id: `kk_${guid || Buffer.from(link).toString('base64url').slice(0, 16)}`,
      source: 'kariyerkapisi',
      sourceLabel: 'Kariyer Kapısı',
      title,
      institution,
      category,
      educationTags: meta.educationTags,
      kpssRequired: meta.kpssRequired,
      minKpssScore: meta.minKpssScore,
      quota: meta.quota,
      city: meta.city,
      dateRangeText: null,
      publishedAt,
      deadlineAt: null,
      url: link,
      applyUrl: link,
      logoUrl: enclosureUrl,
      rawSummary: description || title,
      guid,
    });
  });

  // Enrich up to 14 non-academic items with official preview API details (concurreny 4)
  const candidates = items
    .filter((i) => i.guid && i.category !== 'akademik')
    .slice(0, 14);

  const batchSize = 4;
  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        if (!item.guid) return;
        const preview = await fetchKariyerKapisiDetail(item.guid);
        if (!preview) return;
        const plain = stripHtmlAndBbCode(preview.ilanMetni || '');
        const meta = extractMetadataFromText(`${item.title} ${plain.slice(0, 4000)}`);
        item.rawSummary = plain.slice(0, 600) || item.rawSummary;
        if (preview.kontenjan && preview.kontenjan > 0) item.quota = preview.kontenjan;
        else if (meta.quota) item.quota = meta.quota;
        if (preview.bitTarih) {
          const d = new Date(preview.bitTarih);
          if (!Number.isNaN(d.getTime())) item.deadlineAt = d.toISOString();
        }
        if (preview.basTarih && preview.bitTarih) {
          const b = new Date(preview.basTarih).toLocaleDateString('tr-TR', {
            day: 'numeric',
            month: 'short',
          });
          const e = new Date(preview.bitTarih).toLocaleDateString('tr-TR', {
            day: 'numeric',
            month: 'short',
          });
          item.dateRangeText = `${b} - ${e}`;
        }
        if (preview.basvuruLinki && preview.basvuruLinki.startsWith('http')) {
          item.applyUrl = preview.basvuruLinki;
        }
        if (meta.kpssRequired !== 'unknown') item.kpssRequired = meta.kpssRequired;
        if (meta.minKpssScore !== null) item.minKpssScore = meta.minKpssScore;
        if (meta.educationTags.some((t) => t !== 'belirsiz')) {
          item.educationTags = meta.educationTags;
        }
        if (!item.city && meta.city) item.city = meta.city;
      })
    );
  }

  return items;
}
