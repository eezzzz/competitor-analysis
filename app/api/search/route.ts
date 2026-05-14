import { NextResponse, type NextRequest } from "next/server";
import { searchDartCompanies } from "@/lib/data-sources/dart/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim() ?? "";
  const listedOnly = searchParams.get("listed") === "true";
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Math.max(1, Math.min(100, Number(limitParam))) : 50;

  if (!q) {
    return NextResponse.json({ companies: [] });
  }

  try {
    const companies = await searchDartCompanies(q, { listedOnly, limit });
    return NextResponse.json({ companies });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("DART_API_KEY") ? 500 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
