import { proxyToBackend } from "@/lib/backendProxy";

export async function GET() {
  return proxyToBackend("/v1/health", { method: "GET" });
}
