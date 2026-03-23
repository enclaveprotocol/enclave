import { getArtifact, type ApiArtifact } from "@/lib/api";

const artifactCache = new Map<string, ApiArtifact>();

export async function getArtifactById(id: string): Promise<ApiArtifact | null> {
  if (!id) return null;
  const cached = artifactCache.get(id);
  if (cached) return cached;
  try {
    const res = await getArtifact(id);
    artifactCache.set(id, res.data);
    return res.data;
  } catch {
    return null;
  }
}

export async function getArtifactsByIds(ids: string[]): Promise<ApiArtifact[]> {
  const unique = Array.from(new Set(ids)).filter(Boolean);
  const results = await Promise.all(unique.map(id => getArtifactById(id)));
  return results.filter((item): item is ApiArtifact => Boolean(item));
}
