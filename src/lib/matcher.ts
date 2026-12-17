import {
  CandidateProfile,
  EducationTag,
  JobListing,
  ListingCategory,
  MatchReason,
  RuleMatchResult,
} from './types';

export const TURKISH_CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara',
  'Antalya', 'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman',
  'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa',
  'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne',
  'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun',
  'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir',
  'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri',
  'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya',
  'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde',
  'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas',
  'Şanlıurfa', 'Şırnak', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak',
  'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

const MONTHS_TR: Record<string, number> = {
  ocak: 0,
  subat: 1,
  şubat: 1,
  mart: 2,
  nisan: 3,
  mayis: 4,
  mayıs: 4,
  haziran: 5,
  temmuz: 6,
  agustos: 7,
  ağustos: 7,
  eylul: 8,
  eylül: 8,
  ekim: 9,
  kasim: 10,
  kasım: 10,
  aralik: 11,
  aralık: 11,
};

export function normalizeTr(input: string): string {
  return (input || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[’‘`']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlAndBbCode(input: string): string {
  if (!input) return '';
  return input
    .replace(/\[\/?[^\]]+\]/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseTurkishDateRangeToDeadline(
  rangeText: string | null,
  referenceDate = new Date()
): string | null {
  if (!rangeText) return null;
  const norm = normalizeTr(rangeText);

  // Formats: "17 aralık - 24 aralık", "17 aralık 2026 - 4 ocak 2027", "24.12.2026"
  const fullDates = [...norm.matchAll(/(\d{1,2})[./](\d{1,2})[./](20\d{2})/g)];
  if (fullDates.length > 0) {
    const last = fullDates[fullDates.length - 1];
    const d = new Date(Number(last[3]), Number(last[2]) - 1, Number(last[1]), 23, 59, 59);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  const trDates = [
    ...norm.matchAll(
      /(\d{1,2})\s+(ocak|şubat|subat|mart|nisan|mayıs|mayis|haziran|temmuz|ağustos|agustos|eylül|eylul|ekim|kasım|kasim|aralık|aralik)(?:\s+(20\d{2}))?/g
    ),
  ];
  if (trDates.length === 0) return null;

  const first = trDates[0];
  const last = trDates[trDates.length - 1];
  const startMonth = MONTHS_TR[first[2]];
  const endMonth = MONTHS_TR[last[2]];
  const endDay = Number(last[1]);

  let year = last[3] ? Number(last[3]) : referenceDate.getFullYear();
  if (!last[3]) {
    const refMonth = referenceDate.getMonth();
    // Example: today is Dec 2026 and date range is "17 Aralık - 4 Ocak" or "1 Mart - 12 Mart"
    if (endMonth < startMonth || (refMonth >= 10 && endMonth <= 3)) {
      year = referenceDate.getFullYear() + 1;
    }
  }

  const deadline = new Date(year, endMonth, endDay, 23, 59, 59);
  return Number.isNaN(deadline.getTime()) ? null : deadline.toISOString();
}

export function extractMetadataFromText(text: string): {
  city: string | null;
  quota: number | null;
  kpssRequired: 'yes' | 'no' | 'unknown';
  minKpssScore: number | null;
  educationTags: EducationTag[];
  category: ListingCategory;
} {
  const norm = normalizeTr(text);

  // City match (search longest first or exact word boundary)
  let city: string | null = null;
  for (const c of TURKISH_CITIES) {
    const cNorm = normalizeTr(c);
    const re = new RegExp(`(^|[\\s,/\\-(])${cNorm}(?:['’]?[a-zçğıöşü]*)?([\\s,/\\-.)]|$)`, 'i');
    if (re.test(norm)) {
      city = c;
      break;
    }
  }

  // Quota match
  let quota: number | null = null;
  const qMatch =
    norm.match(/\b(\d{1,4})\s+(?:adet\s+)?(?:kişilik|kişi|personel|memur|işçi|sözleşmeli|kadro|pozisyon|uzman|mühendis|güvenlik|destek|hizmetli|şoför|bilişim|öğretim|asistan|hekim)/i) ||
    norm.match(/(\d{1,4})\s*(?:adet|kişi)\b/i);
  if (qMatch) {
    const num = Number(qMatch[1]);
    if (num > 0 && num < 50000) quota = num;
  }

  // KPSS requirement
  let kpssRequired: 'yes' | 'no' | 'unknown' = 'unknown';
  if (
    /kpss['’]?\s*siz|kpss\s*şartsız|kpss\s*şartı\s*(?:yok|aranmaz|aranmamaktadır)|kpss\s*olmadan|kpss\s*puansız/.test(
      norm
    )
  ) {
    kpssRequired = 'no';
  } else if (/kpss|merkezi\s*(?:atama|yerleştirme)|p94|p93|p3\b/.test(norm)) {
    kpssRequired = 'yes';
  }

  // Min KPSS score(s)
  const scoreMatches = [
    ...norm.matchAll(/(?:en\s*az\s*|taban\s*|asgari\s*)?(50|55|60|65|70|75|80|85|90)\s*(?:ve\s*üzeri\s*)?(?:puan|kpss)/g),
    ...norm.matchAll(/kpss\s*(?:\([a-z0-9]+\)\s*)?(?:en\s*az\s*)?(50|55|60|65|70|75|80|85|90)/g),
  ];
  let minKpssScore: number | null = null;
  if (scoreMatches.length > 0) {
    const nums = scoreMatches.map((m) => Number(m[1])).filter((n) => !Number.isNaN(n));
    if (nums.length > 0) {
      // Take the lowest mentioned threshold (e.g., "60 ve 70 KPSS" -> 60)
      minKpssScore = Math.min(...nums);
    }
  }

  // Education tags
  const tags = new Set<EducationTag>();
  if (/ilköğretim|ortaokul/.test(norm)) tags.add('ilkogretim');
  if (/ortaöğretim|lise\s*mezun|lise\s*ve\s*dengi|2001\b|p94\b/.test(norm)) tags.add('ortaogretim');
  if (/ön\s*lisans|önlisans|p93\b/.test(norm)) tags.add('onlisans');
  if (/lisans\s*mezun|fakülte|\blisans\b(?!\s*üstü)|p3\b|uzman\s*yardımcısı|müfettiş\s*yardımcısı|avukat|mühendis|kontrolör/.test(norm)) {
    tags.add('lisans');
  }
  if (tags.size === 0) tags.add('belirsiz');

  // Category
  let category: ListingCategory = 'diger';
  if (/merkezi\s*(?:atama|yerleştirme)|kpss-20\d{2}\/\d|tercih\s*kılavuzu/.test(norm)) {
    category = 'merkezi_atama';
  } else if (/öğretim\s*üyesi|öğretim\s*elemanı|araştırma\s*görevlisi|doktor\s*öğretim|profesör|doçent|akademik\s*personel/.test(norm)) {
    category = 'akademik';
  } else if (/işçi|daimi\s*işçi|geçici\s*işçi|işkur|beko|temizlik\s*işçisi/.test(norm)) {
    category = 'isci';
  } else if (/4\/b|sözleşmeli/.test(norm)) {
    category = 'sozlesmeli';
  } else if (/memur|zabıt\s*katibi|infaz\s*ve\s*koruma|uzman\s*yardımcısı|müfettiş|bekçi|polis|asker/.test(norm)) {
    category = 'memur';
  }

  return {
    city,
    quota,
    kpssRequired,
    minKpssScore,
    educationTags: Array.from(tags),
    category,
  };
}

export function evaluateListing(
  listing: JobListing,
  profile: CandidateProfile
): RuleMatchResult {
  // If Gemini already analyzed this listing, surface its verdict cleanly
  if (listing.aiAnalysis) {
    const ai = listing.aiAnalysis;
    const status =
      ai.verdict === 'UYGUN'
        ? 'uygun'
        : ai.verdict === 'KISMEN_UYGUN' || ai.verdict === 'INCELEME_GEREKLI'
          ? 'incele'
          : 'uygun_degil';
    const reasons: MatchReason[] = [
      {
        label: `Gemini AI: %${ai.matchScore} uyum`,
        type: status === 'uygun' ? 'ok' : status === 'incele' ? 'warn' : 'fail',
      },
      ...ai.eligiblePositions.slice(0, 2).map((p) => ({
        label: p,
        type: 'ok' as const,
      })),
      ...ai.missingRequirements.slice(0, 2).map((m) => ({
        label: m,
        type: 'fail' as const,
      })),
    ];
    return { status, score: ai.matchScore, reasons };
  }

  const combined = normalizeTr(
    `${listing.institution} ${listing.title} ${listing.rawSummary}`
  );
  const reasons: MatchReason[] = [];
  let score = 55;
  let hardBlock = false;

  // 1. Excluded keywords (e.g., gassal, öğretim üyesi, etc.)
  for (const kw of profile.excludedKeywords) {
    const k = normalizeTr(kw);
    if (k && combined.includes(k)) {
      hardBlock = true;
      reasons.push({ label: `Hariç tutulan: ${kw}`, type: 'fail' });
    }
  }

  // 2. Academic category check for non-academic profile
  if (listing.category === 'akademik' && profile.educationLevel !== 'lisans') {
    hardBlock = true;
    if (!reasons.some((r) => r.type === 'fail')) {
      reasons.push({ label: 'Akademik kadro (Lisans/Doktora)', type: 'fail' });
    }
  }

  // 3. Education compatibility when profile is ortaogretim
  const mentionsLise = /ortaöğretim|lise|herhangi\s*bir\s*ortaöğretim|2001\b|p94\b/.test(combined);
  const mentionsHigherOnlyRole =
    /uzman\s*yardımcısı|müfettiş\s*yardımcısı|bilişim\s*personeli|sözleşmeli\s*bilişim|\bavukat\b|\bmühendis\b|\bmimar\b|\btabip\b|\bhekim\b|\beczacı\b|diş\s*tabibi|veteriner|\bhemşire\b|\bebe\b|\bpsikolog\b|sosyal\s*çalışmacı|\bhakim\b|\bsavcı\b|kaymakam|muhasebat\s*kontrolör|vergi\s*müfettiş|denetçi|\bi̇lahiyat\b|önlisans\s*mezun|ön\s*lisans\s*mezun|lisans\s*mezun|yüksek\s*lisans|doktora/.test(
      combined
    );
  const taggedHigherOnly =
    !listing.educationTags.includes('ortaogretim') &&
    !listing.educationTags.includes('ilkogretim') &&
    !listing.educationTags.includes('belirsiz') &&
    (listing.educationTags.includes('onlisans') || listing.educationTags.includes('lisans'));

  if (profile.educationLevel === 'ortaogretim') {
    if (mentionsLise && !taggedHigherOnly) {
      score += 24;
      reasons.push({ label: 'Ortaöğretim / Lise uygun', type: 'ok' });
    } else if (mentionsHigherOnlyRole || taggedHigherOnly) {
      hardBlock = true;
      reasons.push({ label: 'Lisans/Önlisans veya uzmanlık şartı', type: 'fail' });
    } else if (
      /sözleşmeli\s*personel|destek\s*personeli|hizmetli|şoför|işçi|memur\s*al/.test(combined)
    ) {
      score += 10;
      reasons.push({ label: 'Lise kadrosu olabilir (İncele)', type: 'warn' });
    }
  }

  // 4. KPSS check
  if (listing.kpssRequired === 'no') {
    if (profile.includeKpssFree) {
      score += 22;
      reasons.push({ label: "KPSS'siz / KPSS Şartsız", type: 'ok' });
    } else {
      hardBlock = true;
      reasons.push({ label: "KPSS'siz (Filtrede kapalı)", type: 'fail' });
    }
  } else if (listing.minKpssScore !== null) {
    if (profile.kpssScore >= listing.minKpssScore) {
      score += 18;
      reasons.push({
        label: `KPSS ${profile.kpssScore} ≥ ${listing.minKpssScore}`,
        type: 'ok',
      });
    } else {
      hardBlock = true;
      reasons.push({
        label: `En az ${listing.minKpssScore} KPSS ister (Siz: ${profile.kpssScore})`,
        type: 'fail',
      });
    }
  } else if (listing.category === 'isci') {
    score += 20;
    reasons.push({ label: 'İşçi alımı (Genelde KPSS’siz/Kura)', type: 'ok' });
  } else if (listing.category === 'merkezi_atama') {
    score += 20;
    reasons.push({ label: 'ÖSYM Merkezi Atama', type: 'ok' });
  }

  // 5. License / Certificate checks
  const hasCert = (code: string) =>
    profile.certificates.some((c) => c.toUpperCase() === code.toUpperCase());
  const hasLic = (lic: string) =>
    profile.licenses.some((l) => l.toUpperCase() === lic.toUpperCase());

  if (/\b(d|de|c|ce)\s*sınıfı\s*sürücü|d\s*ehliyet|c\s*ehliyet/.test(combined)) {
    const needsD = /\b(d|de)\s*sınıfı|\bd\s*ehliyet/.test(combined);
    const needsC = /\b(c|ce)\s*sınıfı|\bc\s*ehliyet/.test(combined);
    if ((needsD && !hasLic('D') && !hasLic('DE')) || (needsC && !hasLic('C') && !hasLic('CE'))) {
      hardBlock = true;
      reasons.push({ label: 'Üst sınıf ehliyet (C/D) gerekli', type: 'fail' });
    }
  } else if (/şoför|b\s*sınıfı\s*(?:sürücü|ehliyet)/.test(combined) && hasLic('B')) {
    score += 14;
    reasons.push({ label: 'B Ehliyetiniz uyumlu', type: 'ok' });
  }

  if (/özel\s*güvenlik|güvenlik\s*görevlisi|silahlı\s*güvenlik|silahsız\s*güvenlik/.test(combined) && !hasCert('6551')) {
    hardBlock = true;
    reasons.push({ label: 'Özel Güvenlik Kimlik Kartı (6551) ister', type: 'fail' });
  }

  if (/kalorifer|ateşçi/.test(combined) && !hasCert('6251')) {
    hardBlock = true;
    reasons.push({ label: 'Kalorifer Ateşçiliği Sertifikası ister', type: 'fail' });
  }

  if (/\başçı\b|aşçılık/.test(combined) && !hasCert('6205') && !mentionsLise) {
    hardBlock = true;
    reasons.push({ label: 'Aşçılık belgesi/alanı gerekebilir', type: 'fail' });
  }

  if (/bilgisayar\s*işletmen|6225/.test(combined) && !hasCert('6225')) {
    reasons.push({ label: 'PC Sertifikası (6225) sorulabilir', type: 'warn' });
    score -= 10;
  }

  // 6. City preference boost
  if (profile.preferredCities.length > 0 && listing.city) {
    const cityMatch = profile.preferredCities.some(
      (c) => normalizeTr(c) === normalizeTr(listing.city || '')
    );
    if (cityMatch) {
      score += 8;
      reasons.push({ label: `Şehir uyumu: ${listing.city}`, type: 'ok' });
    } else {
      score -= 8;
    }
  }

  // 7. Imam Hatip note
  if (/imam\s*hatip|2049/.test(combined) && !hardBlock) {
    score += 12;
    reasons.push({ label: 'İmam Hatip Lisesi (2049) avantajı', type: 'ok' });
  }

  const clampedScore = Math.max(5, Math.min(99, score));
  if (hardBlock) {
    return { status: 'uygun_degil', score: Math.min(35, clampedScore), reasons };
  }

  if (clampedScore >= 72) {
    if (reasons.length === 0) {
      reasons.push({ label: 'Genel şartlara uygun görünüyor', type: 'ok' });
    }
    return { status: 'uygun', score: clampedScore, reasons };
  }

  if (reasons.length === 0) {
    reasons.push({ label: 'Detay şartları Gemini AI ile kontrol edin', type: 'warn' });
  }
  return { status: 'incele', score: clampedScore, reasons };
}
