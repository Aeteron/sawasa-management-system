const HISTORY_RECEIPTS_KEY = "sawasaOfficialReceipts";

const sampleHistoryRecords = [
  {
    orNumber: "EMP-001",
    customerId: "EMP-001",
    customerName: "Ako paba?",
    payorName: "Ako paba?",
    paidBills: ["BILL-2026-1001"],
    billsLabel: "BILL-2026-1001",
    method: "Cash",
    paymentDate: new Date().toISOString().split("T")[0],
    cashier: "Elena Navarro",
    amountPaid: 1414,
    unpaidBillsCount: 1,
    isPartial: false
  },
  {
    orNumber: "EMP-0012",
    customerId: "EMP-0012",
    customerName: "Sana ako nalang",
    payorName: "Sana ako nalang",
    paidBills: ["BILL-2026-1002"],
    billsLabel: "BILL-2026-1002",
    method: "Cash",
    paymentDate: new Date().toISOString().split("T")[0],
    cashier: "Elena Navarro",
    amountPaid: 5143,
    unpaidBillsCount: 1,
    isPartial: true
  }
];

let activeHistoryTab = "receipt-search";
let allHistoryRecords = [];

function loadHistoryRecords() {
  const savedReceipts = JSON.parse(localStorage.getItem(HISTORY_RECEIPTS_KEY) || "[]");
  const savedUser = JSON.parse(localStorage.getItem("sawasaUser") || "null");
  const currentCashier = savedUser?.username || "Elena Navarro";

  const normalizedSaved = savedReceipts.map((r) => ({
    orNumber: r.orNumber,
    customerId: r.customerId,
    customerName: r.customerName,
    payorName: r.payorName || r.customerName,
    paidBills: r.paidBills || [],
    billsLabel: Array.isArray(r.paidBills) && r.paidBills.length ? r.paidBills.join(", ") : "—",
    method: r.paymentMethod || "Cash",
    paymentDate: r.paymentDate || new Date().toISOString().split("T")[0],
    cashier: currentCashier,
    amountPaid: Number(r.amountPaid || 0),
    amountTendered: r.amountTendered,
    change: r.change,
    unpaidBillsCount: 1,
    isPartial: false
  }));

  allHistoryRecords = [...normalizedSaved, ...sampleHistoryRecords];
}

function formatNumberDisplay(val) {
  return Number(val || 0).toLocaleString("en-PH");
}

function renderHistoryTable() {
  const tbody = document.getElementById("historyTableBody");
  const query = (document.getElementById("historySearchInput")?.value || "").trim().toLowerCase();
  const todayStr = new Date().toISOString().split("T")[0];
  if (!tbody) return;

  const filtered = allHistoryRecords.filter((item) => {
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

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--muted); padding: 1.5rem;">
          No payment history records match the current filter.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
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
  const rec = allHistoryRecords[index];
  if (!rec) return;

  const modalBody = document.getElementById("receiptModalBody");
  modalBody.innerHTML = `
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
  renderHistoryTable();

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