import type { PeerGroup, PeerGroupMap } from "@/types/peer-group";

export const PEER_GROUPS_KEY = "peer-groups";

function readAll(): PeerGroupMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PEER_GROUPS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as PeerGroupMap;
    }
    return {};
  } catch {
    return {};
  }
}

function writeAll(map: PeerGroupMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PEER_GROUPS_KEY, JSON.stringify(map));
  } catch {
    // 쿼터 초과 — 조용히 무시
  }
}

function generateId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `pg_${crypto.randomUUID()}`;
  }
  return `pg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getAllGroups(): PeerGroupMap {
  return readAll();
}

export function getGroup(id: string): PeerGroup | null {
  return readAll()[id] ?? null;
}

// updatedAt 내림차순 (최근 수정 먼저)
export function listGroupsSorted(): PeerGroup[] {
  return Object.values(readAll()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function createGroup(name: string, companyIds: string[]): PeerGroup {
  if (typeof window === "undefined") {
    throw new Error("createGroup must run on client");
  }
  const now = new Date().toISOString();
  const group: PeerGroup = {
    id: generateId(),
    name: name.trim(),
    companyIds,
    createdAt: now,
    updatedAt: now,
  };
  const all = readAll();
  all[group.id] = group;
  writeAll(all);
  return group;
}

export function updateGroup(
  id: string,
  patch: { name?: string; companyIds?: string[] },
): PeerGroup | null {
  if (typeof window === "undefined") return null;
  const all = readAll();
  const existing = all[id];
  if (!existing) return null;
  const updated: PeerGroup = {
    ...existing,
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.companyIds !== undefined
      ? { companyIds: patch.companyIds }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  all[id] = updated;
  writeAll(all);
  return updated;
}

export function deleteGroup(id: string): void {
  if (typeof window === "undefined") return;
  const all = readAll();
  delete all[id];
  writeAll(all);
}

// 이름 중복 검사 (대소문자/공백 정규화 후 비교, excludeId는 자기 자신 갱신 시 제외)
export function isNameDuplicate(name: string, excludeId?: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  return Object.values(readAll()).some(
    (g) => g.name === trimmed && g.id !== excludeId,
  );
}
