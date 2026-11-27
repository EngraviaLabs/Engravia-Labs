const rawApiBase = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:5000/api';
// In Node.js SSR on Windows/Linux, localhost may resolve to ::1 while Express binds 0.0.0.0 (IPv4)
const API_BASE = rawApiBase.replace('://localhost:', '://127.0.0.1:');

export async function fetchServerApi<T = any>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
