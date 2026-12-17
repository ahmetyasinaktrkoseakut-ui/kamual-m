'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Bookmark,
  CheckCircle2,
  Filter,
  Flame,
  Loader2,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  StopCircle,
} from 'lucide-react';
import { DEFAULT_PROFILE } from '@/lib/defaultProfile';
import { evaluateListing, normalizeTr } from '@/lib/matcher';
import {
  AiAnalysisResult,
  CandidateProfile,
  JobListing,
  ListingCategory,
  ListingSource,
  ScanPayload,
} from '@/lib/types';
import AnalysisDrawer from './AnalysisDrawer';
import ListingCard from './ListingCard';
import ProfileModal from './ProfileModal';

type ViewTab =
  | 'exact'
  | 'pending_ai'
  | 'all'
  | 'kpss_free'
  | 'saved'
  | 'applied';

type SortMode = 'score' | 'deadline' | 'newest';

const STORAGE_PROFILE = 'kamuradar_profile_v2';
const STORAGE_SAVED = 'kamuradar_saved_v1';
const STORAGE_APPLIED = 'kamuradar_applied_v1';
const STORAGE_APIKEY = 'kamuradar_gemini_key_v1';
const STORAGE_AI_MAP = 'kamuradar_ai_cache_v2';

export default function Dashboard() {
  const [payload, setPayload] = useState<ScanPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [profile, setProfile] = useState<CandidateProfile>(DEFAULT_PROFILE);
  const [customApiKey, setCustomApiKey] = useState('');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [aiMap, setAiMap] = useState<Record<string, AiAnalysisResult>>({});

  // Filters
  const [activeTab, setActiveTab] = useState<ViewTab>('exact');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<ListingSource | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ListingCategory | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('score');
  const [hideAcademic, setHideAcademic] = useState(true);
  const [urgentOnly, setUrgentOnly] = useState(false);

  // Modals / Drawers / Batch AI
  const [profileOpen, setProfileOpen] = useState(false);
  const [selectedListing, setSelectedListing] = useState<JobListing | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; matched: number }>({
    done: 0,
    total: 0,
    matched: 0,
  });
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchAbortRef = useRef(false);

  // Hydrate client preferences
  useEffect(() => {
    try {
      const p = localStorage.getItem(STORAGE_PROFILE);
      if (p) setProfile(JSON.parse(p));
      const s = localStorage.getItem(STORAGE_SAVED);
      if (s) setSavedIds(JSON.parse(s));
      const a = localStorage.getItem(STORAGE_APPLIED);
      if (a) setAppliedIds(JSON.parse(a));
      const k = localStorage.getItem(STORAGE_APIKEY);
      if (k) setCustomApiKey(k);
      const ai = localStorage.getItem(STORAGE_AI_MAP);
      if (ai) setAiMap(JSON.parse(ai));
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadListings = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError(null);

    try {
      const res = await fetch(`/api/listings${forceRefresh ? '?refresh=1' : ''}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`Sunucu yanıtı: ${res.status}`);
      const data = (await res.json()) as ScanPayload;
      setPayload(data);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : 'İlanlar çekilirken hata oluştu.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadListings(false);
  }, [loadListings]);

  const handleSaveProfile = (next: CandidateProfile, nextKey: string) => {
    setProfile(next);
    setCustomApiKey(nextKey);
    try {
      localStorage.setItem(STORAGE_PROFILE, JSON.stringify(next));
      localStorage.setItem(STORAGE_APIKEY, nextKey);
    } catch {}
  };

  const toggleSaved = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(STORAGE_SAVED, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const toggleApplied = (id: string) => {
    setAppliedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(STORAGE_APPLIED, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const enrichedListings = useMemo(() => {
    if (!payload?.listings) return [];
    return payload.listings.map((item) => {
      const mergedAi = aiMap[item.id] || item.aiAnalysis;
      const listing = mergedAi ? { ...item, aiAnalysis: mergedAi } : item;
      const match = evaluateListing(listing, profile);
      return { listing, match };
    });
  }, [payload, aiMap, profile]);

  const stats = useMemo(() => {
    let total = 0;
    let exact = 0;
    let pendingAi = 0;
    let kpssFree = 0;
    let urgent = 0;
    const now = Date.now();

    for (const { listing, match } of enrichedListings) {
      if (hideAcademic && listing.category === 'akademik') continue;
      total++;
      if (match.status === 'uygun') exact++;
      if (match.status === 'incele') pendingAi++;
      if (
        (listing.kpssRequired === 'no' || listing.category === 'isci') &&
        match.status !== 'uygun_degil'
      ) {
        kpssFree++;
      }
      if (listing.deadlineAt && match.status !== 'uygun_degil') {
        const days = Math.ceil(
          (new Date(listing.deadlineAt).getTime() - now) / (1000 * 60 * 60 * 24)
        );
        if (days >= 0 && days <= 7) urgent++;
      }
    }
    return { total, exact, pendingAi, kpssFree, urgent };
  }, [enrichedListings, hideAcademic]);

  const pendingItems = useMemo(
    () =>
      enrichedListings
        .filter(
          ({ listing, match }) =>
            match.status === 'incele' && !listing.aiAnalysis && listing.category !== 'akademik'
        )
        .map((x) => x.listing),
    [enrichedListings]
  );

  const filteredListings = useMemo(() => {
    const q = normalizeTr(searchQuery);
    const now = Date.now();

    const list = enrichedListings.filter(({ listing, match }) => {
      if (
        hideAcademic &&
        listing.category === 'akademik' &&
        activeTab !== 'saved' &&
        activeTab !== 'applied'
      ) {
        return false;
      }

      if (activeTab === 'exact' && match.status !== 'uygun') return false;
      if (activeTab === 'pending_ai' && match.status !== 'incele') return false;
      if (
        activeTab === 'kpss_free' &&
        ((listing.kpssRequired !== 'no' && listing.category !== 'isci') ||
          match.status === 'uygun_degil')
      ) {
        return false;
      }
      if (activeTab === 'saved' && !savedIds.includes(listing.id)) return false;
      if (activeTab === 'applied' && !appliedIds.includes(listing.id)) return false;

      if (sourceFilter !== 'all' && listing.source !== sourceFilter) return false;
      if (categoryFilter !== 'all' && listing.category !== categoryFilter) return false;

      if (urgentOnly) {
        if (!listing.deadlineAt || match.status === 'uygun_degil') return false;
        const days = Math.ceil(
          (new Date(listing.deadlineAt).getTime() - now) / (1000 * 60 * 60 * 24)
        );
        if (days < 0 || days > 7) return false;
      }

      if (q) {
        const hay = normalizeTr(
          `${listing.institution} ${listing.title} ${listing.city || ''} ${listing.rawSummary}`
        );
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      if (sortMode === 'score') {
        const rank = (s: string) => (s === 'uygun' ? 3 : s === 'incele' ? 2 : 1);
        const diff = rank(b.match.status) - rank(a.match.status);
        if (diff !== 0) return diff;
        return (b.listing.quota || 0) - (a.listing.quota || 0);
      }
      if (sortMode === 'deadline') {
        const da = a.listing.deadlineAt
          ? new Date(a.listing.deadlineAt).getTime()
          : Number.MAX_SAFE_INTEGER;
        const db = b.listing.deadlineAt
          ? new Date(b.listing.deadlineAt).getTime()
          : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      const pa = a.listing.publishedAt ? new Date(a.listing.publishedAt).getTime() : 0;
      const pb = b.listing.publishedAt ? new Date(b.listing.publishedAt).getTime() : 0;
      return pb - pa;
    });
  }, [
    enrichedListings,
    hideAcademic,
    activeTab,
    savedIds,
    appliedIds,
    sourceFilter,
    categoryFilter,
    urgentOnly,
    searchQuery,
    sortMode,
  ]);

  const callAnalyzeApi = async (
    listing: JobListing,
    force = false
  ): Promise<{
    analysis: AiAnalysisResult;
    enrichedApplyUrl?: string | null;
    enrichedDeadline?: string | null;
  }> => {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        listing,
        profile,
        customApiKey: customApiKey || undefined,
        force,
      }),
    });

    const data = (await res.json()) as {
      analysis?: AiAnalysisResult;
      enrichedApplyUrl?: string | null;
      enrichedDeadline?: string | null;
      error?: string;
    };

    if (!res.ok || !data.analysis) {
      throw new Error(data.error || 'Gemini AI analizi başarısız oldu.');
    }

    return {
      analysis: data.analysis,
      enrichedApplyUrl: data.enrichedApplyUrl,
      enrichedDeadline: data.enrichedDeadline,
    };
  };

  const handleAnalyze = async (listing: JobListing, force = false) => {
    setSelectedListing(listing);
    setAnalyzeError(null);

    if (listing.aiAnalysis && !force) {
      return;
    }

    setAnalyzingId(listing.id);
    try {
      const { analysis, enrichedApplyUrl, enrichedDeadline } = await callAnalyzeApi(
        listing,
        force
      );

      const updatedListing: JobListing = {
        ...listing,
        aiAnalysis: analysis,
        applyUrl: enrichedApplyUrl || listing.applyUrl,
        deadlineAt: enrichedDeadline || listing.deadlineAt,
      };

      setAiMap((prev) => {
        const next = { ...prev, [listing.id]: analysis };
        try {
          localStorage.setItem(STORAGE_AI_MAP, JSON.stringify(next));
        } catch {}
        return next;
      });
      setSelectedListing(updatedListing);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Analiz hatası.');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleBatchVerify = async () => {
    if (batchRunning || pendingItems.length === 0) return;
    batchAbortRef.current = false;
    setBatchRunning(true);
    setBatchError(null);

    const queue = pendingItems.slice(0, 15);
    setBatchProgress({ done: 0, total: queue.length, matched: 0 });
    let doneCount = 0;
    let matchedCount = 0;

    for (let i = 0; i < queue.length; i += 2) {
      if (batchAbortRef.current) break;
      const chunk = queue.slice(i, i + 2);
      const results = await Promise.allSettled(
        chunk.map((item) => callAnalyzeApi(item, false).then((r) => ({ item, r })))
      );

      for (const res of results) {
        doneCount++;
        if (res.status === 'fulfilled') {
          const { item, r } = res.value;
          if (r.analysis.verdict === 'UYGUN') matchedCount++;
          setAiMap((prev) => {
            const next = { ...prev, [item.id]: r.analysis };
            try {
              localStorage.setItem(STORAGE_AI_MAP, JSON.stringify(next));
            } catch {}
            return next;
          });
        } else {
          const msg =
            res.reason instanceof Error ? res.reason.message : 'API hatası';
          if (msg.includes('GEMINI_API_KEY')) {
            setBatchError(msg);
            batchAbortRef.current = true;
          }
        }
      }

      setBatchProgress({ done: doneCount, total: queue.length, matched: matchedCount });
    }

    setBatchRunning(false);
  };

  const selectedMatch = selectedListing
    ? evaluateListing(
        aiMap[selectedListing.id]
          ? { ...selectedListing, aiAnalysis: aiMap[selectedListing.id] }
          : selectedListing,
        profile
      )
    : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  KamuRadar
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  %100 Sıkı Filtre
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                Kariyer Kapısı • SBB Kamu İlan • Memurlar.net • ÖSYM
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <Settings2 className="h-4 w-4 text-blue-600" />
              <span className="hidden md:inline">
                {profile.highSchoolType} • KPSS {profile.kpssScore} •{' '}
                {profile.licenses.join(', ') || 'Ehliyetsiz'}
              </span>
              <span className="md:hidden">Profil & Ayar</span>
            </button>

            <button
              type="button"
              onClick={() => loadListings(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Taranıyor...' : 'Şimdi Tara'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-5">
        {/* Source health + Last Scan strip */}
        {payload && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">Kaynaklar:</span>
              {payload.sourceStats.map((st) => (
                <span
                  key={st.source}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    st.ok
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {st.ok ? '●' : '✕'} {st.label} ({st.count})
                </span>
              ))}
            </div>
            <div className="text-[11px] text-slate-500">
              Son Tarama:{' '}
              <strong className="text-slate-700">
                {new Date(payload.scannedAt).toLocaleString('tr-TR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </strong>
            </div>
          </div>
        )}

        {/* Batch AI Verification Banner when pending items exist */}
        {!loading && (pendingItems.length > 0 || batchRunning) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
                <p className="text-xs sm:text-sm font-bold text-slate-900">
                  {batchRunning
                    ? `Gemini AI tam metin/PDF tarıyor: ${batchProgress.done} / ${batchProgress.total} (Kesin uygun bulunan: ${batchProgress.matched})`
                    : `${pendingItems.length} ilanın başlığı genel (içinde lise kadrosu olabilir)`}
                </p>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Yanlış eşleşme olmaması için belirsiz ilanlar <strong>Kesin Uygun (%100)</strong>{' '}
                sekmesine alınmaz. Butona basarak Gemini AI ile tek seferde PDF ve tam metinlerini
                taratıp sadece %100 uyanları ayıklayabilirsiniz.
              </p>
              {batchError && (
                <p className="mt-1.5 text-xs font-semibold text-rose-600">{batchError}</p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {batchRunning ? (
                <button
                  type="button"
                  onClick={() => {
                    batchAbortRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <StopCircle className="h-4 w-4" />
                  Durdur
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBatchVerify}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Gemini AI ile Doğrula ({Math.min(15, pendingItems.length)} ilan)
                </button>
              )}
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('exact');
              setUrgentOnly(false);
            }}
            className="text-left rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs hover:border-emerald-400 transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-emerald-800">
                Kesin Uygun (%100)
              </p>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-emerald-700">
              {loading ? '—' : stats.exact}
            </p>
            <p className="mt-1 text-[11px] text-emerald-700/80">
              Lise • {profile.kpssScore} KPSS • {profile.licenses.join(', ')}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('pending_ai');
              setUrgentOnly(false);
            }}
            className="text-left rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-xs hover:border-amber-400 transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-amber-800">
                AI Doğrulama Bekleyen
              </p>
              <Sparkles className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-amber-700">
              {loading ? '—' : stats.pendingAi}
            </p>
            <p className="mt-1 text-[11px] text-amber-700/80">
              PDF / tam metin incelenmeli
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('kpss_free');
              setUrgentOnly(false);
            }}
            className="text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-teal-300 transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">KPSS’siz / İşçi</p>
              <BellRing className="h-4 w-4 text-teal-600" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-teal-700">
              {loading ? '—' : stats.kpssFree}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Engelli/eski hükümlü hariç</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('all');
              setUrgentOnly((v) => !v);
            }}
            className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
              urgentOnly
                ? 'border-rose-400 bg-rose-50'
                : 'border-slate-200 bg-white hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">Son 7 Gün (Acil)</p>
              <Flame className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-rose-600">
              {loading ? '—' : stats.urgent}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {urgentOnly ? 'Acil filtresi açık' : `Toplam ${stats.total} aktif ilan`}
            </p>
          </button>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: 'exact', label: 'Kesin Uygun (%100)', count: stats.exact, icon: ShieldCheck },
              { id: 'pending_ai', label: 'AI Doğrulama Bekleyen', count: stats.pendingAi, icon: Sparkles },
              { id: 'all', label: 'Tüm İlanlar', count: stats.total },
              { id: 'kpss_free', label: 'KPSS’siz / İşçi', count: stats.kpssFree },
              { id: 'saved', label: 'Kaydettiklerim', count: savedIds.length, icon: Bookmark },
              { id: 'applied', label: 'Başvurduklarım', count: appliedIds.length, icon: CheckCircle2 },
            ] as Array<{
              id: ViewTab;
              label: string;
              count?: number;
              icon?: React.ComponentType<{ className?: string }>;
            }>
          ).map((t) => {
            const active = activeTab === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                {t.label}
                {typeof t.count === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <section className="flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Kurum, kadro, şehir veya kelime ara (örn: şoför, destek, belediye, ankara)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Filter className="h-3.5 w-3.5" />
            </div>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as ListingSource | 'all')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="all">Tüm Kaynaklar</option>
              <option value="kariyerkapisi">Kariyer Kapısı</option>
              <option value="sbb">SBB Kamu İlan</option>
              <option value="memurlar">Memurlar.net</option>
              <option value="osym">ÖSYM Resmî</option>
              <option value="isinolsa">İşin Olsa</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ListingCategory | 'all')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="all">Tüm Kadro Türleri</option>
              <option value="merkezi_atama">Merkezi Atama</option>
              <option value="memur">Memur</option>
              <option value="sozlesmeli">4/B Sözleşmeli</option>
              <option value="isci">İşçi / İŞKUR</option>
              <option value="akademik">Akademik</option>
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="score">Sırala: Kesin Uygun Önce</option>
              <option value="deadline">Sırala: Son Başvuru</option>
              <option value="newest">Sırala: En Yeni</option>
            </select>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hideAcademic}
                onChange={(e) => setHideAcademic(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-blue-600"
              />
              Akademik Gizle
            </label>
          </div>
        </section>

        {/* Error banner */}
        {fetchError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            İlanlar alınırken sorun oluştu: {fetchError}.{' '}
            <button
              type="button"
              onClick={() => loadListings(true)}
              className="font-bold underline cursor-pointer"
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {/* Listings Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="mt-4 h-5 w-3/4 rounded bg-slate-200" />
                <div className="mt-2 h-4 w-1/2 rounded bg-slate-100" />
                <div className="mt-8 h-8 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-14 px-6 text-center">
            <p className="text-base font-bold text-slate-800">
              {activeTab === 'exact'
                ? 'Şu an %100 kesinleşmiş eşleşme bu listede yok'
                : 'Bu filtreyle eşleşen ilan bulunamadı'}
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              {activeTab === 'exact' && pendingItems.length > 0
                ? `${pendingItems.length} adet genel başlıklı ilan (Üniversite/Bakanlık sözleşmeli alımları) henüz Gemini AI ile taranmadı. Aşağıdaki butonla PDF ve tam metinlerini taratıp lise + 68 KPSS'ye %100 uyanları çıkarabilirsiniz.`
                : '“Tüm İlanlar” sekmesine geçebilir veya arama kelimenizi temizleyebilirsiniz.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {activeTab === 'exact' && pendingItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleBatchVerify}
                  disabled={batchRunning}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  {batchRunning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  )}
                  Belirsiz İlanları Gemini AI ile Tara
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setSearchQuery('');
                  setSourceFilter('all');
                  setCategoryFilter('all');
                  setUrgentOnly(false);
                }}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Tüm İlanları Gör
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredListings.map(({ listing, match }) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                match={match}
                isSaved={savedIds.includes(listing.id)}
                isApplied={appliedIds.includes(listing.id)}
                isAnalyzing={analyzingId === listing.id}
                onToggleSave={toggleSaved}
                onToggleApplied={toggleApplied}
                onAnalyze={(item) => handleAnalyze(item, false)}
                onOpenDetail={(item) => {
                  setSelectedListing(item);
                  setAnalyzeError(null);
                }}
              />
            ))}
          </div>
        )}
      </main>

      {/* Detail & Gemini AI Drawer */}
      <AnalysisDrawer
        listing={selectedListing}
        match={selectedMatch}
        profile={profile}
        isAnalyzing={Boolean(selectedListing && analyzingId === selectedListing.id)}
        errorMsg={analyzeError}
        onClose={() => setSelectedListing(null)}
        onRunAnalysis={(item, force) => handleAnalyze(item, force)}
      />

      {/* Profile & Automation Modal */}
      <ProfileModal
        open={profileOpen}
        profile={profile}
        customApiKey={customApiKey}
        envStatus={payload?.envStatus}
        onClose={() => setProfileOpen(false)}
        onSaveProfile={handleSaveProfile}
      />
    </div>
  );
}
