import type { DemoScenario, FaceRegion } from "../types/secondLook";

export interface RenderedBurstFrame {
  offsetLabel: string;
  sceneCaption: string;
  dataUrl: string;
  blurredFaceCount: number;
}

function applyPixelateBlur(
  ctx: CanvasRenderingContext2D,
  region: FaceRegion,
  showPrivacyBox: boolean
) {
  const size = region.radius * 2 + 8;
  const sx = Math.max(0, Math.floor(region.x - size / 2));
  const sy = Math.max(0, Math.floor(region.y - size / 2));
  const block = 5;

  // Deterministic pixel-block privacy mask over face region
  for (let y = sy; y < sy + size; y += block) {
    for (let x = sx; x < sx + size; x += block) {
      const dx = x + block / 2 - region.x;
      const dy = y + block / 2 - region.y;
      if (dx * dx + dy * dy <= (region.radius + 4) * (region.radius + 4)) {
        const shade = 120 + (((x * 13 + y * 7) % 55) - 20);
        ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 12})`;
        ctx.fillRect(x, y, block, block);
      }
    }
  }

  if (showPrivacyBox) {
    ctx.save();
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(sx, sy, size, size);
    ctx.fillStyle = "rgba(16, 185, 129, 0.9)";
    ctx.font = "600 9px 'JetBrains Mono', monospace";
    ctx.fillText("FACE BLURRED", sx, Math.max(10, sy - 4));
    ctx.restore();
  }
}

function drawFigure(
  ctx: CanvasRenderingContext2D,
  cx: number,
  headY: number,
  pose: "STANDING" | "SEATED" | "SUPINE" | "LUNGING" | "CROUCHED",
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";

  // Head
  ctx.beginPath();
  ctx.arc(cx, headY, 11, 0, Math.PI * 2);
  ctx.fill();

  if (pose === "STANDING") {
    ctx.beginPath();
    ctx.moveTo(cx, headY + 12);
    ctx.lineTo(cx, headY + 58);
    ctx.moveTo(cx - 18, headY + 26);
    ctx.lineTo(cx + 18, headY + 26);
    ctx.moveTo(cx, headY + 58);
    ctx.lineTo(cx - 13, headY + 96);
    ctx.moveTo(cx, headY + 58);
    ctx.lineTo(cx + 13, headY + 96);
    ctx.stroke();
  } else if (pose === "SEATED") {
    ctx.beginPath();
    ctx.moveTo(cx, headY + 12);
    ctx.lineTo(cx + 8, headY + 34);
    ctx.lineTo(cx + 46, headY + 34);
    ctx.moveTo(cx + 4, headY + 20);
    ctx.lineTo(cx + 34, headY + 24);
    ctx.stroke();
  } else if (pose === "SUPINE") {
    ctx.beginPath();
    ctx.moveTo(cx + 12, headY + 3);
    ctx.lineTo(cx + 68, headY + 5);
    ctx.lineTo(cx + 102, headY + 2);
    ctx.moveTo(cx + 28, headY + 4);
    ctx.lineTo(cx + 44, headY - 10);
    ctx.stroke();
  } else if (pose === "LUNGING") {
    ctx.beginPath();
    ctx.moveTo(cx, headY + 12);
    ctx.lineTo(cx + 10, headY + 54);
    ctx.moveTo(cx + 6, headY + 24);
    ctx.lineTo(cx + 30, headY + 18);
    ctx.moveTo(cx + 10, headY + 54);
    ctx.lineTo(cx - 14, headY + 92);
    ctx.moveTo(cx + 10, headY + 54);
    ctx.lineTo(cx + 26, headY + 90);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx, headY + 12);
    ctx.lineTo(cx - 6, headY + 38);
    ctx.lineTo(cx + 18, headY + 50);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderScenarioBurst(
  scenario: DemoScenario,
  blurEnabled: boolean,
  showPrivacyOverlay: boolean
): RenderedBurstFrame[] {
  if (typeof document === "undefined") {
    return scenario.frames.map((f) => ({
      offsetLabel: f.offsetLabel,
      sceneCaption: f.sceneCaption,
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      blurredFaceCount: blurEnabled ? f.faces.length : 0,
    }));
  }

  return scenario.frames.map((frame, idx) => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 188;
    const ctx = canvas.getContext("2d")!;

    // Synthetic CCTV room background
    const isDark = scenario.visualKind === "STAIR_SHADOW";
    ctx.fillStyle = isDark ? "#0b1120" : "#111827";
    ctx.fillRect(0, 0, 320, 188);

    // Perspective floor & walls
    ctx.fillStyle = isDark ? "#111827" : "#1f2937";
    ctx.fillRect(0, 122, 320, 66);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 122);
    ctx.lineTo(320, 122);
    ctx.moveTo(50, 0);
    ctx.lineTo(50, 122);
    ctx.moveTo(270, 0);
    ctx.lineTo(270, 122);
    ctx.stroke();

    // Scene props + synthetic subjects
    if (scenario.visualKind === "STRETCH_FLOOR") {
      ctx.fillStyle = "#0ea5e9";
      ctx.fillRect(110, 152, 118, 12);
      drawFigure(ctx, frame.faces[0].x, frame.faces[0].y, "SEATED", "#e2e8f0");
    } else if (scenario.visualKind === "SLIP_FALL") {
      // Wet floor cone
      ctx.fillStyle = "#eab308";
      ctx.beginPath();
      ctx.moveTo(235, 112);
      ctx.lineTo(222, 148);
      ctx.lineTo(248, 148);
      ctx.closePath();
      ctx.fill();
      drawFigure(
        ctx,
        frame.faces[0].x,
        frame.faces[0].y,
        idx === 0 ? "CROUCHED" : "SUPINE",
        "#f8fafc"
      );
    } else if (scenario.visualKind === "LOBBY_HUG") {
      drawFigure(ctx, frame.faces[0].x, frame.faces[0].y, "STANDING", "#cbd5e1");
      drawFigure(ctx, frame.faces[1].x, frame.faces[1].y, "STANDING", "#93c5fd");
    } else if (scenario.visualKind === "COURTYARD_SHOVE") {
      drawFigure(ctx, frame.faces[0].x, frame.faces[0].y, "LUNGING", "#fca5a5");
      drawFigure(ctx, frame.faces[1].x, frame.faces[1].y, "LUNGING", "#e2e8f0");
    } else {
      drawFigure(ctx, frame.faces[0].x, frame.faces[0].y, "CROUCHED", "#64748b");
      // Stairwell handrail occlusion bars
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(95, 155);
      ctx.lineTo(245, 78);
      ctx.moveTo(130, 155);
      ctx.lineTo(130, 115);
      ctx.moveTo(180, 155);
      ctx.lineTo(180, 95);
      ctx.stroke();
    }

    // Apply privacy-first face blur BEFORE exporting data URL
    if (blurEnabled) {
      for (const face of frame.faces) {
        applyPixelateBlur(ctx, face, showPrivacyOverlay);
      }
    }

    // Proposal bounding highlight box
    ctx.strokeStyle =
      scenario.proposalType === "POSSIBLE_FALL" ? "rgba(251, 191, 36, 0.85)" : "rgba(248, 113, 113, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(86, 40, 154, 128);

    // CCTV timestamp HUD
    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.fillRect(8, 8, 152, 20);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText(frame.offsetLabel.toUpperCase(), 14, 21);

    return {
      offsetLabel: frame.offsetLabel,
      sceneCaption: frame.sceneCaption,
      dataUrl: canvas.toDataURL("image/png"),
      blurredFaceCount: blurEnabled ? frame.faces.length : 0,
    };
  });
}
