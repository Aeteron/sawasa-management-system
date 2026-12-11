const DASHBOARD_API_BASE = `${SAWASA_API_BASE}/dashboard`;

let currentPeriods = [];

const FULL_MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getMonthNameFromPeriod(periodObj) {
  if (!periodObj) return null;
  if (periodObj.monthName) return periodObj.monthName;
  if (periodObj.period && /^\d{4}-\d{2}$/.test(periodObj.period)) {
    const monthIndex = Number(periodObj.period.split("-")[1]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return FULL_MONTH_NAMES[monthIndex];
    }
  }
  return periodObj.monthShort || null;
}

function updateMonthHeaderLabels(periods, activePeriod) {
  const list = Array.isArray(periods) ? periods : [];
  const target =
    list.find((p) => p.period === activePeriod) || list[0] || null;

  const monthLabelEl = document.getElementById("dashMonthLabel");
  const consumptionPeriodEl = document.getElementById("dashConsumptionPeriod");

  const monthDisplay = getMonthNameFromPeriod(target);
  if (monthLabelEl && monthDisplay) {
    monthLabelEl.textContent = `Month: ${monthDisplay}`;
  }

  if (consumptionPeriodEl && target?.period) {
    consumptionPeriodEl.textContent = `Recorded for ${target.period}`;
  }
}

function buildLocalDashboardData(year) {
  const members = JSON.parse(localStorage.getItem("sawasaCustomerDirectory") || "[]");
  const receipts = JSON.parse(localStorage.getItem("sawasaOfficialReceipts") || "[]");
  const accounts = JSON.parse(localStorage.getItem("sawasaPaymentAccounts") || "[]");
  const meters = JSON.parse(localStorage.getItem("sawasaMeterReadings") || "[]");
  const audits = JSON.parse(localStorage.getItem("sawasaReadingAudits") || "[]");
  const tickets = JSON.parse(localStorage.getItem("sawasaComplaintsTickets") || "[]");
  const apps = JSON.parse(localStorage.getItem("sawasaConnectionApplications") || "[]");

  const totalCustomers = members.length;
  const activeCount = members.filter((m) => m.status === "Active").length;
  const disconnectedCount = members.filter((m) => m.status === "Disconnected").length;
  const inactiveCount = members.filter((m) => m.status === "Inactive").length;

  const totalCollected = receipts.reduce((sum, r) => sum + Number(r.amountPaid ?? r.amount_paid ?? 0), 0);
  const todayStr = new Date().toISOString().split("T")[0];
  const todayCollected = receipts
    .filter((r) => String(r.paymentDate || r.payment_date || "").slice(0, 10) === todayStr)
    .reduce((sum, r) => sum + Number(r.amountPaid ?? r.amount_paid ?? 0), 0);

  let unpaidTotal = 0;
  let unpaidCount = 0;
  let overdueCount = 0;
  let overdueTotal = 0;

  accounts.forEach((acc) => {
    (acc.bills || []).forEach((b) => {
      if (b.status === "Unpaid" && Number(b.balance || 0) > 0) {
        const bal = Number(b.balance);
        unpaidTotal += bal;
        unpaidCount += 1;
        if (b.dueDate && String(b.dueDate) < todayStr) {
          overdueCount += 1;
          overdueTotal += bal;
        }
      }
    });
  });

  const submittedMeters = meters.filter((m) => m.status === "Submitted");
  const totalConsumption = submittedMeters.reduce((sum, m) => sum + Number(m.consumption || 0), 0);

  const pendingAudits = audits.filter((a) => a.correctionStatus === "Pending (New)").length;
  const openTickets = tickets.filter((t) => t.status === "Open" || t.status === "In Progress").length;
  const inProgressApps = apps.filter((a) => !["Installed", "Cancelled"].includes(a.status)).length;

  const monthShort = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const periodMap = new Map();
  for (let m = 12; m >= 1; m--) {
    const mm = String(m).padStart(2, "0");
    const key = `${year}-${mm}`;
    periodMap.set(key, {
      period: key,
      label: `${monthShort[m - 1]} ${year} (${key})`,
      monthShort: monthShort[m - 1],
      monthName: FULL_MONTH_NAMES[m - 1],
      consumption: 0,
      billed: 0,
      collected: 0
    });
  }

  submittedMeters.forEach((m) => {
    const d = m.readDate ? new Date(m.readDate) : new Date();
    if (!Number.isNaN(d.getTime())) {
      const pKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (periodMap.has(pKey)) {
        periodMap.get(pKey).consumption += Number(m.consumption || 0);
        periodMap.get(pKey).billed += Number(m.estBill || 0);
      }
    }
  });

  receipts.forEach((r) => {
    const pDate = r.paymentDate || r.payment_date;
    const d = pDate ? new Date(pDate) : null;
    if (d && !Number.isNaN(d.getTime())) {
      const pKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (periodMap.has(pKey)) {
        periodMap.get(pKey).collected += Number(r.amountPaid ?? r.amount_paid ?? 0);
      }
    }
  });

  return {
    kpis: {
      totalCustomers,
      activeCount,
      disconnectedCount,
      inactiveCount,
      totalCollected,
      todayCollected,
      unpaidTotal,
      unpaidCount,
      overdueCount,
      overdueTotal,
      totalConsumption,
      pendingAudits,
      openTickets,
      inProgressApps
    },
    periods: Array.from(periodMap.values())
  };
}

function renderKPIs(kpis) {
  document.getElementById("dashRegisteredCustomers").textContent = kpis.totalCustomers ?? 0;
  document.getElementById("legendActiveCount").textContent = kpis.activeCount ?? 0;
  document.getElementById("legendDisconnectedCount").textContent = kpis.disconnectedCount ?? 0;
  document.getElementById("legendInactiveCount").textContent = kpis.inactiveCount ?? 0;

  drawConnectionDonut(
    kpis.activeCount ?? 0,
    kpis.disconnectedCount ?? 0,
    kpis.inactiveCount ?? 0
  );

  document.getElementById("dashTotalCollected").textContent = formatPeso(kpis.totalCollected || 0);
  document.getElementById("dashTodayCollected").textContent = `Today: ${formatPeso(kpis.todayCollected || 0)}`;

  document.getElementById("dashUnpaidTotal").textContent = formatPeso(kpis.unpaidTotal || 0);
  document.getElementById("dashUnpaidMeta").innerHTML =
    `${kpis.unpaidCount || 0} open bills   <span class="overdue-highlight">${kpis.overdueCount || 0} overdue (${formatPeso(kpis.overdueTotal || 0)})</span>`;

  document.getElementById("dashMonthlyConsumption").textContent = `${Number(kpis.totalConsumption || 0)} m³`;

  document.getElementById("quickPendingApprovals").textContent = `${kpis.pendingAudits || 0} pending approval`;
  document.getElementById("quickOpenTickets").textContent = `${kpis.openTickets || 0} open tickets`;
  document.getElementById("quickInProgressApps").textContent = `${kpis.inProgressApps || 0} in progress`;
}

function drawConnectionDonut(active, disconnected, inactive) {
  const canvas = document.getElementById("connectionDonutCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const total = active + disconnected + inactive;

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const outerR = 42;
  const innerR = 23;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (total <= 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = "#e2e8f0";
    ctx.fill();
  } else {
    const slices = [
      { value: active, color: "#16a34a" },
      { value: disconnected, color: "#ef4444" },
      { value: inactive, color: "#cbd5e1" }
    ];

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
  }

  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

let chartCoords = [];
let hoveredChartIndex = -1;

function getChartPoints(periods) {
  return [...(periods || [])]
    .reverse()
    .map((p) => ({
      label: p.monthShort || p.period,
      fullLabel: p.label || p.period,
      consumption: Number(p.consumption || 0),
      billed: Number(p.billed || 0),
      collected: Number(p.collected || 0)
    }));
}

function drawConsumptionChart(periods) {
  const canvas = document.getElementById("consumptionChart");
  const stage = document.getElementById("consumptionChartStage");
  if (!canvas || !stage) return;

  const dpr = window.devicePixelRatio || 1;
  const cssWidth = Math.max(320, stage.clientWidth || 900);
  const cssHeight = Math.max(260, stage.clientHeight || 340);

  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const points = getChartPoints(periods);
  const padLeft = 54;
  const padRight = 24;
  const padTop = 28;
  const padBottom = 42;
  const plotW = cssWidth - padLeft - padRight;
  const plotH = cssHeight - padTop - padBottom;

  const rawMax = Math.max(10, ...points.map((pt) => pt.consumption));
  const step = Math.max(5, Math.ceil(rawMax / 8 / 5) * 5);
  const maxVal = Math.max(step, Math.ceil(rawMax / step) * step);

  ctx.clearRect(0, 0, cssWidth, cssHeight);

  // Unit label m³
  ctx.fillStyle = "#334155";
  ctx.font = "600 12px 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("m³", 14, 16);

  // Horizontal gridlines & Y-axis labels
  ctx.font = "500 11px 'Segoe UI', sans-serif";
  for (let v = 0; v <= maxVal; v += step) {
    const y = Math.round(padTop + plotH - (v / maxVal) * plotH) + 0.5;

    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(cssWidth - padRight, y);
    ctx.strokeStyle = v === 0 ? "#94a3b8" : "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.textAlign = "right";
    ctx.fillText(String(v), padLeft - 8, y + 4);
  }

  // Left Y-axis line
  const axisX = Math.round(padLeft) + 0.5;
  ctx.beginPath();
  ctx.moveTo(axisX, padTop);
  ctx.lineTo(axisX, padTop + plotH);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (points.length === 0) {
    chartCoords = [];
    return;
  }

  chartCoords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - (pt.consumption / maxVal) * plotH;
    return { x, y, ...pt };
  });

  // Area fill under curve
  ctx.beginPath();
  ctx.moveTo(chartCoords[0].x, padTop + plotH);
  chartCoords.forEach((pt) => ctx.lineTo(pt.x, pt.y));
  ctx.lineTo(chartCoords[chartCoords.length - 1].x, padTop + plotH);
  ctx.closePath();
  ctx.fillStyle = "rgba(14, 165, 233, 0.18)";
  ctx.fill();

  // Smooth curve stroke
  ctx.beginPath();
  ctx.moveTo(chartCoords[0].x, chartCoords[0].y);
  for (let i = 0; i < chartCoords.length - 1; i++) {
    const curr = chartCoords[i];
    const next = chartCoords[i + 1];
    const midX = (curr.x + next.x) / 2;
    ctx.bezierCurveTo(midX, curr.y, midX, next.y, next.x, next.y);
  }
  ctx.strokeStyle = "#0284c7";
  ctx.lineWidth = 2.25;
  ctx.stroke();

  // Vertical hover guide line
  if (hoveredChartIndex >= 0 && chartCoords[hoveredChartIndex]) {
    const activePt = chartCoords[hoveredChartIndex];
    ctx.beginPath();
    ctx.moveTo(activePt.x, padTop);
    ctx.lineTo(activePt.x, padTop + plotH);
    ctx.strokeStyle = "rgba(2, 132, 199, 0.35)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Points, value labels, and month labels
  const labelStep = points.length > 8 ? 2 : 1;
  chartCoords.forEach((pt, idx) => {
    const isHovered = idx === hoveredChartIndex;

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isHovered ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = isHovered ? "#0369a1" : "#0284c7";
    ctx.fill();

    if (isHovered) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(2, 132, 199, 0.2)";
      ctx.fill();
    }

    ctx.fillStyle = "#0f172a";
    ctx.font = isHovered ? "700 12px 'Segoe UI', sans-serif" : "500 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(pt.consumption), pt.x, pt.y - 10);

    if (idx % labelStep === 0 || isHovered) {
      ctx.fillStyle = isHovered ? "#0284c7" : "#334155";
      ctx.font = isHovered ? "700 11px 'Segoe UI', sans-serif" : "500 11px 'Segoe UI', sans-serif";
      ctx.fillText(pt.label, pt.x, padTop + plotH + 22);
    }
  });
}

function setupChartInteractivity() {
  const canvas = document.getElementById("consumptionChart");
  const tooltip = document.getElementById("consumptionTooltip");
  if (!canvas || !tooltip) return;

  canvas.addEventListener("mousemove", (e) => {
    if (!chartCoords.length) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    let closestIdx = 0;
    let minDist = Infinity;
    chartCoords.forEach((pt, idx) => {
      const dist = Math.abs(pt.x - mouseX);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = idx;
      }
    });

    hoveredChartIndex = closestIdx;
    const activePt = chartCoords[closestIdx];
    drawConsumptionChart(currentPeriods);

    tooltip.innerHTML = `
      <div><strong>${activePt.fullLabel}</strong></div>
      <div>Consumption: <strong>${activePt.consumption} m³</strong></div>
      <div>Billed: <strong>${formatPeso(activePt.billed)}</strong></div>
      <div>Collected: <strong>${formatPeso(activePt.collected)}</strong></div>
    `;
    tooltip.style.left = `${activePt.x}px`;
    tooltip.style.top = `${activePt.y}px`;
    tooltip.classList.add("visible");
  });

  canvas.addEventListener("mouseleave", () => {
    hoveredChartIndex = -1;
    tooltip.classList.remove("visible");
    drawConsumptionChart(currentPeriods);
  });

  window.addEventListener("resize", () => {
    drawConsumptionChart(currentPeriods);
  });
}

function renderPeriodTable(periods) {
  const tbody = document.getElementById("dashboardPeriodBody");
  if (!tbody) return;

  const list = periods || [];
  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No billing period data available yet.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list
    .map(
      (row) => `
        <tr>
          <td>${row.label}</td>
          <td>${Number(row.consumption || 0)} m³</td>
          <td>${formatPeso(row.billed || 0)}</td>
          <td>${formatPeso(row.collected || 0)}</td>
        </tr>
      `
    )
    .join("");
}

async function loadDashboard() {
  const year = document.getElementById("dashboardYearSelect")?.value || "2026";
  let data = null;

  try {
    const res = await fetch(`${DASHBOARD_API_BASE}?year=${encodeURIComponent(year)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (err) {
    console.warn("Dashboard API offline, using localStorage data:", err.message);
    data = buildLocalDashboardData(year);
  }

  currentPeriods = data.periods || [];
  const activePeriod =
    data.kpis?.activePeriod ||
    JSON.parse(localStorage.getItem("sawasaSystemSettings") || "{}").activeBillingPeriod ||
    null;
  updateMonthHeaderLabels(currentPeriods, activePeriod);
  renderKPIs(data.kpis || {});
  drawConsumptionChart(currentPeriods);
  renderPeriodTable(currentPeriods);
}

document.addEventListener("DOMContentLoaded", () => {
  setupChartInteractivity();
  loadDashboard();

  document.getElementById("dashboardYearSelect")?.addEventListener("change", () => {
    loadDashboard();
  });
});