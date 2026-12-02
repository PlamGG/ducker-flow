import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/backendProxy";

export async function POST(req: NextRequest) {
  const body = await req.text();
  return proxyToBackend("/v1/pipeline/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}
