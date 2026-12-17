import { promises as fs } from 'fs';
import path from 'path';
import { AiAnalysisResult, CandidateProfile, ScanPayload } from './types';

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const SCAN_KEY = 'kamuradar:latest_scan:v1';

interface CacheStore {
  scan: ScanPayload | null;
  analyses: Record<string, AiAnalysisResult>;
}

const memStore: CacheStore = {
  scan: null,
  analyses: {},
};

function getKvConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (url && token) return { url: url.replace(/\/$/, ''), token };
  return null;
}

export function hasKvConfigured(): boolean {
  return getKvConfig() !== null;
}

async function kvGet<T>(key: string): Promise<T | null> {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    return JSON.parse(data.result) as T;
  } catch {
    return null;
  }
}

async function kvSet(key: string, value: unknown, exSeconds = 86400): Promise<void> {
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(`${kv.url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([JSON.stringify(value), 'EX', exSeconds]),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // non-fatal
  }
}

function getLocalFilePath(): string {
  return path.join(process.cwd(), '.data', 'kamuradar-cache.json');
}

async function readLocalStore(): Promise<CacheStore | null> {
  if (process.env.VERCEL) return null;
  try {
    const raw = await fs.readFile(getLocalFilePath(), 'utf-8');
    return JSON.parse(raw) as CacheStore;
  } catch {
    return null;
  }
}

async function writeLocalStore(store: CacheStore): Promise<void> {
  if (process.env.VERCEL) return;
  try {
    const filePath = getLocalFilePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(store), 'utf-8');
  } catch {
    // non-fatal
  }
}

export function isScanFresh(scan: ScanPayload | null): boolean {
  if (!scan || !scan.scannedAt) return false;
  const age = Date.now() - new Date(scan.scannedAt).getTime();
  return age >= 0 && age < CACHE_TTL_MS;
}

export async function getCachedScan(): Promise<ScanPayload | null> {
  if (isScanFresh(memStore.scan)) {
    return memStore.scan;
  }

  const kvScan = await kvGet<ScanPayload>(SCAN_KEY);
  if (isScanFresh(kvScan)) {
    memStore.scan = kvScan;
    return kvScan;
  }

  const local = await readLocalStore();
  if (local && isScanFresh(local.scan)) {
    memStore.scan = local.scan;
    memStore.analyses = { ...local.analyses, ...memStore.analyses };
    return local.scan;
  }

  return memStore.scan || kvScan || local?.scan || null;
}

export async function saveScanResult(scan: ScanPayload): Promise<void> {
  memStore.scan = scan;
  await kvSet(SCAN_KEY, scan, 86400);
  await writeLocalStore(memStore);
}

export function makeAnalysisKey(listingId: string, profile: CandidateProfile): string {
  const sig = `${profile.educationLevel}|${profile.kpssScore}|${profile.licenses.join(',')}|${profile.certificates.join(',')}|${profile.excludedKeywords.join(',')}`;
  return `kamuradar:ai:${listingId}:${Buffer.from(sig).toString('base64url').slice(0, 16)}`;
}

export async function getCachedAnalysis(
  key: string
): Promise<AiAnalysisResult | null> {
  if (memStore.analyses[key]) return memStore.analyses[key];
  const kvVal = await kvGet<AiAnalysisResult>(key);
  if (kvVal) {
    memStore.analyses[key] = kvVal;
    return kvVal;
  }
  const local = await readLocalStore();
  if (local?.analyses?.[key]) {
    memStore.analyses[key] = local.analyses[key];
    return local.analyses[key];
  }
  return null;
}

export async function saveCachedAnalysis(
  key: string,
  result: AiAnalysisResult
): Promise<void> {
  memStore.analyses[key] = result;
  await kvSet(key, result, 604800);
  await writeLocalStore(memStore);
}
