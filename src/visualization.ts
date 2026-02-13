/**
 * Self-contained HTML visualization for LangExtract-TS.
 *
 * Generates a single HTML file with interactive highlighting,
 * playback controls, and an attribute panel — no external dependencies.
 *
 * Ported from Python's langextract.visualization module.
 *
 * @module
 */

import type { AnnotatedDocument, Extraction } from "./core/data";
import { escapeHtml } from "./utils";

// ---------------------------------------------------------------------------
// Color palette
// ---------------------------------------------------------------------------

const MATERIAL_PALETTE = [
  "#B3E5FC", // light blue
  "#C8E6C9", // green
  "#FFF9C4", // yellow
  "#FFCDD2", // red
  "#FFE0B2", // orange
  "#E1BEE7", // purple
  "#B2DFDB", // teal
  "#F8BBD0", // pink
  "#CFD8DC", // grey
  "#B2EBF2", // cyan
] as const;

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export interface VisualizeOptions {
  /** Milliseconds per extraction during playback. Default: 2000. */
  animationSpeed?: number;
  /** Show legend of extraction classes. Default: true. */
  showLegend?: boolean;
  /** Page title. Default: "LangExtract Visualization". */
  title?: string;
}

// ---------------------------------------------------------------------------
// Visualization
// ---------------------------------------------------------------------------

function assignColors(extractions: Extraction[]): Map<string, string> {
  const classes = [...new Set(extractions.map(e => e.extractionClass))];
  const map = new Map<string, string>();
  classes.forEach((cls, i) => map.set(cls, MATERIAL_PALETTE[i % MATERIAL_PALETTE.length]!));
  return map;
}

interface HighlightEvent {
  pos: number;
  type: "open" | "close";
  extractionIdx: number;
  color: string;
  className: string;
}

function buildHighlightedText(
  text: string,
  extractions: Extraction[],
  colorMap: Map<string, string>,
): string {
  // Build events for span insertion
  const events: HighlightEvent[] = [];

  extractions.forEach((ext, idx) => {
    if (!ext.charInterval) return;
    const color = colorMap.get(ext.extractionClass) ?? MATERIAL_PALETTE[0]!;
    events.push({
      pos: ext.charInterval.startPos,
      type: "open",
      extractionIdx: idx,
      color,
      className: ext.extractionClass,
    });
    events.push({
      pos: ext.charInterval.endPos,
      type: "close",
      extractionIdx: idx,
      color,
      className: ext.extractionClass,
    });
  });

  // Sort: by position, then closes before opens at same position
  events.sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    if (a.type === "close" && b.type === "open") return -1;
    if (a.type === "open" && b.type === "close") return 1;
    return 0;
  });

  const parts: string[] = [];
  let lastPos = 0;

  for (const event of events) {
    // Add text between events
    if (event.pos > lastPos) {
      parts.push(escapeHtml(text.slice(lastPos, event.pos)));
    }

    if (event.type === "open") {
      parts.push(
        `<span class="extraction" data-idx="${event.extractionIdx}" ` +
        `data-class="${escapeHtml(event.className)}" ` +
        `style="background-color: ${event.color}; padding: 2px 4px; border-radius: 3px; cursor: pointer;">`,
      );
    } else {
      parts.push("</span>");
    }

    lastPos = event.pos;
  }

  // Add remaining text
  if (lastPos < text.length) {
    parts.push(escapeHtml(text.slice(lastPos)));
  }

  return parts.join("");
}

function buildLegend(colorMap: Map<string, string>): string {
  const items = [...colorMap.entries()]
    .map(([cls, color]) =>
      `<span style="display: inline-block; margin: 4px 8px; padding: 4px 12px; ` +
      `background-color: ${color}; border-radius: 4px; font-size: 14px;">` +
      `${escapeHtml(cls)}</span>`,
    )
    .join("");
  return `<div class="legend" style="margin: 16px 0; padding: 8px; border: 1px solid #ddd; border-radius: 6px;">${items}</div>`;
}

/**
 * Generate a self-contained HTML visualization of an annotated document.
 *
 * Returns an HTML string that can be saved to a file or embedded in an iframe.
 * All CSS and JavaScript is inlined — no external dependencies.
 */
export function visualize(
  doc: AnnotatedDocument,
  options: VisualizeOptions = {},
): string {
  const title = options.title ?? "LangExtract Visualization";
  const animationSpeed = options.animationSpeed ?? 2000;
  const showLegend = options.showLegend !== false;

  if (!doc.extractions?.length || !doc.text) {
    return buildEmptyPage(title);
  }

  const validExtractions = doc.extractions.filter(e => e.charInterval != null);
  if (validExtractions.length === 0) {
    return buildEmptyPage(title);
  }

  const colorMap = assignColors(validExtractions);
  const highlightedText = buildHighlightedText(doc.text, validExtractions, colorMap);
  const legend = showLegend ? buildLegend(colorMap) : "";

  const extractionData = validExtractions.map((ext, idx) => ({
    idx,
    cls: ext.extractionClass,
    text: ext.text,
    start: ext.charInterval!.startPos,
    end: ext.charInterval!.endPos,
    status: ext.alignmentStatus ?? "unknown",
    attributes: ext.attributes ?? {},
  }));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 900px; margin: 0 auto; padding: 24px; color: #333; }
    h1 { font-size: 24px; margin-bottom: 16px; }
    .controls { display: flex; align-items: center; gap: 8px; margin: 16px 0; padding: 12px; background: #f5f5f5; border-radius: 8px; }
    .controls button { padding: 6px 16px; border: 1px solid #ccc; border-radius: 4px; background: #fff; cursor: pointer; font-size: 14px; }
    .controls button:hover { background: #e8e8e8; }
    .controls input[type="range"] { flex: 1; }
    #statusInfo { font-size: 13px; color: #666; min-width: 80px; text-align: right; }
    .text-window { white-space: pre-wrap; word-wrap: break-word; font-size: 15px; line-height: 1.8; padding: 20px; border: 1px solid #ddd; border-radius: 8px; max-height: 600px; overflow-y: auto; background: #fafafa; }
    .extraction { transition: opacity 0.2s; }
    .extraction.dimmed { opacity: 0.3; }
    .extraction.highlighted { outline: 2px solid #1976D2; outline-offset: 1px; }
    .detail-panel { margin-top: 16px; padding: 16px; background: #f0f7ff; border-radius: 8px; border: 1px solid #bbdefb; display: none; }
    .detail-panel.visible { display: block; }
    .detail-panel h3 { font-size: 16px; margin-bottom: 8px; }
    .detail-panel .attr { display: flex; gap: 8px; margin: 4px 0; font-size: 14px; }
    .detail-panel .attr-key { font-weight: 600; min-width: 120px; }
    .footer { margin-top: 24px; text-align: center; font-size: 12px; color: #999; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${legend}
  <div class="controls">
    <button id="prevBtn">&laquo; Prev</button>
    <button id="playBtn">&#9654; Play</button>
    <button id="nextBtn">Next &raquo;</button>
    <input type="range" id="slider" min="0" max="${validExtractions.length - 1}" value="0">
    <span id="statusInfo">1 / ${validExtractions.length}</span>
  </div>
  <div class="text-window" id="textWindow">${highlightedText}</div>
  <div class="detail-panel" id="detailPanel">
    <h3 id="detailTitle"></h3>
    <div id="detailBody"></div>
  </div>
  <div class="footer">Generated by <a href="https://github.com/Divinci-AI/langextract-ts">LangExtract-TS</a></div>
  <script>
    const EXTRACTIONS = ${JSON.stringify(extractionData)};
    const SPEED = ${animationSpeed};
    let current = 0;
    let playing = false;
    let timer = null;

    const spans = document.querySelectorAll('.extraction');
    const slider = document.getElementById('slider');
    const statusInfo = document.getElementById('statusInfo');
    const playBtn = document.getElementById('playBtn');
    const detailPanel = document.getElementById('detailPanel');
    const detailTitle = document.getElementById('detailTitle');
    const detailBody = document.getElementById('detailBody');

    function highlight(idx) {
      current = idx;
      slider.value = idx;
      statusInfo.textContent = (idx + 1) + ' / ' + EXTRACTIONS.length;

      spans.forEach(s => {
        s.classList.remove('highlighted', 'dimmed');
        if (parseInt(s.dataset.idx) === idx) {
          s.classList.add('highlighted');
          s.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
          s.classList.add('dimmed');
        }
      });

      const ext = EXTRACTIONS[idx];
      detailTitle.textContent = ext.cls + ': "' + ext.text + '"';
      let html = '<div class="attr"><span class="attr-key">Alignment:</span><span>' + ext.status + '</span></div>';
      html += '<div class="attr"><span class="attr-key">Position:</span><span>' + ext.start + ' - ' + ext.end + '</span></div>';
      Object.entries(ext.attributes).forEach(([k, v]) => {
        html += '<div class="attr"><span class="attr-key">' + k + ':</span><span>' + v + '</span></div>';
      });
      detailBody.innerHTML = html;
      detailPanel.classList.add('visible');
    }

    function next() { highlight(Math.min(current + 1, EXTRACTIONS.length - 1)); }
    function prev() { highlight(Math.max(current - 1, 0)); }
    function togglePlay() {
      playing = !playing;
      playBtn.innerHTML = playing ? '&#9724; Stop' : '&#9654; Play';
      if (playing) { timer = setInterval(() => { if (current < EXTRACTIONS.length - 1) next(); else togglePlay(); }, SPEED); }
      else { clearInterval(timer); }
    }

    document.getElementById('nextBtn').addEventListener('click', next);
    document.getElementById('prevBtn').addEventListener('click', prev);
    playBtn.addEventListener('click', togglePlay);
    slider.addEventListener('input', () => highlight(parseInt(slider.value)));
    spans.forEach(s => s.addEventListener('click', () => highlight(parseInt(s.dataset.idx))));

    highlight(0);
  </script>
</body>
</html>`;
}

function buildEmptyPage(title: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>body { font-family: sans-serif; max-width: 600px; margin: 40px auto; text-align: center; color: #666; }</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>No extractions with source positions to visualize.</p>
  <div style="margin-top: 24px; font-size: 12px; color: #999;">Generated by <a href="https://github.com/Divinci-AI/langextract-ts">LangExtract-TS</a></div>
</body>
</html>`;
}
