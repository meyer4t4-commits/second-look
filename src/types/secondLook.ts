export type ProposalType = "POSSIBLE_FALL" | "POSSIBLE_FIGHT";
export type VerdictType = "confirm" | "look_alike" | "unclear" | "unchecked";
export type HumanDecision = "PENDING" | "CONFIRMED_ALERT" | "DISMISSED_LOOKALIKE" | "ESCALATED_UNCHECKED";

export interface FaceRegion {
  x: number;
  y: number;
  radius: number;
}

export interface FramePoseInput {
  offsetLabel: string;
  torsoHeightRatio: number; // 1.0 = standing upright, < 0.35 = near floor
  relativeSpeed: number;    // 0..1 motion intensity
  interPersonDistance: number; // meters, smaller = closer
  faces: FaceRegion[];
  sceneCaption: string;
}

export interface DemoScenario {
  id: string;
  title: string;
  cameraLabel: string;
  locationLabel: string;
  proposalType: ProposalType;
  detectorConfidence: number;
  triggerReason: string;
  visualKind: "STRETCH_FLOOR" | "SLIP_FALL" | "LOBBY_HUG" | "COURTYARD_SHOVE" | "STAIR_SHADOW";
  expectedDemoVerdict: Exclude<VerdictType, "unchecked">;
  frames: FramePoseInput[];
}

export interface RecheckRequest {
  scenarioId: string;
  proposalType: ProposalType;
  cameraLabel: string;
  triggerReason: string;
  privacyBlurApplied: boolean;
  blurredFaceCount: number;
  framesBase64: string[];
  simulateTimeout?: boolean;
  forceMock?: boolean;
}

export interface RecheckResponse {
  status: "ok" | "fail_open";
  mode: "nebius_live" | "offline_mock" | "fail_open";
  model: string;
  endpoint: string;
  verdict: VerdictType;
  confidence: number;
  sceneSummary: string;
  reason: string;
  recommendedAction: string;
  needsHuman: boolean;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  privacyVerified: boolean;
  blurredFaceCount: number;
  timestampIso: string;
}

export interface AuditLogEntry {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  proposalType: ProposalType;
  mode: RecheckResponse["mode"];
  model: string;
  verdict: VerdictType;
  latencyMs: number;
  totalTokens: number;
  humanDecision: HumanDecision;
  timestampLabel: string;
}
