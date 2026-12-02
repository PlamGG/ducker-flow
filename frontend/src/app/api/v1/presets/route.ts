import { proxyToBackend } from "@/lib/backendProxy";

export async function GET() {
  return proxyToBackend("/v1/presets", { method: "GET" });
}
