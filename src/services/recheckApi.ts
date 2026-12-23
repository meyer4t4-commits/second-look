import type { RecheckRequest, RecheckResponse } from "../types/secondLook";
import { getNebiusConfig, runSecondLookRecheck } from "../../server/nebiusClient";

export async function requestSecondLook(req: RecheckRequest): Promise<RecheckResponse> {
  try {
    const res = await fetch("/api/recheck", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
    });
    if (res.ok) {
      return (await res.json()) as RecheckResponse;
    }
  } catch {
    // Static preview without Node backend running: use local $0 offline mock engine
  }

  return runSecondLookRecheck(req, getNebiusConfig({}));
}
