import { formatClock, formatDateLabel, formatDuration } from "./time";
import type { JourneyResult } from "./journey";
import type { Priority } from "./types";

const W = 1080;
const H = 1350;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderShareCard(result: JourneyResult, priority: Priority): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable");

  ctx.fillStyle = "#f4efe6";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#1c2b33";
  ctx.fillRect(0, 0, W, 210);
  ctx.fillStyle = "#f0b429";
  ctx.beginPath();
  ctx.arc(980, 70, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f0b429";
  ctx.font = "700 28px Inter, sans-serif";
  ctx.fillText("SUNSEAT", 64, 78);
  ctx.fillStyle = "#d7e2e6";
  ctx.font = "500 24px Inter, sans-serif";
  ctx.fillText("A Shenick Jain Product", 64, 118);

  ctx.fillStyle = "#f6f1e7";
  const route = `${result.origin.city}  →  ${result.destination.city}`;
  let routeSize = 52;
  ctx.font = `700 ${routeSize}px Fraunces, Georgia, serif`;
  while (routeSize > 28 && ctx.measureText(route).width > 952) {
    routeSize -= 2;
    ctx.font = `700 ${routeSize}px Fraunces, Georgia, serif`;
  }
  const routeLines = wrapText(ctx, route, 952);
  routeLines.slice(0, 2).forEach((line, index) => {
    ctx.fillText(line, 64, 168 + index * (routeSize + 6));
  });

  const modeLabel = result.mode === "flight" ? "Flight" : result.mode === "bus" ? "Bus" : "Train";
  ctx.fillStyle = "#1c2b33";
  ctx.font = "600 28px Inter, sans-serif";
  ctx.fillText(
    `${modeLabel}  ·  ${formatDateLabel(result.departureUtc, result.displayTz)}  ·  ${formatClock(result.departureUtc, result.displayTz)}`,
    64,
    270,
  );
  ctx.fillStyle = "#5c6b73";
  ctx.font = "500 24px Inter, sans-serif";
  ctx.fillText(
    `${Math.round(result.distanceKm)} km  ·  ${formatDuration(result.durationMin)}  ·  ${priority === "shade" ? "Max shade" : "Sun views"}`,
    64,
    310,
  );

  roundRect(ctx, 48, 350, 984, 250, 28);
  ctx.fillStyle = "#fffdf8";
  ctx.fill();
  ctx.strokeStyle = "#e2d6c4";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#9a5b08";
  ctx.font = "700 22px Inter, sans-serif";
  ctx.fillText("WINDOW CALL", 84, 400);
  ctx.fillStyle = "#1c2b33";
  ctx.font = "700 42px Fraunces, Georgia, serif";
  const headlineLines = wrapText(ctx, result.verdict.headline, 900);
  headlineLines.slice(0, 2).forEach((line, index) => {
    ctx.fillText(line, 84, 456 + index * 50);
  });
  ctx.fillStyle = "#3d4c57";
  ctx.font = "500 24px Inter, sans-serif";
  const detailY = 456 + Math.min(2, headlineLines.length) * 50 + 8;
  wrapText(ctx, result.verdict.detail, 900)
    .slice(0, 2)
    .forEach((line, index) => {
      ctx.fillText(line, 84, Math.min(detailY, 548) + index * 30);
    });

  const barTop = 640;
  drawBar(ctx, "Left · estimated shade from direct sun", result.leftShadePct, 64, barTop, result.verdict.side === "left");
  drawBar(ctx, "Right · estimated shade from direct sun", result.rightShadePct, 64, barTop + 110, result.verdict.side === "right");

  ctx.fillStyle = "#1c2b33";
  ctx.font = "600 24px Inter, sans-serif";
  ctx.fillText(
    `Daylight ${Math.round(result.daylightMin)} min   Night ${Math.round(result.nighttimeMin)} min   Direct sun L ${Math.round(result.leftDirectSunMin)} / R ${Math.round(result.rightDirectSunMin)}`,
    64,
    880,
  );

  const event = result.events[0];
  roundRect(ctx, 48, 910, 984, 150, 24);
  ctx.fillStyle = event ? "#fff6e4" : "#e7eef1";
  ctx.fill();
  ctx.fillStyle = "#1c2b33";
  ctx.font = "700 28px Inter, sans-serif";
  if (event) {
    const side = event.side === "left" || event.side === "right" ? `${event.side} window` : event.side;
    ctx.fillText(
      `${event.kind === "sunrise" ? "Sunrise" : "Sunset"} at ${event.timeLabel}`,
      84,
      970,
    );
    ctx.font = "500 24px Inter, sans-serif";
    ctx.fillStyle = "#3d4c57";
    wrapText(ctx, `Sun on the ${side}, near ${event.placeLabel}`, 900)
      .slice(0, 2)
      .forEach((line, index) => {
        ctx.fillText(line, 84, 1014 + index * 28);
      });
  } else {
    ctx.fillText("No sunrise or sunset on this run", 84, 990);
  }

  drawSunPath(ctx, result, 64, 1100, 952, 120);

  ctx.fillStyle = "#5c6b73";
  ctx.font = "600 22px Inter, sans-serif";
  ctx.fillText("SunSeat  ·  A Shenick Jain Product  ·  Free forever", 64, 1300);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not export the share card");
  return blob;
}

function drawBar(
  ctx: CanvasRenderingContext2D,
  label: string,
  pct: number,
  x: number,
  y: number,
  highlight: boolean,
) {
  ctx.fillStyle = "#1c2b33";
  ctx.font = "600 24px Inter, sans-serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = highlight ? "#1f6b4a" : "#5c6b73";
  ctx.font = "700 24px Inter, sans-serif";
  ctx.fillText(`${Math.round(pct)}%`, x + 860, y);
  roundRect(ctx, x, y + 16, 952, 28, 14);
  ctx.fillStyle = "#e4ddd0";
  ctx.fill();
  const width = (952 * Math.max(0, Math.min(100, pct))) / 100;
  if (width > 0) {
    roundRect(ctx, x, y + 16, Math.max(16, width), 28, 14);
    ctx.fillStyle = highlight ? "#2c5f73" : "#c4b39a";
    ctx.fill();
  }
}

function drawSunPath(ctx: CanvasRenderingContext2D, result: JourneyResult, x: number, y: number, w: number, h: number) {
  const horizon = y + h * 0.72;
  ctx.fillStyle = "#5c6b73";
  ctx.font = "600 18px Inter, sans-serif";
  ctx.fillText("Sun height along the trip", x, y + 8);

  ctx.strokeStyle = "#d9cbb6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, horizon);
  ctx.lineTo(x + w, horizon);
  ctx.stroke();

  ctx.beginPath();
  result.samples.forEach((sample, index) => {
    const px = x + (sample.minutes / Math.max(1, result.durationMin)) * w;
    const elev = Math.max(-8, Math.min(70, sample.elevation));
    const py = horizon - (elev / 70) * h * 0.62;
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = "#d4891a";
  ctx.lineWidth = 5;
  ctx.stroke();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
