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

  let city: string | null = null;
  for (const c of TURKISH_CITIES) {
    const cNorm = normalizeTr(c);
    const re = new RegExp(`(^|[\\s,/\\-(])${cNorm}(?:['’]?[a-zçğıöşü]*)?([\\s,/\\-.)]|$)`, 'i');
    if (re.test(norm)) {
      city = c;
      break;
    }
  }

  let quota: number | null = null;
  const qMatch =
    norm.match(/\b(\d{1,4})\s+(?:adet\s+)?(?:kişilik|kişi|personel|memur|işçi|sözleşmeli|kadro|pozisyon|uzman|mühendis|güvenlik|destek|hizmetli|şoför|bilişim|öğretim|asistan|hekim|zabıta|itfaiye)/i) ||
    norm.match(/(\d{1,4})\s*(?:adet|kişi)\b/i);
  if (qMatch) {
    const num = Number(qMatch[1]);
    if (num > 0 && num < 50000) quota = num;
  }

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

  const scoreMatches = [
    ...norm.matchAll(/(?:en\s*az\s*|taban\s*|asgari\s*)?(50|55|60|65|70|75|80|85|90)\s*(?:ve\s*üzeri\s*)?(?:puan|kpss)/g),
    ...norm.matchAll(/kpss\s*(?:\([a-z0-9]+\)\s*)?(?:en\s*az\s*)?(50|55|60|65|70|75|80|85|90)/g),
  ];
  let minKpssScore: number | null = null;
  if (scoreMatches.length > 0) {
    const nums = scoreMatches.map((m) => Number(m[1])).filter((n) => !Number.isNaN(n));
    if (nums.length > 0) {
      minKpssScore = Math.min(...nums);
    }
  }

  const tags = new Set<EducationTag>();
  if (/ilköğretim|ortaokul/.test(norm)) tags.add('ilkogretim');
  if (/ortaöğretim|lise\s*mezun|lise\s*ve\s*dengi|2001\b|p94\b/.test(norm)) tags.add('ortaogretim');
  if (/ön\s*lisans|önlisans|p93\b/.test(norm)) tags.add('onlisans');
  if (
    /lisans\s*mezun|fakülte|\blisans\b(?!\s*üstü)|p3\b|uzman\s*yardımcısı|müfettiş\s*yardımcısı|avukat|mühendis|kontrolör|bilişim\s*personeli|sözleşmeli\s*bilişim|\bpilot\b/.test(
      norm
    )
  ) {
    tags.add('lisans');
  }
  if (tags.size === 0) tags.add('belirsiz');

  let category: ListingCategory = 'diger';
  if (/merkezi\s*(?:atama|yerleştirme)|kpss-20\d{2}\/\d|tercih\s*kılavuzu|tablo-[123]/.test(norm)) {
    category = 'merkezi_atama';
  } else if (/öğretim\s*üyesi|öğretim\s*elemanı|araştırma\s*görevlisi|doktor\s*öğretim|profesör|doçent|akademik\s*personel/.test(norm)) {
    category = 'akademik';
  } else if (/işçi|daimi\s*işçi|geçici\s*işçi|işkur|temizlik\s*işçisi/.test(norm)) {
    category = 'isci';
  } else if (/4\/b|sözleşmeli/.test(norm)) {
    category = 'sozlesmeli';
  } else if (/memur|zabıt\s*katibi|zabıta|itfaiye|infaz\s*ve\s*koruma|uzman\s*yardımcısı|müfettiş|bekçi|polis|asker/.test(norm)) {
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

/**
 * STRICT %100 MATCHING ENGINE:
 * - 'uygun' (100%): ONLY when Gemini AI explicitly returned UYGUN, OR when
 *   full listing metadata explicitly confirms education + KPSS/KPSS-free + zero blockers.
 * - 'incele' (0%): Generic/ambiguous listings whose PDF/full text has NOT yet been
 *   verified by Gemini AI. NEVER shown as "%70 uygun"!
 * - 'uygun_degil' (0%): Any listing with a confirmed disqualifier (lisans/önlisans only,
 *   min KPSS > user score, excluded keywords like gassal/engelli/eski hükümlü, missing
 *   license/certificate, specialized higher-ed title).
 */
export function evaluateListing(
  listing: JobListing,
  profile: CandidateProfile
): RuleMatchResult {
  // 1. If Gemini AI already analyzed this listing, trust its strict verdict
  if (listing.aiAnalysis) {
    const ai = listing.aiAnalysis;
    if (ai.verdict === 'UYGUN') {
      return {
        status: 'uygun',
        score: 100,
        reasons: [
          { label: 'Gemini AI: %100 Şartlara Uygun', type: 'ok' },
          ...ai.eligiblePositions.slice(0, 2).map((p) => ({
            label: p,
            type: 'ok' as const,
          })),
        ],
      };
    }

    if (ai.verdict === 'INCELEME_GEREKLI') {
      return {
        status: 'incele',
        score: 0,
        reasons: [
          { label: 'AI: İlan metninde şartlar eksik/belirsiz', type: 'warn' },
        ],
      };
    }

    // UYGUN_DEGIL or KISMEN_UYGUN (user wants 100% strict match, no partial false positives!)
    return {
      status: 'uygun_degil',
      score: 0,
      reasons:
        ai.missingRequirements.length > 0
          ? ai.missingRequirements.slice(0, 3).map((m) => ({
              label: m,
              type: 'fail' as const,
            }))
          : [{ label: `AI: ${ai.educationRequired || 'Şartlar uymuyor'}`, type: 'fail' }],
    };
  }

  const combined = normalizeTr(
    `${listing.institution} ${listing.title} ${listing.rawSummary}`
  );
  const reasons: MatchReason[] = [];
  let hardBlock = false;

  // 2. Excluded keywords (gassal, engelli, eski hükümlü, öğretim üyesi, etc.)
  for (const kw of profile.excludedKeywords) {
    const k = normalizeTr(kw);
    if (k && combined.includes(k)) {
      hardBlock = true;
      reasons.push({ label: `Hariç tutulan: ${kw}`, type: 'fail' });
    }
  }

  // 3. Academic block for non-lisans
  if (listing.category === 'akademik' && profile.educationLevel !== 'lisans') {
    hardBlock = true;
    if (!reasons.some((r) => r.type === 'fail')) {
      reasons.push({ label: 'Akademik kadro (Lisans/Doktora)', type: 'fail' });
    }
  }

  // 4. Education check (STRICT)
  const explicitlyAcceptsLise =
    /ortaöğretim|lise\s*mezun|lise\s*ve\s*dengi|herhangi\s*bir\s*ortaöğretim|2001\b|p94\b/.test(
      combined
    ) ||
    listing.educationTags.includes('ortaogretim') ||
    listing.educationTags.includes('ilkogretim');

  const higherEdOrSpecializedRole =
    /uzman\s*yardımcısı|uzman\s*personel|müfettiş|bilişim\s*personeli|sözleşmeli\s*bilişim|siber\s*güvenlik|3\s*katına\s*kadar\s*ücret|\bpilot\b|\bavukat\b|\bmühendis\b|\bmimar\b|\btekniker\b|\btabip\b|\bhekim\b|\beczacı\b|diş\s*tabibi|veteriner|\bhemşire\b|\bebe\b|\bpsikolog\b|sosyal\s*çalışmacı|\bhakim\b|\bsavcı\b|kaymakam|kontrolör|denetçi|muhasebeci|ilahiyat|yeterlik\s*belgesi|hafızlık|önlisans\s*mezun|ön\s*lisans\s*mezun|lisans\s*mezun|yüksek\s*lisans|doktora|proje\s*bazlı\s*sözleşmeli|kültür\s*ve\s*turizm\s*uzman/.test(
      combined
    );

  const taggedHigherOnly =
    !listing.educationTags.includes('ortaogretim') &&
    !listing.educationTags.includes('ilkogretim') &&
    !listing.educationTags.includes('belirsiz') &&
    (listing.educationTags.includes('onlisans') || listing.educationTags.includes('lisans'));

  if (profile.educationLevel === 'ortaogretim') {
    if (taggedHigherOnly) {
      hardBlock = true;
      reasons.push({ label: 'Sadece Lisans / Ön Lisans mezunu', type: 'fail' });
    } else if (higherEdOrSpecializedRole && !explicitlyAcceptsLise) {
      hardBlock = true;
      reasons.push({ label: 'Lisans / Ön Lisans veya uzmanlık kadrosu', type: 'fail' });
    } else if (explicitlyAcceptsLise) {
      reasons.push({ label: 'Ortaöğretim / Lise geçiyor', type: 'ok' });
    }
  }

  // 5. KPSS threshold check (STRICT)
  let kpssConfirmedOk = false;
  if (listing.kpssRequired === 'no') {
    if (profile.includeKpssFree) {
      kpssConfirmedOk = true;
      reasons.push({ label: "KPSS'siz / KPSS Şartsız", type: 'ok' });
    } else {
      hardBlock = true;
      reasons.push({ label: "KPSS'siz (Filtrede kapalı)", type: 'fail' });
    }
  } else if (listing.minKpssScore !== null) {
    if (profile.kpssScore >= listing.minKpssScore) {
      kpssConfirmedOk = true;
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
  } else if (listing.category === 'merkezi_atama' && explicitlyAcceptsLise) {
    kpssConfirmedOk = true;
    reasons.push({ label: 'ÖSYM Merkezi Atama (Ortaöğretim)', type: 'ok' });
  }

  // 6. License & Certificate blockers (STRICT)
  const hasCert = (code: string) =>
    profile.certificates.some((c) => c.toUpperCase() === code.toUpperCase());
  const hasLic = (lic: string) =>
    profile.licenses.some((l) => l.toUpperCase() === lic.toUpperCase());

  if (/\b(d|de|c|ce)\s*sınıfı\s*sürücü|\bd\s*ehliyet|\bc\s*ehliyet/.test(combined)) {
    const needsD = /\b(d|de)\s*sınıfı|\bd\s*ehliyet/.test(combined);
    const needsC = /\b(c|ce)\s*sınıfı|\bc\s*ehliyet/.test(combined);
    if ((needsD && !hasLic('D') && !hasLic('DE')) || (needsC && !hasLic('C') && !hasLic('CE'))) {
      hardBlock = true;
      reasons.push({ label: 'C / D sınıfı ehliyet gerekli', type: 'fail' });
    }
  } else if (/şoför|b\s*sınıfı\s*(?:sürücü|ehliyet)/.test(combined) && hasLic('B')) {
    reasons.push({ label: 'B Ehliyet uyumlu', type: 'ok' });
  }

  if (
    /özel\s*güvenlik|güvenlik\s*görevlisi|silahlı\s*güvenlik|silahsız\s*güvenlik|6551/.test(
      combined
    ) &&
    !hasCert('6551')
  ) {
    hardBlock = true;
    reasons.push({ label: 'Özel Güvenlik Kimlik Kartı (6551) ister', type: 'fail' });
  }

  if (/kalorifer|ateşçi|6251|6297/.test(combined) && !hasCert('6251')) {
    hardBlock = true;
    reasons.push({ label: 'Kalorifer Ateşçiliği Sertifikası ister', type: 'fail' });
  }

  if (/\başçı\b|aşçılık|6205/.test(combined) && !hasCert('6205') && !explicitlyAcceptsLise) {
    hardBlock = true;
    reasons.push({ label: 'Aşçılık sertifikası/alanı gerekir', type: 'fail' });
  }

  if (/bilgisayar\s*işletmenliği\s*sertifikası|6225/.test(combined) && !hasCert('6225')) {
    hardBlock = true;
    reasons.push({ label: 'PC Sertifikası (6225) ister', type: 'fail' });
  }

  // City preference check (strict if user selected a specific city)
  if (profile.preferredCities.length > 0 && listing.city) {
    const cityMatch = profile.preferredCities.some(
      (c) => normalizeTr(c) === normalizeTr(listing.city || '')
    );
    if (!cityMatch && listing.city !== 'Tüm Türkiye') {
      hardBlock = true;
      reasons.push({ label: `Şehir farklı (${listing.city})`, type: 'fail' });
    }
  }

  if (hardBlock) {
    return { status: 'uygun_degil', score: 0, reasons };
  }

  // ONLY mark 'uygun' (100%) if BOTH education AND KPSS/KPSS-free are explicitly confirmed!
  // Never guess "%70" on generic titles like "X Bakanlığı 40 Sözleşmeli Personel"!
  const isConfirmedLiseAndKpss =
    explicitlyAcceptsLise &&
    kpssConfirmedOk &&
    !higherEdOrSpecializedRole;

  if (isConfirmedLiseAndKpss) {
    return {
      status: 'uygun',
      score: 100,
      reasons:
        reasons.length > 0
          ? reasons
          : [{ label: 'Ortaöğretim & KPSS şartı doğrulandı', type: 'ok' }],
    };
  }

  // Otherwise: needs Gemini AI verification of full text / PDF!
  return {
    status: 'incele',
    score: 0,
    reasons: [
      { label: 'Tam metin / PDF doğrulanmadı — AI ile kontrol et', type: 'warn' },
      ...reasons.filter((r) => r.type === 'ok').slice(0, 2),
    ],
  };
}
