export type EducationLevel = 'ilkogretim' | 'ortaogretim' | 'onlisans' | 'lisans';

export type KpssType = 'P94' | 'P93' | 'P3';

export type ListingSource = 'kariyerkapisi' | 'sbb' | 'memurlar' | 'osym' | 'isinolsa';

export type ListingCategory =
  | 'memur'
  | 'sozlesmeli'
  | 'isci'
  | 'merkezi_atama'
  | 'akademik'
  | 'diger';

export type EducationTag =
  | 'ilkogretim'
  | 'ortaogretim'
  | 'onlisans'
  | 'lisans'
  | 'belirsiz';

export interface CandidateProfile {
  name: string;
  educationLevel: EducationLevel;
  highSchoolType: string;
  nitelikCodes: string[];
  kpssScore: number;
  kpssType: KpssType;
  licenses: string[];
  certificates: string[];
  excludedKeywords: string[];
  includeKpssFree: boolean;
  preferredCities: string[];
}

export interface AiAnalysisResult {
  verdict: 'UYGUN' | 'KISMEN_UYGUN' | 'UYGUN_DEGIL' | 'INCELEME_GEREKLI';
  matchScore: number;
  summary: string;
  kpssRequired: boolean | null;
  minKpssScore: number | null;
  educationRequired: string;
  eligiblePositions: string[];
  missingRequirements: string[];
  deadline: string | null;
  howToApply: string;
  analyzedAt: string;
}

export interface JobListing {
  id: string;
  source: ListingSource;
  sourceLabel: string;
  title: string;
  institution: string;
  category: ListingCategory;
  educationTags: EducationTag[];
  kpssRequired: 'yes' | 'no' | 'unknown';
  minKpssScore: number | null;
  quota: number | null;
  city: string | null;
  dateRangeText: string | null;
  publishedAt: string | null;
  deadlineAt: string | null;
  url: string;
  applyUrl: string;
  logoUrl: string | null;
  rawSummary: string;
  guid?: string;
  aiAnalysis?: AiAnalysisResult;
}

export interface MatchReason {
  label: string;
  type: 'ok' | 'warn' | 'fail';
}

export interface RuleMatchResult {
  status: 'uygun' | 'incele' | 'uygun_degil';
  score: number;
  reasons: MatchReason[];
}

export interface SourceStat {
  source: ListingSource;
  label: string;
  count: number;
  ok: boolean;
  error?: string;
}

export interface ScanPayload {
  listings: JobListing[];
  sourceStats: SourceStat[];
  scannedAt: string;
  fromCache?: boolean;
  envStatus?: {
    hasGeminiKey: boolean;
    hasKv: boolean;
    hasTelegram: boolean;
  };
}
