import type { FramePoseInput, ProposalType } from "../src/types/secondLook.ts";

export interface LocalProposalResult {
  triggered: boolean;
  proposalType: ProposalType | null;
  confidence: number;
  reason: string;
}

/**
 * Lightweight, original local trigger stub for the open-source demo.
 * Evaluates simple synthetic pose/motion heuristics over a 3-frame burst
 * so only candidate proposals are sent to the vision-language model.
 */
export function evaluateLocalProposal(frames: FramePoseInput[]): LocalProposalResult {
  if (frames.length === 0) {
    return { triggered: false, proposalType: null, confidence: 0, reason: "No frames provided." };
  }

  const lowFrames = frames.filter((f) => f.torsoHeightRatio <= 0.35);
  if (lowFrames.length >= 2) {
    const avgLow = lowFrames.reduce((s, f) => s + f.torsoHeightRatio, 0) / lowFrames.length;
    const confidence = Number(Math.min(0.95, 0.72 + (0.35 - avgLow) * 0.6).toFixed(2));
    return {
      triggered: true,
      proposalType: "POSSIBLE_FALL",
      confidence,
      reason: `Person torso stayed low (ratio <= 0.35) across ${lowFrames.length} of ${frames.length} burst frames.`,
    };
  }

  const fastCloseFrames = frames.filter(
    (f) => f.relativeSpeed >= 0.65 && f.interPersonDistance <= 1.0
  );
  if (fastCloseFrames.length >= 2) {
    const maxSpeed = Math.max(...fastCloseFrames.map((f) => f.relativeSpeed));
    const confidence = Number(Math.min(0.94, 0.68 + maxSpeed * 0.25).toFixed(2));
    return {
      triggered: true,
      proposalType: "POSSIBLE_FIGHT",
      confidence,
      reason: `Rapid close-range motion (<= 1.0 m) detected across ${fastCloseFrames.length} burst frames.`,
    };
  }

  return {
    triggered: false,
    proposalType: null,
    confidence: 0.12,
    reason: "Normal scene motion; no second-stage re-check needed.",
  };
}
