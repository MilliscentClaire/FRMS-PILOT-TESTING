/**
 * Digital mapper & print generator for UNC's GBMO-only
 * NOTICE OF ACTIVITY Form (Doc. Control No. UNC-FM-GB-16, Eff. June 1, 2024, Rev. 0).
 *
 * Strictly restricted to GBMO / Venue Coordinator / Global Admin roles.
 */

export const NOTICE_OF_ACTIVITY_VENUES: string[] = [
  "Sports Palace",
  "Covered Court",
  "Pavilion",
  "Social Hall",
  "DHS Lobby",
  "EN Lobby",
  "AMS Lobby 1st floor near Marketing",
  "AMS Lobby 2nd floor near Old Museum",
  "AMS Lobby 1st floor near Security",
  "AMS Lobby 2nd floor side of AMS 213",
  "AMS Lobby 1st floor near Criminology",
  "AMS Lobby 2nd floor front of AMS 206",
  "JH Lobby near President's Office",
  "JH Lobby near Registrar Office",
  "New Building 2nd floor Lobby",
];

export const NOTICE_RESOURCE_COLUMNS = [
  { code: "PF", label: "Philippine Flag" },
  { code: "UF", label: "UNC Flag" },
  { code: "A", label: "Aeratron" },
  { code: "MF", label: "Mako Fan" },
  { code: "R/P", label: "Rostrum / Podium" },
  { code: "CF", label: "Cooler / Air Cooler" },
  { code: "DP", label: "Display Panel" },
  { code: "DB", label: "Display Board" },
  { code: "MB", label: "Monobloc Chairs" },
  { code: "PT", label: "Pavilion Table" },
] as const;

export function matchNoticeVenueRow(facilityName: string): {
  matchedVenue: string | null;
  otherVenue: string;
} {
  const raw = String(facilityName || "").trim();
  const low = raw.toLowerCase();
  if (!raw) return { matchedVenue: null, otherVenue: "" };

  if (low.includes("covered court")) {
    return { matchedVenue: "Covered Court", otherVenue: "" };
  }
  if (low.includes("pavilion")) {
    return { matchedVenue: "Pavilion", otherVenue: "" };
  }
  const exact = NOTICE_OF_ACTIVITY_VENUES.find(
    (v) => v.toLowerCase() === low || low.includes(v.toLowerCase()),
  );
  if (exact) {
    return { matchedVenue: exact, otherVenue: "" };
  }
  return { matchedVenue: null, otherVenue: raw };
}

function classifyNoticeCode(resourceName: string): string | null {
  const n = String(resourceName || "").toLowerCase();
  if (n.includes("philippine flag")) return "PF";
  if (n.includes("unc flag")) return "UF";
  if (n.includes("aeratron")) return "A";
  if (n.includes("mako")) return "MF";
  if (n.includes("rostrum") || n.includes("podium")) return "R/P";
  if (n.includes("cooler")) return "CF";
  if (n.includes("display panel")) return "DP";
  if (n.includes("display board")) return "DB";
  if (n.includes("monobloc")) return "MB";
  if (n.includes("pavilion table")) return "PT";
  return null;
}

export function mapResourcesToNoticeGrid(
  resourceRequests: Array<{
    resource?: { name?: string | null } | null;
    name?: string | null;
    quantityRequested?: number | null;
  }> = [],
): { counts: Record<string, number>; otherResources: string[] } {
  const counts: Record<string, number> = {};
  const otherResources: string[] = [];

  for (const req of Array.isArray(resourceRequests) ? resourceRequests : []) {
    const rName = String(req?.resource?.name || req?.name || "").trim();
    if (!rName) continue;
    const qty = Math.max(1, Number(req?.quantityRequested) || 1);
    const code = classifyNoticeCode(rName);
    if (code) {
      counts[code] = (counts[code] || 0) + qty;
    } else {
      otherResources.push(`${rName} (${qty})`);
    }
  }

  return { counts, otherResources };
}

function escapeHtml(text: unknown): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildNoticeOfActivityHtml(booking: {
  purpose?: string;
  eventName?: string;
  date?: string;
  timeStart?: string;
  timeEnd?: string;
  requestingOrg?: string | null;
  user?: { department?: string | null; name?: string | null } | null;
  facility?: { name?: string } | string | null;
  resourceRequests?: Array<{
    resource?: { name?: string | null } | null;
    name?: string | null;
    quantityRequested?: number | null;
  }>;
}): string {
  const activity = escapeHtml(booking.purpose || booking.eventName || "—");
  const dateLabel = booking.date
    ? escapeHtml(
        new Date(booking.date).toLocaleDateString("en-PH", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      )
    : "—";
  const durationLabel = `${escapeHtml(booking.timeStart || "—")} – ${escapeHtml(booking.timeEnd || "—")}`;
  const reqDept = escapeHtml(
    booking.requestingOrg || booking.user?.department || booking.user?.name || "—",
  );
  const facName =
    typeof booking.facility === "string"
      ? booking.facility
      : booking.facility?.name || "";

  const { matchedVenue, otherVenue } = matchNoticeVenueRow(facName);
  const { counts, otherResources } = mapResourcesToNoticeGrid(
    booking.resourceRequests || [],
  );

  const venueRowsHtml = NOTICE_OF_ACTIVITY_VENUES.map((venue) => {
    const isMatched = matchedVenue === venue;
    const cells = NOTICE_RESOURCE_COLUMNS.map((col) => {
      const val = isMatched && counts[col.code] ? String(counts[col.code]) : "";
      return `<td class="num">${val}</td>`;
    }).join("");
    return `<tr>
      <td class="check">${isMatched ? "( ✓ )" : "(   )"}</td>
      <td class="vname">${escapeHtml(venue)}</td>
      ${cells}
    </tr>`;
  }).join("");

  // If facility didn't match one of the 15 fixed rows, render resource summary on Other Venue/Resources lines
  const otherSummary =
    !matchedVenue && Object.keys(counts).length > 0
      ? NOTICE_RESOURCE_COLUMNS.filter((c) => counts[c.code])
          .map((c) => `${c.code}: ${counts[c.code]}`)
          .join(", ")
      : "";
  const combinedOthers = [otherSummary, ...otherResources].filter(Boolean).join("; ");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Notice of Activity (UNC-FM-GB-16) — ${activity}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 24px 32px; color: #111; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1.5px solid #222; padding: 4px 6px; }
    .hdr td { padding: 8px 10px; vertical-align: middle; }
    .title { text-align: center; font-weight: bold; }
    .title h1 { font-size: 14px; margin: 0 0 2px; letter-spacing: 0.3px; }
    .title h2 { font-size: 15px; margin: 0 0 2px; }
    .title p { font-size: 11px; margin: 0; font-weight: normal; }
    .ctrl { width: 165px; text-align: center; font-weight: bold; font-size: 11px; }
    .lbl { width: 150px; font-weight: bold; background: #f8f8f8; }
    .matrix th { background: #f3f3f3; text-align: center; font-size: 11px; }
    .check { width: 42px; text-align: center; font-weight: bold; font-family: monospace; }
    .vname { width: 250px; }
    .num { width: 34px; text-align: center; font-weight: bold; color: #901122; }
    .legend { font-size: 10px; color: #444; margin: 6px 0 12px; }
    .footer { display: flex; justify-content: space-between; font-size: 10px; margin-top: 10px; }
    @media print { body { padding: 10px; } }
  </style>
</head>
<body>
  <table class="hdr">
    <tr>
      <td style="width:90px; text-align:center; font-weight:bold; font-size:10px;">UNIVERSITY<br/>OF NUEVA<br/>CACERES</td>
      <td class="title">
        <h1>UNIVERSITY OF NUEVA CACERES</h1>
        <h2>NOTICE OF ACTIVITY</h2>
        <p>Form — Grounds and Buildings Management (GBMO Resources Quantity Dispatch)</p>
      </td>
      <td class="ctrl">Doc. Control No.:<br/>UNC-FM-GB-16</td>
    </tr>
  </table>

  <table>
    <tr>
      <td class="lbl">Activity</td>
      <td colspan="3">${activity}</td>
    </tr>
    <tr>
      <td class="lbl">Date</td>
      <td>${dateLabel}</td>
      <td class="lbl" style="width:90px;">Duration</td>
      <td>${durationLabel}</td>
    </tr>
    <tr>
      <td class="lbl">Requesting Department</td>
      <td colspan="3">${reqDept}</td>
    </tr>
  </table>

  <table class="matrix">
    <thead>
      <tr>
        <th colspan="2" rowspan="2">Venue</th>
        <th colspan="10">Requested Resources</th>
      </tr>
      <tr>
        ${NOTICE_RESOURCE_COLUMNS.map((c) => `<th>${c.code}</th>`).join("")}
      </tr>
    </thead>
    <tbody>
      ${venueRowsHtml}
    </tbody>
  </table>

  <table>
    <tr>
      <td class="check">${otherVenue ? "( ✓ )" : "(   )"}</td>
      <td class="lbl" style="width:130px;">Other Venue</td>
      <td>${escapeHtml(otherVenue)}</td>
    </tr>
    <tr>
      <td class="check">${combinedOthers ? "( ✓ )" : "(   )"}</td>
      <td class="lbl" style="width:130px;">Other Resources</td>
      <td>${escapeHtml(combinedOthers)}</td>
    </tr>
  </table>

  <p class="legend">
    <strong>Codes:</strong> PF = Philippine Flag, UF = UNC Flag, A = Aeratron, MF = Mako Fan, R/P = Rostrum/Podium, CF = Cooler Fan, DP = Display Panel, DB = Display Board, MB = Monobloc Chairs, PT = Pavilion Table.
  </p>

  <table>
    <tr>
      <td class="lbl" style="width:120px;">Received by:</td>
      <td style="height:34px; text-align:center; vertical-align:bottom; font-size:10px; color:#555;">Signature over Printed Name</td>
      <td style="width:140px; text-align:center; vertical-align:bottom; font-size:10px; color:#555;">Date</td>
    </tr>
  </table>

  <div class="footer">
    <span>Effective Date: June 1, 2024</span>
    <span>Rev. 0</span>
    <span>Page No.: 1 of 1</span>
  </div>
  <script>window.print();</script>
</body>
</html>`;
}
