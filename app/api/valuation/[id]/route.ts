import { NextResponse, type NextRequest } from "next/server";
import { buildValuationPayload } from "@/lib/valuation/build-payload";
import type { FsDiv } from "@/lib/data-sources/dart/financials";

export const dynamic = "force-dynamic";

function parseFsDiv(value: string | null): FsDiv {
  return value === "OFS" ? "OFS" : "CFS";
}

export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const fsDiv = parseFsDiv(request.nextUrl.searchParams.get("fsDiv"));
  const result = await buildValuationPayload(id, fsDiv);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, warnings: result.warnings },
      { status: result.status },
    );
  }
  return NextResponse.json(result.payload);
}
