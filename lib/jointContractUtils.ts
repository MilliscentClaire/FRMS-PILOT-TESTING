// Jointly Sponsored Activity Contract Helper (GBMO Guideline #8)
// Generates a print-ready Facility Usage Contract indicating:
//   - UNC Sponsoring Department/Org & Outside Co-Sponsor Group
//   - Facilities to be used
//   - Date(s) and Time(s)
//   - Official Amount of Rental

export interface JointSponsorshipInfo {
  isJointSponsored: boolean;
  partnerName: string;
  contractFileName?: string | null;
  contractUrl?: string | null;
  uploadedAt?: string | null;
  uploadedBy?: string | null;
}

export function getOfficialRentalAmount(reservation: any): number | null {
  const payments = Array.isArray(reservation?.payments) ? reservation.payments : [];
  const activePayment = payments.find((p: any) => p && Number(p.amount) >= 0 && p.paymentStatus !== 'cancelled');
  if (activePayment && activePayment.amount !== undefined && activePayment.amount !== null) {
    return Number(activePayment.amount);
  }
  if (reservation?.totalFee !== undefined && reservation?.totalFee !== null && Number(reservation.totalFee) > 0) {
    return Number(reservation.totalFee);
  }
  return null;
}

export function formatContractSchedule(reservation: any): { dateLabel: string; timeLabel: string } {
  const start = reservation?.timeStart ? new Date(reservation.timeStart) : null;
  const end = reservation?.timeEnd ? new Date(reservation.timeEnd) : null;

  let dateLabel = 'TBA';
  try {
    const parsedDates = reservation?.dates ? JSON.parse(reservation.dates) : null;
    if (Array.isArray(parsedDates) && parsedDates.length > 0) {
      dateLabel = parsedDates
        .map((d: string) =>
          new Date(d).toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          }),
        )
        .join('; ');
    } else if (start && !Number.isNaN(start.getTime())) {
      dateLabel = start.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
  } catch {
    if (start && !Number.isNaN(start.getTime())) {
      dateLabel = start.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }

  let timeLabel = 'TBA';
  if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
    const fmt = (d: Date) =>
      d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    timeLabel = `${fmt(start)} – ${fmt(end)}`;
  }

  return { dateLabel, timeLabel };
}

export function buildJointContractHtml(reservation: any): string {
  const js: JointSponsorshipInfo | null = reservation?.jointSponsorship || null;
  const partnerName = js?.partnerName || 'Outside Co-Sponsoring Organization';
  const facilityName = reservation?.facility?.name || reservation?.facilityName || 'University Facility';
  const sponsorUnit = reservation?.requestingOrg || reservation?.user?.department || 'UNC Sponsoring Unit';
  const requesterName = reservation?.user?.name || 'UNC Representative';
  const purpose = reservation?.purpose || 'Jointly Sponsored University Activity';
  const { dateLabel, timeLabel } = formatContractSchedule(reservation);
  const amount = getOfficialRentalAmount(reservation);
  const amountText =
    amount !== null
      ? `PHP ${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : 'Pending Accountant / CFO Billing Assessment';

  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Joint-Sponsorship Facility Contract - ${esc(purpose)}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #111; margin: 40px auto; max-width: 760px; line-height: 1.55; }
    .header { text-align: center; border-bottom: 2px solid #8b1526; padding-bottom: 14px; margin-bottom: 24px; }
    .header h1 { font-size: 18px; margin: 0; color: #8b1526; text-transform: uppercase; letter-spacing: 0.5px; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #444; }
    .title { text-align: center; font-size: 15px; font-weight: bold; text-transform: uppercase; margin: 20px 0; }
    table { width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13px; }
    th, td { border: 1px solid #ccc; padding: 9px 12px; text-align: left; vertical-align: top; }
    th { background: #f8f5f5; width: 32%; font-weight: bold; }
    .clause { font-size: 13px; margin: 14px 0; text-align: justify; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 36px 28px; margin-top: 44px; font-size: 12px; }
    .sig-box { border-top: 1px solid #222; padding-top: 6px; text-align: center; }
    .sig-role { color: #555; font-size: 11px; }
    @media print { .no-print { display: none; } body { margin: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>University of Nueva Caceres</h1>
    <p>Grounds &amp; Buildings Management Office (GBMO) • General Guidelines for University Activities (Rule #8)</p>
  </div>
  <div class="title">Contract for Jointly Sponsored Facility Usage</div>
  <p class="clause">
    This Facility Usage Contract is executed pursuant to <strong>GBMO General Guidelines for University Activities, Rule #8</strong>
    (<em>"Activities sponsored jointly with outside groups are required to execute a contract indicating the facilities to be used, the date, the time, and the amount of rental"</em>),
    between the <strong>University of Nueva Caceres</strong> (through ${esc(sponsorUnit)}) and <strong>${esc(partnerName)}</strong>.
  </p>
  <table>
    <tr><th>Event / Activity Title</th><td>${esc(purpose)}</td></tr>
    <tr><th>UNC Sponsoring Unit / Org</th><td>${esc(sponsorUnit)} (Representative: ${esc(requesterName)})</td></tr>
    <tr><th>Outside Co-Sponsoring Group</th><td>${esc(partnerName)}</td></tr>
    <tr><th>Facility / Venue to be Used</th><td>${esc(facilityName)}</td></tr>
    <tr><th>Scheduled Date(s)</th><td>${esc(dateLabel)}</td></tr>
    <tr><th>Scheduled Time</th><td>${esc(timeLabel)}</td></tr>
    <tr><th>Official Amount of Rental</th><td><strong>${esc(amountText)}</strong></td></tr>
    <tr><th>Reservation Reference ID</th><td>${esc(reservation?.id || 'N/A')}</td></tr>
  </table>
  <p class="clause">
    The co-sponsoring parties agree to abide by all University of Nueva Caceres safety, sanitation, noise, and property care guidelines.
    Any damage to university facilities or borrowed equipment shall be charged to the sponsoring parties. Final confirmation of this
    reservation is contingent upon payment verification by the Chief Financial Officer / Accountant and final approval by the
    Vice President for Administration &amp; Auxiliary Services (VPAA).
  </p>
  <div class="sigs">
    <div class="sig-box"><strong>${esc(partnerName)}</strong><div class="sig-role">Authorized Representative (Outside Co-Sponsor)</div></div>
    <div class="sig-box"><strong>${esc(requesterName)}</strong><div class="sig-role">UNC Sponsoring Unit / Organization Representative</div></div>
    <div class="sig-box"><strong>Engr. Christian R. Encila</strong><div class="sig-role">Grounds &amp; Buildings Superintendent (GBMO)</div></div>
    <div class="sig-box"><strong>Engr. Leon B. Palmiano IV</strong><div class="sig-role">VP for Administration &amp; Auxiliary Services (VPAA)</div></div>
  </div>
  <div class="no-print" style="margin-top:28px;text-align:center;">
    <button onclick="window.print()" style="background:#8b1526;color:#fff;border:none;padding:10px 20px;border-radius:6px;cursor:pointer;font-size:13px;">Print / Save as PDF</button>
  </div>
</body>
</html>`;
}

export function openPrintableJointContract(reservation: any): boolean {
  if (typeof window === 'undefined') return false;
  const win = window.open('', '_blank', 'width=860,height=900');
  if (!win) return false;
  win.document.write(buildJointContractHtml(reservation));
  win.document.close();
  return true;
}
