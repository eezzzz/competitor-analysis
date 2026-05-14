import { NextResponse, type NextRequest } from "next/server";
import { buildValuationPayload } from "@/lib/valuation/build-payload";
import {
  calculateRelativeValuation,
  type AggregateMethod,
} from "@/lib/valuation/relative-valuation";
import { RequestQueue } from "@/lib/utils/request-queue";

export const dynamic = "force-dynamic";

// 서버측 큐 — DART/네이버 호출 폭주 방지
const queue = new RequestQueue({ concurrency: 2, intervalMs: 300 });

interface PostBody {
  targetCompanyId?: string;
  peerCompanyIds?: string[];
  aggregateMethod?: AggregateMethod;
}

function isValidMethod(v: unknown): v is AggregateMethod {
  return v === "median" || v === "mean" || v === "trimmed_mean";
}

export async function POST(request: NextRequest) {
  let body: PostBody;
  try {
    body = (await request.json()) as PostBody;
  } catch {
    return NextResponse.json(
      { error: "유효하지 않은 JSON 본문" },
      { status: 400 },
    );
  }

  const target = body.targetCompanyId?.trim();
  const peers = body.peerCompanyIds ?? [];
  const method = body.aggregateMethod ?? "median";

  if (!target) {
    return NextResponse.json(
      { error: "targetCompanyId 누락" },
      { status: 400 },
    );
  }
  if (!isValidMethod(method)) {
    return NextResponse.json(
      { error: `유효하지 않은 aggregateMethod: ${method}` },
      { status: 400 },
    );
  }
  // 자기 자신은 peer에서 제외
  const peerIds = peers.filter((id) => id && id !== target);
  if (peerIds.length < 1) {
    return NextResponse.json(
      { error: "최소 1개 peer 필요" },
      { status: 400 },
    );
  }

  const globalWarnings: string[] = [];

  // 모든 회사 valuation 병렬(큐) 호출
  const allIds = [target, ...peerIds];
  const fetched = await Promise.all(
    allIds.map((id) =>
      queue.enqueue(() => buildValuationPayload(id)).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        return { ok: false as const, status: 500, error: msg } as const;
      }),
    ),
  );

  const targetResult = fetched[0];
  if (!targetResult.ok) {
    return NextResponse.json(
      {
        error: `대상 회사 데이터 로드 실패: ${targetResult.error}`,
      },
      { status: targetResult.status },
    );
  }

  // peer 결과 — 실패한 회사는 globalWarnings에 기록하고 제외
  const peerPayloads: NonNullable<
    Extract<(typeof fetched)[number], { ok: true }>["payload"]
  >[] = [];
  for (let i = 0; i < peerIds.length; i++) {
    const id = peerIds[i];
    const r = fetched[i + 1];
    if (r.ok) {
      peerPayloads.push(r.payload);
    } else {
      globalWarnings.push(`peer ${id} 데이터 로드 실패: ${r.error}`);
    }
  }

  if (peerPayloads.length < 1) {
    return NextResponse.json(
      {
        error: "유효 peer 데이터가 0개 — 평가 불가",
        warnings: globalWarnings,
      },
      { status: 502 },
    );
  }

  const output = calculateRelativeValuation({
    target: {
      company: targetResult.payload.company,
      snapshot: targetResult.payload.snapshot,
      financial:
        targetResult.payload.financials
          .slice()
          .sort((a, b) => b.fiscalYear - a.fiscalYear)
          .find(
            (f) => f.revenue !== undefined || f.totalAssets !== undefined,
          ) ?? targetResult.payload.financials[0],
      multiples: targetResult.payload.multiples.current,
    },
    peers: peerPayloads.map((p) => ({
      company: p.company,
      multiples: p.multiples.current,
    })),
    aggregateMethod: method,
  });

  // 큐 호출 단계에서 모은 globalWarnings 합치기
  output.globalWarnings.push(...globalWarnings);

  return NextResponse.json({ output });
}
