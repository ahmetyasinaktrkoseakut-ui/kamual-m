import { CandidateProfile } from './types';

export const DEFAULT_PROFILE: CandidateProfile = {
  name: 'Aday Profilim',
  educationLevel: 'ortaogretim',
  highSchoolType: 'İmam Hatip Lisesi',
  nitelikCodes: ['2001', '2049', '6506'],
  kpssScore: 68,
  kpssType: 'P94',
  licenses: ['B'],
  certificates: [],
  excludedKeywords: [
    'gassal',
    'gassallık',
    'engelli',
    'eski hükümlü',
    'terörle mücadele',
    'öğretim üyesi',
    'öğretim elemanı',
    'araştırma görevlisi',
    'doktor öğretim',
    'profesör',
    'doçent',
  ],
  includeKpssFree: true,
  preferredCities: [],
};

export const CERTIFICATE_OPTIONS = [
  { code: '6225', label: 'MEB Bilgisayar İşletmenliği (6225)' },
  { code: '6551', label: 'Özel Güvenlik Kimlik Kartı (6551)' },
  { code: '6251', label: 'Doğalgaz / Kalorifer Ateşçiliği (6251/6297)' },
  { code: '6205', label: 'MEB Aşçılık Sertifikası (6205)' },
  { code: 'SRC', label: 'SRC / Psikoteknik Belgesi' },
] as const;

export const LICENSE_OPTIONS = ['B', 'A2', 'C', 'D', 'CE', 'DE'] as const;
