const basePeriods2026 = [
  { label: "Nov 2026 (2026-11)", monthShort: "", consumption: 207, billed: 8710.0, collected: 0.0 },
  { label: "Oct 2026 (2026-10)", monthShort: "", consumption: 298, billed: 12607.8, collected: 6726.0 },
  { label: "Sep 2026 (2026-09)", monthShort: "", consumption: 324, billed: 13055.6, collected: 12598.0 },
  { label: "Aug 2026 (2026-08)", monthShort: "", consumption: 329, billed: 13267.6, collected: 12810.0 },
  { label: "Jul 2026 (2026-07)", monthShort: "July", consumption: 319, billed: 12860.0, collected: 12860.0 },
  { label: "Jun 2026 (2026-06)", monthShort: "June", consumption: 382, billed: 14860.0, collected: 14860.0 },
  { label: "May 2026 (2026-05)", monthShort: "May", consumption: 385, billed: 12960.0, collected: 12960.0 },
  { label: "Apr 2026 (2026-04)", monthShort: "April", consumption: 387, billed: 12980.0, collected: 12980.0 },
  { label: "Mar 2026 (2026-03)", monthShort: "March", consumption: 257, billed: 10860.0, collected: 10860.0 },
  { label: "Feb 2026 (2026-02)", monthShort: "February", consumption: 486, billed: 16576.0, collected: 16576.0 },
  { label: "Jan 2026 (2026-01)", monthShort: "January", consumption: 297, billed: 12860.0, collected: 12860.0 }
];

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function hydrateDashboardKPIs() {
  const members = JSON.parse(localStorage.getItem("sawasaCustomerDirectory") || "null");
  const receipts = JSON.parse(localStorage.getItem("sawasaOfficialReceipts") || "[]");
  const audits = JSON.parse(localStorage.getItem("sawasaReadingAudits") || "null");
  const tickets = JSON.parse(localStorage.getItem("sawasaComplaintsTickets") || "null");
  const apps = JSON.parse(localStorage.getItem("sawasaConnectionApplications") || "null");

  let totalCustomers = 10;
  let activeCount = 8;
  let disconnectedCount = 1;
  let inactiveCount = 1;

  if (Array.isArray(members) && members.length > 0) {
    totalCustomers = members.length;
    activeCount = members.filter((m) => m.status === "Active").length;
    disconnectedCount = members.filter((m) => m.status === "Disconnected").length;
    inactiveCount = members.filter((m) => m.status === "Inactive").length;
  }

  document.getElementById("dashRegisteredCustomers").textContent = totalCustomers;
  document.getElementById("legendActiveCount").textContent = activeCount;
  document.getElementById("legendDisconnectedCount").textContent = disconnectedCount;
  document.getElementById("legendInactiveCount").textContent = inactiveCount;

  drawConnectionDonut(activeCount, disconnectedCount, inactiveCount);

  // Collected payments
  const addedReceiptsTotal = receipts.reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);
  const todayStr = new Date().toISOString().split("T")[0];
  const todayTotal = receipts
    .filter((r) => r.paymentDate === todayStr)
    .reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);

  document.getElementById("dashTotalCollected").textContent = formatPeso(40166.0 + addedReceiptsTotal);
  document.getElementById("dashTodayCollected").textContent = `Today: ${formatPeso(todayTotal)}`;

  // Quick action counts
  const pendingAudits = Array.isArray(audits)
    ? audits.filter((a) => a.correctionStatus === "Pending (New)").length
    : 1;
  const openTickets = Array.isArray(tickets)
    ? tickets.filter((t) => t.status === "Open" || t.status === "In Progress").length
    : 2;
  const inProgressApps = Array.isArray(apps)
    ? apps.filter((a) => a.status !== "Approved").length
    : 3;

  document.getElementById("quickPendingApprovals").textContent = `${pendingAudits} pending approval`;
  document.getElementById("quickOpenTickets").textContent = `${openTickets} open tickets`;
  document.getElementById("quickInProgressApps").textContent = `${inProgressApps} in progress`;
}

function drawConnectionDonut(active, disconnected, inactive) {
  const canvas = document.getElementById("connectionDonutCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const total = Math.max(1, active + disconnected + inactive);

  const slices = [
    { value: active, color: "#16a34a" },
    { value: disconnected, color: "#ef4444" },
    { value: inactive, color: "#cbd5e1" }
  ];

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const outerR = 42;
  const innerR = 23;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  let startAngle = -Math.PI / 2;
  slices.forEach((slice) => {
    const sliceAngle = (slice.value / total) * Math.PI * 2;
    if (sliceAngle > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerR, startAngle, startAngle + sliceAngle);
      ctx.closePath();
      ctx.fillStyle = slice.color;
      ctx.fill();
      startAngle += sliceAngle;
    }
  });

  // Inner cutout for donut ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

function drawConsumptionChart() {
  const canvas = document.getElementById("consumptionChart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const points = [
    { label: "January", value: 21 },
    { label: "February", value: 48 },
    { label: "March", value: 40 },
    { label: "April", value: 18 },
    { label: "May", value: 70 },
    { label: "June", value: 27 },
    { label: "July", value: 62 }
  ];

  const w = canvas.width;
  const h = canvas.height;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 38;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;
  const maxVal = 70;

  ctx.clearRect(0, 0, w, h);

  // Unit label m3 at top-left
  ctx.fillStyle = "#334155";
  ctx.font = "500 12px 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("m3", 12, 16);

  // Horizontal gridlines & Y-axis ticks (5 to 70)
  ctx.font = "500 11px 'Segoe UI', sans-serif";
  for (let v = 5; v <= maxVal; v += 5) {
    const y = padTop + plotH - (v / maxVal) * plotH;

    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(w - padRight, y);
    ctx.strokeStyle = v === 5 ? "#94a3b8" : "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.textAlign = "right";
    ctx.fillText(String(v), padLeft - 8, y + 4);
  }

  // Left vertical axis line
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Compute point coordinates
  const coords = points.map((pt, idx) => {
    const x = padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - (pt.value / maxVal) * plotH;
    return { x, y, ...pt };
  });

  // Soft sky-blue area fill under curve
  ctx.beginPath();
  ctx.moveTo(coords[0].x, padTop + plotH);
  coords.forEach((pt) => ctx.lineTo(pt.x, pt.y));
  ctx.lineTo(coords[coords.length - 1].x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(125, 211, 252, 0.35)";
  ctx.fill();

  // Smooth curve line
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i];
    const next = coords[i + 1];
    const midX = (curr.x + next.x) / 2;
    ctx.bezierCurveTo(midX, curr.y, midX, next.y, next.x, next.y);
  }
  ctx.strokeStyle = "#0284c7";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Data value labels & month labels
  coords.forEach((pt) => {
    ctx.fillStyle = "#1e293b";
    ctx.font = "500 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(pt.value), pt.x, pt.y - 8);

    ctx.font = "500 12px 'Segoe UI', sans-serif";
    ctx.fillText(pt.label, pt.x, padTop + plotH + 22);
  });
}

function renderPeriodTable() {
  const tbody = document.getElementById("dashboardPeriodBody");
  if (!tbody) return;

  tbody.innerHTML = basePeriods2026
    .map(
      (row) => `
        <tr>
          <td>${row.label}</td>
          <td>${row.consumption} m³</td>
          <td>${formatPeso(row.billed)}</td>
          <td>${formatPeso(row.collected)}</td>
        </tr>
      `
    )
    .join("");
}

document.addEventListener("DOMContentLoaded", () => {
  hydrateDashboardKPIs();
  drawConsumptionChart();
  renderPeriodTable();

  document.getElementById("dashboardYearSelect")?.addEventListener("change", () => {
    renderPeriodTable();
    drawConsumptionChart();
  });
});