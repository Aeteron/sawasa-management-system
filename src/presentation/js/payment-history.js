const HISTORY_RECEIPTS_KEY = "sawasaOfficialReceipts";
const RECEIPTS_API_URL = "http://localhost:5500/api/payments/receipts";

let activeHistoryTab = "receipt-search";
let allHistoryRecords = [];
let visibleHistoryRecords = [];

function normalizeReceiptRecord(r, fallbackCashier = "Cashier") {
  const paidBills = Array.isArray(r.paidBills)
    ? r.paidBills
    : Array.isArray(r.paid_bills)
      ? r.paid_bills
      : [];

  return {
    orNumber: r.orNumber || r.or_number || "",
    customerId: r.customerId || r.account_id || "",
    customerName: r.customerName || r.customer_name || "",
    payorName: r.payorName || r.payor_name || r.customerName || r.customer_name || "",
    paidBills,
    billsLabel: paidBills.length ? paidBills.join(", ") : "—",
    method: r.method || r.paymentMethod || r.payment_method || "Cash",
    paymentDate: r.paymentDate || r.payment_date || new Date().toISOString().split("T")[0],
    cashier: r.cashier || fallbackCashier,
    amountPaid: Number(r.amountPaid ?? r.amount_paid ?? 0),
    amountTendered: r.amountTendered ?? r.amount_tendered,
    change: r.change ?? r.change_amount,
    unpaidBillsCount: Number(r.unpaidBillsCount ?? 1),
    isPartial: Boolean(r.isPartial ?? r.is_partial ?? false)
  };
}

function getLocalHistoryRecords(currentCashier) {
  const savedReceipts = JSON.parse(localStorage.getItem(HISTORY_RECEIPTS_KEY) || "[]");
  return savedReceipts.map((r) => normalizeReceiptRecord(r, currentCashier));
}

async function loadHistoryRecords() {
  const savedUser = JSON.parse(localStorage.getItem("sawasaUser") || "null");
  const currentCashier = savedUser?.name || savedUser?.username || "Cashier";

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

  renderHistoryTable();
}

function formatNumberDisplay(val) {
  return Number(val || 0).toLocaleString("en-PH");
}

function renderHistoryTable() {
  const tbody = document.getElementById("historyTableBody");
  const query = (document.getElementById("historySearchInput")?.value || "").trim().toLowerCase();
  const todayStr = new Date().toISOString().split("T")[0];
  if (!tbody) return;

  visibleHistoryRecords = allHistoryRecords.filter((item) => {
    const matchesTab =
      activeHistoryTab === "receipt-search" ||
      (activeHistoryTab === "today-collections" && item.paymentDate === todayStr) ||
      (activeHistoryTab === "partial-payment" && Boolean(item.isPartial));

    const matchesSearch =
      !query ||
      String(item.orNumber).toLowerCase().includes(query) ||
      String(item.customerName).toLowerCase().includes(query) ||
      String(item.billsLabel).toLowerCase().includes(query) ||
      String(item.method).toLowerCase().includes(query) ||
      String(item.cashier).toLowerCase().includes(query);

    return matchesTab && matchesSearch;
  });

  if (visibleHistoryRecords.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No payment history records match the current filter.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = visibleHistoryRecords
    .map((rec, index) => {
      const unpaidText =
        rec.unpaidBillsCount === 1 ? "1 unpaid bill" : `${rec.unpaidBillsCount} unpaid bills`;

      return `
        <tr>
          <td>${rec.orNumber}</td>
          <td>${rec.customerName}</td>
          <td>${rec.billsLabel}</td>
          <td>${rec.method}</td>
          <td>${rec.paymentDate}</td>
          <td>${rec.cashier}</td>
          <td class="amount-cell">
            <div class="amount-main">${formatNumberDisplay(rec.amountPaid)}</div>
            <div class="amount-sub">${unpaidText}</div>
          </td>
          <td style="text-align: right;">
            <button type="button" class="btn-duplicate" onclick="openDuplicateReceipt(${index})">
              <span>🖨️</span>
              <span>Duplicate Receipt</span>
            </button>
          </td>
        </tr>
      `;
    })
    .join("");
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
    <div class="receipt-row"><span>Customer:</span><strong>${rec.customerName}</strong></div>
    <div class="receipt-row"><span>Payor:</span><span>${rec.payorName}</span></div>
    <div class="receipt-row"><span>Bills Covered:</span><span>${rec.billsLabel}</span></div>
    <div class="receipt-row"><span>Payment Method:</span><span>${rec.method}</span></div>
    <div class="receipt-row"><span>Payment Date:</span><span>${rec.paymentDate}</span></div>
    <div class="receipt-row"><span>Cashier:</span><span>${rec.cashier}</span></div>
    <div class="receipt-row"><span>Amount Paid:</span><strong>₱${Number(rec.amountPaid).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</strong></div>
  `;

  document.getElementById("duplicateReceiptModal").classList.add("open");
};

document.addEventListener("DOMContentLoaded", () => {
  loadHistoryRecords();

  document.getElementById("historySearchInput")?.addEventListener("input", renderHistoryTable);

  document.querySelectorAll("#historyTabs .history-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll("#historyTabs .history-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeHistoryTab = tab.dataset.tab;
      renderHistoryTable();
    });
  });

  document.getElementById("closeReceiptModalBtn")?.addEventListener("click", () => {
    document.getElementById("duplicateReceiptModal").classList.remove("open");
  });
});