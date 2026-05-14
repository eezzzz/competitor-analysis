import { NextResponse, type NextRequest } from "next/server";
import { stockToCorpBatch } from "@/lib/data-sources/dart/id-mapping";

export const dynamic = "force-dynamic";

interface PostBody {
  ids?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PostBody;
    if (!Array.isArray(body.ids)) {
      return NextResponse.json(
        { error: "ids must be array" },
        { status: 400 },
      );
    }
    const ids = body.ids.filter((x): x is string => typeof x === "string");
    const result = await stockToCorpBatch(ids);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
