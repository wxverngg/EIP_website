import { NextRequest, NextResponse } from "next/server";
import { syncInstagramMedia } from "@/lib/instagram/sync";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ success: false, error: "CRON_SECRET no configurado." }, { status: 403 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "No autorizado." }, { status: 401 });
  }
  try {
    return NextResponse.json(await syncInstagramMedia());
  } catch (error) {
    console.error("[Instagram sync] Error al sincronizar publicaciones:", error);
    return NextResponse.json({ success: false, error: "No se pudo sincronizar Instagram." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
