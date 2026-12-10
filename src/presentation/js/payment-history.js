const HISTORY_RECEIPTS_KEY = "sawasaOfficialReceipts";
const HISTORY_ACCOUNTS_KEY = "sawasaPaymentAccounts";
const RECEIPTS_API_URL = `${SAWASA_API_BASE}/payments/receipts`;
const ACCOUNTS_API_URL = `${SAWASA_API_BASE}/payments/accounts`;

const ICON_PATH = "/src/presentation/assets/icons";

let activeHistoryTab = "receipt-search";
let allHistoryRecords = [];
let visibleHistoryRecords = [];
let unpaidStatements = [];
let visibleUnpaidStatements = [];

function getCurrencySymbol() {
  const sys = JSON.parse(localStorage.getItem("sawasaSystemSettings") || "{}");
  return sys.currencySymbol || "₱";
}

function formatPeso(val) {
  return `${getCurrencySymbol()}${Number(val || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatDateOnly(rawDate) {
  if (!rawDate) return "";
  const str = String(rawDate).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(rawDate);
  return Number.isNaN(parsed.getTime()) ? String(rawDate) : parsed.toISOString().slice(0, 10);
}

function formatReadableDateTime(rawDate) {
  if (!rawDate) return "—";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatReadableDate(rawDate) {
  if (!rawDate) return "—";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return String(rawDate);
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

function normalizeReceiptRecord(r, fallbackCashier = "Cashier") {
  const paidBills = Array.isArray(r.paidBills)
    ? r.paidBills
    : Array.isArray(r.paid_bills)
      ? r.paid_bills
      : [];

  const rawDate = r.paymentDate || r.payment_date || r.created_at || new Date().toISOString().slice(0, 10);
  const method = r.method || r.paymentMethod || r.payment_method || "Cash";
  const checkRef = r.checkRefNo || r.check_ref_no || "";
  const methodLabel = checkRef && !String(method).includes(checkRef)
    ? `${method} · ${checkRef}`
    : method;

  return {
    orNumber: r.orNumber || r.or_number || "",
    customerId: r.customerId || r.account_id || "",
    customerName: r.customerName || r.customer_name || "",
    payorName: r.payorName || r.payor_name || r.customerName || r.customer_name || "",
    paidBills,
    billsLabel: paidBills.length ? paidBills.join(", ") : "—",
    method: methodLabel,
    rawMethod: method,
    rawDate,
    paymentDate: formatDateOnly(rawDate),
    paymentDateDisplay: formatReadableDateTime(rawDate),
    cashier: r.cashier || fallbackCashier,
    amountPaid: Number(r.amountPaid ?? r.amount_paid ?? 0),
    amountTendered: r.amountTendered ?? r.amount_tendered,
    change: r.change ?? r.change_amount,
    isPartial: Boolean(r.isPartial ?? r.is_partial ?? false)
  };
}

function getLocalHistoryRecords(currentCashier) {
  const savedReceipts = JSON.parse(localStorage.getItem(HISTORY_RECEIPTS_KEY) || "[]");
  return savedReceipts.map((r) => normalizeReceiptRecord(r, currentCashier));
}

function buildUnpaidStatementsFromAccounts(accounts, todayStr) {
  const list = [];
  for (const acc of Array.isArray(accounts) ? accounts : []) {
    const bills = Array.isArray(acc.bills) ? acc.bills : [];
    for (const b of bills) {
      const balance = Number(b.balance ?? 0);
      if (String(b.status).toLowerCase() === "paid" || balance <= 0) continue;

      const totalBilled = Number(b.total ?? b.total_amount ?? balance);
      const isPartial = balance < totalBilled - 0.009;
      const dueDateRaw = b.dueDate || b.due_date || "";
      const dueDateIso = formatDateOnly(dueDateRaw);
      const isOverdue = Boolean(dueDateIso && dueDateIso < todayStr);

      let displayStatus = "Unpaid";
      let badgeClass = "status-unpaid";
      let badgeIcon = `<img src="${ICON_PATH}/clock.png" alt="" class="badge-icon" />`;
      if (isOverdue) {
         displayStatus = "Overdue";
         badgeClass = "status-overdue";
         badgeIcon = `<img src="${ICON_PATH}/overdue.png" alt="" class="badge-icon" />`;
      } else if (isPartial) {
        displayStatus = "Partial";
        badgeClass = "status-partial";
        badgeIcon = `<img src="${ICON_PATH}/alert.png" alt="" class="badge-icon" />`;
      }

      list.push({
        billNo: b.billNo || b.bill_no || "",
        accountId: acc.id || acc.accountId || "",
        customerName: acc.name || acc.customerName || "Customer",
        zone: acc.zone || "—",
        period: b.period || "—",
        dueDateDisplay: dueDateRaw ? formatReadableDate(dueDateRaw) : "—",
        displayStatus,
        badgeClass,
        badgeIcon,
        totalBilled,
        balanceDue: balance
      });
    }
  }
  return list;
}

async function loadHistoryRecords() {
  const savedUser = JSON.parse(localStorage.getItem("sawasaUser") || "null");
  const currentCashier = savedUser?.name || savedUser?.username || "Cashier";
  const todayStr = new Date().toISOString().slice(0, 10);

  try {
    const res = await fetch(RECEIPTS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    allHistoryRecords = rows.map((row) => normalizeReceiptRecord(row, currentCashier));
    localStorage.setItem(HISTORY_RECEIPTS_KEY, JSON.stringify(allHistoryRecords));
  } catch (err) {
    console.warn("Receipts API offline, using localStorage cache:", err.message);
    allHistoryRecords = getLocalHistoryRecords(currentCashier);
  }

  try {
    const accRes = await fetch(ACCOUNTS_API_URL);
    if (!accRes.ok) throw new Error(`HTTP ${accRes.status}`);
    const accounts = await accRes.json();
    localStorage.setItem(HISTORY_ACCOUNTS_KEY, JSON.stringify(accounts));
    unpaidStatements = buildUnpaidStatementsFromAccounts(accounts, todayStr);
  } catch (err) {
    console.warn("Accounts API offline, using localStorage cache:", err.message);
    const cachedAccounts = JSON.parse(localStorage.getItem(HISTORY_ACCOUNTS_KEY) || "[]");
    unpaidStatements = buildUnpaidStatementsFromAccounts(cachedAccounts, todayStr);
  }

  renderHistoryView();
}

function updateDailySummaryCards(dayReceipts) {
  const count = dayReceipts.length;
  const totalCollected = dayReceipts.reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);

  const cashCollected = dayReceipts
    .filter((r) => String(r.rawMethod || "").toLowerCase().includes("cash"))
    .reduce((sum, r) => sum + Number(r.amountPaid || 0), 0);

  const nonCashCollected = Math.max(0, totalCollected - cashCollected);

  const labelEl = document.getElementById("dailyTotalLabel");
  const totalEl = document.getElementById("dailyTotalCollected");
  const cashEl = document.getElementById("dailyCashCollected");
  const nonCashEl = document.getElementById("dailyNonCashCollected");

  if (labelEl) labelEl.textContent = `Total Collected (${count} ${count === 1 ? "OR" : "ORs"})`;
  if (totalEl) totalEl.textContent = formatPeso(totalCollected);
  if (cashEl) cashEl.textContent = formatPeso(cashCollected);
  if (nonCashEl) nonCashEl.textContent = formatPeso(nonCashCollected);
}

function renderReceiptRows(records) {
  const tbody = document.getElementById("historyTableBody");
  visibleHistoryRecords = records;

  if (!records.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.75rem;">
          No payment receipts found for this filter.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = records
    .map(
      (rec, index) => `
        <tr>
          <td>
            <div class="cell-stack-main">${rec.orNumber}</div>
          </td>
          <td>
            <div class="cell-stack-main">${rec.customerName}</div>
            ${rec.customerId ? `<div class="cell-stack-sub">${rec.customerId}</div>` : ""}
          </td>
          <td>${rec.billsLabel}</td>
          <td>${rec.method}</td>
          <td>${rec.paymentDateDisplay}</td>
          <td>${rec.cashier}</td>
          <td class="amount-cell">
            <div class="amount-main">${formatPeso(rec.amountPaid)}</div>
          </td>
          <td style="text-align: right;">
            <button type="button" class="btn-duplicate" onclick="openDuplicateReceipt(${index})">
              <span>🖨️</span>
              <span>Duplicate Receipt</span>
            </button>
          </td>
        </tr>
      `
    )
    .join("");
}

function renderUnpaidBalancesView(query) {
  const thead = document.getElementById("historyTableHead");
  const tbody = document.getElementById("historyTableBody");

  thead.innerHTML = `
    <tr>
      <th>Bill No.</th>
      <th>Customer</th>
      <th>Zone</th>
      <th>Period</th>
      <th>Due Date</th>
      <th>Status</th>
      <th style="text-align: right;">Total Billed</th>
      <th style="text-align: right;">Balance Due</th>
    </tr>
  `;

  visibleUnpaidStatements = unpaidStatements.filter((item) => {
    if (!query) return true;
    return (
      String(item.billNo).toLowerCase().includes(query) ||
      String(item.customerName).toLowerCase().includes(query) ||
      String(item.accountId).toLowerCase().includes(query) ||
      String(item.zone).toLowerCase().includes(query) ||
      String(item.period).toLowerCase().includes(query) ||
      String(item.displayStatus).toLowerCase().includes(query)
    );
  });

  const totalReceivable = visibleUnpaidStatements.reduce(
    (sum, item) => sum + Number(item.balanceDue || 0),
    0
  );

  const titleEl = document.getElementById("outstandingStatementsTitle");
  const recEl = document.getElementById("totalReceivableLabel");
  if (titleEl) {
    titleEl.textContent = `Outstanding Customer Statements (${visibleUnpaidStatements.length})`;
  }
  if (recEl) {
    recEl.textContent = `Total Receivable: ${formatPeso(totalReceivable)}`;
  }

  if (!visibleUnpaidStatements.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.75rem;">
          No unpaid or overdue statements found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = visibleUnpaidStatements
    .map(
      (item) => `
        <tr>
          <td><div class="cell-stack-main">${item.billNo}</div></td>
          <td>
            <div class="cell-stack-main">${item.customerName}</div>
            ${item.accountId ? `<div class="cell-stack-sub">${item.accountId}</div>` : ""}
          </td>
          <td>${item.zone}</td>
          <td>${item.period}</td>
          <td>${item.dueDateDisplay}</td>
          <td>
            <span class="status-badge ${item.badgeClass}">
              <span>${item.badgeIcon}</span>
              <span>${item.displayStatus}</span>
            </span>
          </td>
          <td class="total-billed-cell">${formatPeso(item.totalBilled)}</td>
          <td class="balance-due-main">${formatPeso(item.balanceDue)}</td>
        </tr>
      `
    )
    .join("");
}

function renderHistoryView() {
  const thead = document.getElementById("historyTableHead");
  const tbody = document.getElementById("historyTableBody");
  const query = (document.getElementById("historySearchInput")?.value || "").trim().toLowerCase();
  if (!thead || !tbody) return;

  const dailyGrid = document.getElementById("dailySummaryGrid");
  const searchToolbar = document.getElementById("receiptSearchToolbar");
  const unpaidHeader = document.getElementById("unpaidBalancesHeader");
  const txCountEl = document.getElementById("transactionCountLabel");

  if (activeHistoryTab === "daily-collections") {
    if (dailyGrid) dailyGrid.style.display = "grid";
    if (searchToolbar) searchToolbar.style.display = "none";
    if (unpaidHeader) unpaidHeader.style.display = "none";

    const selectedDate =
      document.getElementById("collectionDateInput")?.value ||
      new Date().toISOString().slice(0, 10);

    const dayRecords = allHistoryRecords.filter((item) => item.paymentDate === selectedDate);
    updateDailySummaryCards(dayRecords);

    thead.innerHTML = `
      <tr>
        <th>Receipt No.</th>
        <th>Customer</th>
        <th>Bills Covered</th>
        <th>Method</th>
        <th>Payment Date</th>
        <th>Cashier</th>
        <th style="text-align: right;">Amount Paid</th>
        <th style="text-align: right;">Action</th>
      </tr>
    `;

    renderReceiptRows(dayRecords);
    return;
  }

  if (activeHistoryTab === "unpaid-balances") {
    if (dailyGrid) dailyGrid.style.display = "none";
    if (searchToolbar) searchToolbar.style.display = "none";
    if (unpaidHeader) unpaidHeader.style.display = "flex";

    renderUnpaidBalancesView(query);
    return;
  }

  // Default: Receipt Search
  if (dailyGrid) dailyGrid.style.display = "none";
  if (searchToolbar) searchToolbar.style.display = "flex";
  if (unpaidHeader) unpaidHeader.style.display = "none";

  thead.innerHTML = `
    <tr>
      <th>Receipt No.</th>
      <th>Customer</th>
      <th>Bills Covered</th>
      <th>Method</th>
      <th>Payment Date</th>
      <th>Cashier</th>
      <th style="text-align: right;">Amount Paid</th>
      <th style="text-align: right;">Action</th>
    </tr>
  `;

  const filtered = allHistoryRecords.filter((item) => {
    if (!query) return true;
    return (
      String(item.orNumber).toLowerCase().includes(query) ||
      String(item.customerName).toLowerCase().includes(query) ||
      String(item.customerId).toLowerCase().includes(query) ||
      String(item.billsLabel).toLowerCase().includes(query) ||
      String(item.method).toLowerCase().includes(query) ||
      String(item.cashier).toLowerCase().includes(query)
    );
  });

  if (txCountEl) {
    txCountEl.textContent = `${filtered.length} ${filtered.length === 1 ? "transaction" : "transactions"}`;
  }

  renderReceiptRows(filtered);
}

window.openDuplicateReceipt = function (index) {
  const rec = visibleHistoryRecords[index];
  if (!rec) return;

  const sys = JSON.parse(localStorage.getItem("sawasaSystemSettings") || "{}");
  const headerBlock = sys.districtName
    ? `<div style="margin-bottom:0.65rem;padding-bottom:0.5rem;border-bottom:1px dashed #cbd5e1;font-size:0.82rem;">
         <strong>${sys.districtName}</strong>${sys.tinHeader ? ` · ${sys.tinHeader}` : ""}<br />
         ${sys.officeAddress || ""}${sys.contactNumber ? ` · ${sys.contactNumber}` : ""}
       </div>`
    : "";

  const modalBody = document.getElementById("receiptModalBody");
  modalBody.innerHTML = `
    ${headerBlock}
    <div class="receipt-row"><span>OR Number:</span><strong>${rec.orNumber}</strong></div>
    <div class="receipt-row"><span>Customer:</span><strong>${rec.customerName}${rec.customerId ? ` (${rec.customerId})` : ""}</strong></div>
    <div class="receipt-row"><span>Payor:</span><span>${rec.payorName}</span></div>
    <div class="receipt-row"><span>Bills Covered:</span><span>${rec.billsLabel}</span></div>
    <div class="receipt-row"><span>Payment Method:</span><span>${rec.method}</span></div>
    <div class="receipt-row"><span>Payment Date:</span><span>${rec.paymentDateDisplay}</span></div>
    <div class="receipt-row"><span>Cashier:</span><span>${rec.cashier}</span></div>
    <div class="receipt-row"><span>Amount Paid:</span><strong>${formatPeso(rec.amountPaid)}</strong></div>
  `;

  document.getElementById("duplicateReceiptModal").classList.add("open");
};

document.addEventListener("DOMContentLoaded", () => {
  const dateInput = document.getElementById("collectionDateInput");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  loadHistoryRecords();

  document.getElementById("historySearchInput")?.addEventListener("input", renderHistoryView);
  document.getElementById("collectionDateInput")?.addEventListener("change", renderHistoryView);

  document.querySelectorAll("#historyTabs .history-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#historyTabs .history-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeHistoryTab = tab.dataset.tab;
      renderHistoryView();
    });
  });

  document.getElementById("closeReceiptModalBtn")?.addEventListener("click", () => {
    document.getElementById("duplicateReceiptModal").classList.remove("open");
  });
});