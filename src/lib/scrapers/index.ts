import { normalizeTr } from '../matcher';
import { JobListing, SourceStat } from '../types';
import { scrapeKariyerKapisi } from './kariyerkapisi';
import { scrapeMemurlar } from './memurlar';
import { scrapeOsymAndNews } from './osymAndNews';
import { scrapeSbb } from './sbb';

const SOURCE_PRIORITY: Record<JobListing['source'], number> = {
  osym: 5,
  kariyerkapisi: 4,
  sbb: 3,
  memurlar: 2,
  isinolsa: 1,
};

function deduplicateListings(listings: JobListing[]): JobListing[] {
  const sorted = [...listings].sort(
    (a, b) => SOURCE_PRIORITY[b.source] - SOURCE_PRIORITY[a.source]
  );
  const kept: JobListing[] = [];
  const seenKeys = new Set<string>();

  for (const item of sorted) {
    const cleanTitle = normalizeTr(item.title)
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\b(alacak|alimi|alımı|ilanı|ilani|personel|adet|kişilik|kişi)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);

    const key = `${item.source === 'osym' ? 'osym_' : ''}${cleanTitle}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    kept.push(item);
  }

  return kept;
}

export async function scrapeAllSources(): Promise<{
  listings: JobListing[];
  sourceStats: SourceStat[];
  scannedAt: string;
}> {
  const tasks = [
    { source: 'kariyerkapisi' as const, label: 'Kariyer Kapısı', fn: scrapeKariyerKapisi },
    { source: 'sbb' as const, label: 'SBB Kamu İlan', fn: scrapeSbb },
    { source: 'memurlar' as const, label: 'Memurlar.net', fn: scrapeMemurlar },
    { source: 'osym' as const, label: 'ÖSYM & Güncel', fn: scrapeOsymAndNews },
  ];

  const settled = await Promise.allSettled(tasks.map((t) => t.fn()));

  const allListings: JobListing[] = [];
  const sourceStats: SourceStat[] = [];

  settled.forEach((res, idx) => {
    const task = tasks[idx];
    if (res.status === 'fulfilled') {
      allListings.push(...res.value);
      sourceStats.push({
        source: task.source,
        label: task.label,
        count: res.value.length,
        ok: true,
      });
    } else {
      sourceStats.push({
        source: task.source,
        label: task.label,
        count: 0,
        ok: false,
        error: res.reason instanceof Error ? res.reason.message : 'Bağlantı hatası',
      });
    }
  });

  const listings = deduplicateListings(allListings);
  return {
    listings,
    sourceStats,
    scannedAt: new Date().toISOString(),
  };
}
