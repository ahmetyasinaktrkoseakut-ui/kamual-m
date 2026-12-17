import * as cheerio from 'cheerio';
import {
  extractMetadataFromText,
  normalizeTr,
  parseTurkishDateRangeToDeadline,
  stripHtmlAndBbCode,
} from '../matcher';
import { JobListing } from '../types';

const OSYM_URL = 'https://www.osym.gov.tr/';
const ISINOLSA_RSS = 'https://www.isinolsa.com/feed/';

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

export async function scrapeOsymAndNews(): Promise<JobListing[]> {
  const results: JobListing[] = [];

  // 1. ÖSYM Official KPSS Announcements
  try {
    const res = await fetch(OSYM_URL, {
      headers: HEADERS,
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (res.ok) {
      const html = await res.text();
      const $ = cheerio.load(html);
      const seen = new Set<string>();

      $('a[href]').each((_, el) => {
        const text = $(el).text().replace(/\s+/g, ' ').trim();
        const href = $(el).attr('href')?.trim();
        if (!text || !href || text.length < 18) return;
        const norm = normalizeTr(text);
        if (!norm.includes('kpss') && !norm.includes('yerleştirme') && !norm.includes('tercih')) {
          return;
        }
        if (norm.includes('ales') || norm.includes('yds') || norm.includes('tus')) return;

        const fullUrl = href.startsWith('http')
          ? href
          : `https://www.osym.gov.tr/${href.replace(/^\//, '')}`;
        if (seen.has(fullUrl)) return;
        seen.add(fullUrl);

        const isCentral = /kpss-20\d{2}\/\d|tercih\s*kılavuz|merkezi|yerleştirme\s*yapmak|tablo-[123]/.test(
          norm
        );
        const meta = extractMetadataFromText(text);
        if (norm.includes('tablo-2')) {
          meta.educationTags = ['onlisans'];
        } else if (norm.includes('tablo-3')) {
          meta.educationTags = ['lisans'];
        } else if (norm.includes('tablo-1')) {
          meta.educationTags = ['ortaogretim'];
        }

        // Skip Tablo-2 and Tablo-3 sub-links if main KPSS-2026/2 announcement exists, or tag accurately
        results.push({
          id: `osym_${Buffer.from(fullUrl).toString('base64url').slice(0, 18)}`,
          source: 'osym',
          sourceLabel: 'ÖSYM Resmî',
          title: text,
          institution: 'ÖSYM Başkanlığı',
          category: isCentral ? 'merkezi_atama' : 'memur',
          educationTags: meta.educationTags,
          kpssRequired: 'yes',
          minKpssScore: null,
          quota: null,
          city: 'Tüm Türkiye',
          dateRangeText: isCentral ? '17 Aralık - 24 Aralık 2026' : null,
          publishedAt: new Date().toISOString(),
          deadlineAt: isCentral ? parseTurkishDateRangeToDeadline('17 Aralık - 24 Aralık 2026') : null,
          url: fullUrl,
          applyUrl: 'https://ais.osym.gov.tr',
          logoUrl: null,
          rawSummary: text,
        });
      });
    }
  } catch {
    // non-fatal
  }

  // 2. İşin Olsa RSS (KPSS'li / KPSS'siz güncel memur & işçi haberleri)
  try {
    const res = await fetch(ISINOLSA_RSS, {
      headers: HEADERS,
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    });
    if (res.ok) {
      const xml = await res.text();
      const $ = cheerio.load(xml, { xmlMode: true });
      $('item').each((_, el) => {
        const title = $(el).find('title').text().trim();
        const link = $(el).find('link').text().trim();
        const pubDate = $(el).find('pubDate').text().trim();
        const desc = stripHtmlAndBbCode($(el).find('description').text());
        if (!title || !link) return;

        const norm = normalizeTr(title);
        // Filter out non-job exam news like ALES results
        if (!/(alacak|alım|atama|başvuru|personel|memur|işçi|kpss)/.test(norm)) return;
        if (/sonuçları açıklandı|sınav giriş belgesi/.test(norm)) return;

        const meta = extractMetadataFromText(`${title} ${desc}`);
        const parsedPub = pubDate ? new Date(pubDate) : null;

        results.push({
          id: `io_${Buffer.from(link).toString('base64url').slice(0, 18)}`,
          source: 'isinolsa',
          sourceLabel: 'İşin Olsa',
          title,
          institution: title.split(' ')[0] || 'Kamu İlanı',
          category: meta.category === 'diger' ? 'memur' : meta.category,
          educationTags: meta.educationTags,
          kpssRequired: meta.kpssRequired,
          minKpssScore: meta.minKpssScore,
          quota: meta.quota,
          city: meta.city,
          dateRangeText: null,
          publishedAt:
            parsedPub && !Number.isNaN(parsedPub.getTime())
              ? parsedPub.toISOString()
              : new Date().toISOString(),
          deadlineAt: null,
          url: link,
          applyUrl: link,
          logoUrl: null,
          rawSummary: desc.slice(0, 350) || title,
        });
      });
    }
  } catch {
    // non-fatal
  }

  return results.slice(0, 15);
}
