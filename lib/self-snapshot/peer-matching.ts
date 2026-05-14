import { watchlistStorage } from "@/lib/storage/watchlist";
import { getCompanyTags } from "@/lib/storage/tags";
import type { ValueChain } from "@/types/classification";

export interface PeerMatch {
  companyId: string; // 워치리스트 형식 (예: "KR-036460")
  companyName: string;
  matchedVC: ValueChain[]; // 어떤 V/C로 매칭되었는지
}

export interface PeerMatchResult {
  selfCompanyId: string;
  selfVC: ValueChain[]; // 자사의 V/C 태그
  peers: PeerMatch[];
  unmatchedReason:
    | null // 정상 매칭
    | "no-self-vc" // 자사 V/C 태그 없음
    | "no-watchlist" // 워치리스트 비어있음
    | "no-matching-peer"; // V/C 태그는 있는데 매칭되는 회사 없음
}

/**
 * 자사의 V/C 태그 기반으로 워치리스트에서 peer 자동 매칭.
 * - OR 매칭: selfVC와 peerVC의 교집합이 1개 이상이면 매칭
 * - 자사 자신 제외
 * - V/C 태그 없는 회사 제외
 *
 * 클라이언트 사이드에서만 호출 (localStorage 접근).
 */
export function matchPeersByVC(selfCompanyId: string): PeerMatchResult {
  const selfTags = getCompanyTags(selfCompanyId);
  const selfVC = selfTags?.valueChain ?? [];

  if (selfVC.length === 0) {
    return {
      selfCompanyId,
      selfVC: [],
      peers: [],
      unmatchedReason: "no-self-vc",
    };
  }

  const watchlist = watchlistStorage.getAll();
  if (watchlist.length === 0) {
    return {
      selfCompanyId,
      selfVC,
      peers: [],
      unmatchedReason: "no-watchlist",
    };
  }

  const peers: PeerMatch[] = [];
  for (const item of watchlist) {
    if (item.companyId === selfCompanyId) continue;

    const tags = getCompanyTags(item.companyId);
    const peerVC = tags?.valueChain ?? [];
    if (peerVC.length === 0) continue;

    const matched = selfVC.filter((vc) => peerVC.includes(vc));
    if (matched.length > 0) {
      peers.push({
        companyId: item.companyId,
        companyName: item.companyName,
        matchedVC: matched,
      });
    }
  }

  return {
    selfCompanyId,
    selfVC,
    peers,
    unmatchedReason: peers.length === 0 ? "no-matching-peer" : null,
  };
}
