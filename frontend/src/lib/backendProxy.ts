import { NextResponse } from "next/server";

export function getBackendBaseUrl(): string {
  return (
    process.env.VERCEL_SERVICE_BACKEND_URL ||
    process.env.BACKEND_URL ||
    "http://127.0.0.1:7860"
  ).replace(/\/$/, "");
}

export async function proxyToBackend(
  path: string,
  init?: RequestInit
): Promise<NextResponse> {
  const url = `${getBackendBaseUrl()}${path}`;
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(60_000),
      cache: "no-store",
    });

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      return NextResponse.json(data, { status: res.status });
    }
    const text = await res.text();
    return new NextResponse(text, { status: res.status });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach backend service";
    return NextResponse.json(
      { detail: message, error: "backend_unreachable" },
      { status: 503 }
    );
  }
}
