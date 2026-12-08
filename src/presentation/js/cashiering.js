const CUSTOMERS_KEY = "sawasaPaymentAccounts";
const RECEIPTS_KEY = "sawasaOfficialReceipts";
const PAYMENTS_API_BASE = "http://localhost:5500/api/payments";

let selectedCustomerId = null;
let currentAccounts = [];

function saveLocalAccounts(accounts) {
  localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(accounts));
}

function getLocalAccounts() {
  const saved = localStorage.getItem(CUSTOMERS_KEY);
  return saved ? JSON.parse(saved) : [];
}

async function loadAccounts() {
  try {
    const res = await fetch(`${PAYMENTS_API_BASE}/accounts`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    currentAccounts = await res.json();
    saveLocalAccounts(currentAccounts);
  } catch (err) {
    console.warn("Payments API offline, using localStorage cache:", err.message);
    currentAccounts = getLocalAccounts();
  }
  renderCustomerList();
}

async function processPaymentApi(payload) {
  const res = await fetch(`${PAYMENTS_API_BASE}/process`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function formatPeso(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
}

function formatPesoExact(amount) {
  const clean = Number(amount || 0);
  return `₱${(Math.abs(clean) < 0.005 ? 0 : clean).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getUnpaidSummary(customer) {
  const unpaidBills = (customer.bills || []).filter(
    (b) => b.status === "Unpaid" && Number(b.balance) > 0
  );
  const total = unpaidBills.reduce((sum, b) => sum + Number(b.balance), 0);
  return { unpaidBills, total };
}

function renderCustomerList() {
  const container = document.getElementById("customerRowsContainer");
  const searchVal = (document.getElementById("customerSearchInput")?.value || "").trim().toLowerCase();
  if (!container) return;

  const filtered = currentAccounts.filter((acc) => {
    return (
      !searchVal ||
      String(acc.id).toLowerCase().includes(searchVal) ||
      String(acc.name).toLowerCase().includes(searchVal)
    );
  });

  if (filtered.length === 0) {
    container.innerHTML = `<p style="color: var(--muted); padding: 1rem 0;">No matching customer accounts found.</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((acc) => {
      const { unpaidBills, total } = getUnpaidSummary(acc);
      const countText =
        unpaidBills.length === 1 ? "1 unpaid bill" : `${unpaidBills.length} unpaid bills`;

      return `
        <div class="customer-row">
          <div class="customer-main">
            <span class="customer-id">${acc.id}</span>
            <span class="customer-name">${acc.name}</span>
          </div>
          <div class="customer-right">
            <div class="unpaid-summary">
              <div class="unpaid-amount">${total > 0 ? total.toLocaleString("en-PH") : "0"}</div>
              <div class="unpaid-count">${total > 0 ? countText : "No unpaid bills"}</div>
            </div>
            <button type="button" class="btn-pay" onclick="openPaymentScreen('${acc.id}')">
              <span>💳</span>
              <span>Payment</span>
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

function syncTenderedFromPayment(force = false) {
  const amtEl = document.getElementById("paymentAmount");
  const tenderedEl = document.getElementById("amountTendered");
  if (!amtEl || !tenderedEl) return;

  if (!force && tenderedEl.dataset.manualOverride === "true") {
    return;
  }

  const currentAmt = getEffectivePaymentAmount();
  tenderedEl.value = currentAmt > 0 ? currentAmt.toFixed(2) : "";
  tenderedEl.dataset.manualOverride = "false";
}

function bindBillSelectionEvents() {
  const amtEl = document.getElementById("paymentAmount");
  const tenderedEl = document.getElementById("amountTendered");

  document.querySelectorAll(".bill-checkbox").forEach((cb) => {
    cb.addEventListener("change", () => {
      const nextTotal = getSelectedTotal();
      if (amtEl) {
        amtEl.value = nextTotal > 0 ? nextTotal.toFixed(2) : "";
        amtEl.dataset.autoSynced = "true";
      }
      if (tenderedEl) {
        tenderedEl.dataset.manualOverride = "false";
      }
      syncTenderedFromPayment(true);
      updatePaymentTotals();
    });
  });

  document.querySelectorAll("#billsTableBody tr").forEach((row) => {
    const cb = row.querySelector(".bill-checkbox");
    if (!cb) return;
    row.style.cursor = "pointer";
    row.addEventListener("click", (e) => {
      if (e.target === cb) return;
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event("change"));
    });
  });
}


function renderUnpaidBillsTable(unpaidBills, autoCheckFirst = true) {
  const tbody = document.getElementById("billsTableBody");
  if (!tbody) return;

  if (unpaidBills.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">
          No outstanding billing statements for this account.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = unpaidBills
    .map(
      (bill, idx) => `
        <tr>
          <td>
            <input
              type="checkbox"
              class="bill-checkbox"
              data-bill-no="${bill.billNo}"
              data-balance="${bill.balance}"
              ${autoCheckFirst && idx === 0 ? "checked" : ""}
            />
          </td>
          <td>${bill.billNo}</td>
          <td>${bill.period}</td>
          <td>${bill.usage}</td>
          <td>${bill.dueDate}</td>
          <td><span class="badge unpaid">${bill.status}</span></td>
          <td>${formatPeso(bill.balance)}</td>
        </tr>
      `
    )
    .join("");

  bindBillSelectionEvents();
}

window.openPaymentScreen = function (customerId) {
  selectedCustomerId = customerId;
  const customer = currentAccounts.find((c) => c.id === customerId);
  if (!customer) return;

  document.getElementById("customerListView").style.display = "none";
  document.getElementById("paymentDetailView").style.display = "block";
  document.getElementById("receiptBanner").classList.remove("visible");

  document.getElementById("detailCustomerName").textContent = customer.name;
  document.getElementById("detailCustomerStatus").textContent = `✓ ${customer.status}`;
  document.getElementById("detailCustomerId").textContent = `Customer ID: ${customer.id}`;
  document.getElementById("detailCustomerAddress").textContent = `Address: ${customer.address}`;
  document.getElementById("detailCustomerClass").textContent = `Classification: ${customer.classification}`;

  const { unpaidBills, total } = getUnpaidSummary(customer);
  document.getElementById("detailTotalBalance").textContent = formatPeso(total);

  renderUnpaidBillsTable(unpaidBills, true);

  const dateInput = document.getElementById("paymentDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split("T")[0];
  }

  document.getElementById("payorName").value = customer.name || "";
  const initialSelected = getSelectedTotal();
  const amtInput = document.getElementById("paymentAmount");
  if (amtInput) {
    amtInput.value = initialSelected > 0 ? initialSelected.toFixed(2) : "";
    amtInput.dataset.autoSynced = "true";
  }

  const tenderedInput = document.getElementById("amountTendered");
  if (tenderedInput) {
    tenderedInput.value = initialSelected > 0 ? initialSelected.toFixed(2) : "";
    tenderedInput.dataset.manualOverride = "false";
  }

  document.getElementById("paymentMethod").value = "Cash";
  document.getElementById("checkRefNo").value = "";
  document.getElementById("paymentRemarks").value = "";

  updatePaymentTotals();
};

function getSelectedTotal() {
  let sum = 0;
  document.querySelectorAll(".bill-checkbox:checked").forEach((cb) => {
    sum += Number(cb.dataset.balance || 0);
  });
  return Number(sum.toFixed(2));
}

function getEffectivePaymentAmount() {
  const selectedTotal = getSelectedTotal();
  const rawInput = document.getElementById("paymentAmount")?.value;
  if (rawInput === "" || rawInput === undefined || rawInput === null) {
    return selectedTotal;
  }
  const parsed = Number(rawInput);
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
}

function updatePaymentTotals() {
  const selectedTotal = getSelectedTotal();
  const paymentAmount = getEffectivePaymentAmount();
  const tenderedRaw = document.getElementById("amountTendered")?.value;
  const tendered = tenderedRaw === "" ? 0 : Math.max(0, Number(tenderedRaw || 0));
  const change = tendered > paymentAmount ? Number((tendered - paymentAmount).toFixed(2)) : 0;
  const remainingOnSelected = Math.max(0, Number((selectedTotal - paymentAmount).toFixed(2)));

  const selEl = document.getElementById("selectedTotalDisplay");
  const remEl = document.getElementById("remainingAfterDisplay");
  const chgEl = document.getElementById("changeDisplay");

  if (selEl) selEl.textContent = formatPesoExact(selectedTotal);
  if (remEl) remEl.textContent = formatPesoExact(remainingOnSelected);
  if (chgEl) chgEl.textContent = formatPesoExact(change);
}

function openIssuedReceiptModal(receiptRecord, isPartial) {
  const modal = document.getElementById("issuedReceiptModal");
  const body = document.getElementById("issuedReceiptBody");
  if (!modal || !body) return;

  const sys = JSON.parse(localStorage.getItem("sawasaSystemSettings") || "{}");
  const headerBlock = sys.districtName
    ? `<div style="margin-bottom:0.4rem;padding-bottom:0.45rem;border-bottom:1px dashed #cbd5e1;font-size:0.8rem;">
         <strong>${sys.districtName}</strong>${sys.tinHeader ? ` · ${sys.tinHeader}` : ""}<br />
         ${sys.officeAddress || ""}${sys.contactNumber ? ` · ${sys.contactNumber}` : ""}
       </div>`
    : "";

  const billsText = Array.isArray(receiptRecord.paidBills) && receiptRecord.paidBills.length
    ? receiptRecord.paidBills.join(", ")
    : "—";

  body.innerHTML = `
    ${headerBlock}
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>OR Number:</span><strong>${receiptRecord.orNumber}</strong></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Customer:</span><strong>${receiptRecord.customerName} (${receiptRecord.customerId})</strong></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Payor:</span><span>${receiptRecord.payorName}</span></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Bills Covered:</span><span>${billsText}</span></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Payment Date:</span><span>${receiptRecord.paymentDate}</span></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Method:</span><span>${receiptRecord.paymentMethod}${receiptRecord.checkRefNo ? ` · ${receiptRecord.checkRefNo}` : ""}</span></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Amount Paid:</span><strong>${formatPesoExact(receiptRecord.amountPaid)}${isPartial ? " (Partial)" : ""}</strong></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Amount Tendered:</span><span>${formatPesoExact(receiptRecord.amountTendered)}</span></div>
    <div style="display:flex;justify-content:space-between;gap:1rem;"><span>Change:</span><strong>${formatPesoExact(receiptRecord.change)}</strong></div>
  `;

  modal.style.display = "flex";
}

function closeIssuedReceiptModal() {
  const modal = document.getElementById("issuedReceiptModal");
  if (modal) modal.style.display = "none";
}

async function handlePaymentSubmit(event) {
  event.preventDefault();
  if (!selectedCustomerId) return;

  const checkedBoxes = [...document.querySelectorAll(".bill-checkbox:checked")];
  if (checkedBoxes.length === 0) {
    alert("Please check at least one bill under Pay.");
    return;
  }

  const selectedTotal = getSelectedTotal();
  const amountToPay = Number(getEffectivePaymentAmount().toFixed(2));
  const tendered = Number(Number(document.getElementById("amountTendered").value || 0).toFixed(2));

  if (amountToPay <= 0) {
    alert("Please enter a payment amount greater than ₱0.00.");
    return;
  }
  if (amountToPay > selectedTotal + 0.009) {
    alert(
      `Payment amount (${formatPesoExact(amountToPay)}) cannot exceed selected bills total (${formatPesoExact(selectedTotal)}).`
    );
    return;
  }
  if (tendered + 0.009 < amountToPay) {
    alert("Amount tendered must be at least equal to the payment amount.");
    return;
  }

  const payorName = document.getElementById("payorName").value.trim();
  const paymentDate = document.getElementById("paymentDate").value;
  const paymentMethod = document.getElementById("paymentMethod").value;
  const checkRefNo = document.getElementById("checkRefNo").value.trim();
  const remarks = document.getElementById("paymentRemarks").value.trim();
  const change = Math.max(0, Number((tendered - amountToPay).toFixed(2)));

  const customer = currentAccounts.find((c) => c.id === selectedCustomerId);
  if (!customer) return;

  const paidBillNos = checkedBoxes.map((cb) => cb.dataset.billNo);
  const orNumber = `OR-${Date.now().toString().slice(-6)}`;

  let remainingToAllocate = amountToPay;
  const billAllocations = checkedBoxes.map((cb) => {
    const billNo = cb.dataset.billNo;
    const bal = Number(cb.dataset.balance || 0);
    const applyAmount = Math.max(0, Math.min(bal, remainingToAllocate));
    remainingToAllocate = Number((remainingToAllocate - applyAmount).toFixed(2));
    return { billNo, applyAmount };
  });

  const isPartial = amountToPay < selectedTotal - 0.009;
  const finalRemarks = isPartial
    ? (remarks ? `${remarks} (Partial Payment)` : "Partial Payment")
    : remarks;

  const savedUser = JSON.parse(localStorage.getItem("sawasaUser") || "null");
  const cashierName = savedUser?.name || savedUser?.username || "Cashier";

  const receiptRecord = {
    orNumber,
    customerId: customer.id,
    customerName: customer.name,
    payorName,
    paidBills: paidBillNos,
    amountPaid: amountToPay,
    amountTendered: tendered,
    change,
    paymentDate,
    paymentMethod,
    checkRefNo,
    cashier: cashierName,
    remarks: finalRemarks,
    isPartial
  };

  try {
    await processPaymentApi({
      or_number: orNumber,
      account_id: customer.id,
      customer_name: customer.name,
      payor_name: payorName,
      paid_bills: paidBillNos,
      bill_allocations: billAllocations,
      amount_paid: amountToPay,
      amount_tendered: tendered,
      change_amount: change,
      payment_date: paymentDate,
      payment_method: paymentMethod,
      check_ref_no: checkRefNo,
      remarks: finalRemarks
    });
  } catch (err) {
    console.warn("Payment process API error, saving locally:", err.message);
  }

  const allocLookup = new Map(billAllocations.map((b) => [b.billNo, b.applyAmount]));
  customer.bills = (customer.bills || []).map((bill) => {
    if (allocLookup.has(bill.billNo)) {
      const nextBal = Math.max(
        0,
        Number((Number(bill.balance || 0) - allocLookup.get(bill.billNo)).toFixed(2))
      );
      return {
        ...bill,
        balance: nextBal,
        status: nextBal <= 0.009 ? "Paid" : "Unpaid"
      };
    }
    return bill;
  });

  saveLocalAccounts(currentAccounts);

  const existingReceipts = JSON.parse(localStorage.getItem(RECEIPTS_KEY) || "[]");
  existingReceipts.unshift(receiptRecord);
  localStorage.setItem(RECEIPTS_KEY, JSON.stringify(existingReceipts));

  const { unpaidBills, total: remainingBalance } = getUnpaidSummary(customer);
  document.getElementById("detailTotalBalance").textContent = formatPeso(remainingBalance);

  renderUnpaidBillsTable(unpaidBills, true);

  const amtEl = document.getElementById("paymentAmount");
  if (amtEl) {
    const nextSel = getSelectedTotal();
    amtEl.value = nextSel > 0 ? nextSel.toFixed(2) : "";
    amtEl.dataset.autoSynced = "true";
  }

  const tenderedEl = document.getElementById("amountTendered");
  if (tenderedEl) {
    tenderedEl.dataset.manualOverride = "false";
  }
  syncTenderedFromPayment(true);
  updatePaymentTotals();

  const banner = document.getElementById("receiptBanner");
  banner.innerHTML = `
    <strong>Official Receipt Issued: ${orNumber}</strong> ${isPartial ? "(Partial Payment)" : ""}<br />
    Payor: ${payorName} · Paid: ${formatPesoExact(amountToPay)} · Tendered: ${formatPesoExact(tendered)} · Change: ${formatPesoExact(change)} · Method: ${paymentMethod} (${paymentDate})
  `;
  banner.classList.add("visible");

  openIssuedReceiptModal(receiptRecord, isPartial);
}

document.addEventListener("DOMContentLoaded", () => {
  loadAccounts();

  document.getElementById("customerSearchInput")?.addEventListener("input", renderCustomerList);
  document.getElementById("paymentAmount")?.addEventListener("input", (e) => {
    e.target.dataset.autoSynced = "false";
    syncTenderedFromPayment(false);
    updatePaymentTotals();
  });
  document.getElementById("amountTendered")?.addEventListener("input", (e) => {
    e.target.dataset.manualOverride = "true";
    updatePaymentTotals();
  });
  document.getElementById("paymentForm")?.addEventListener("submit", handlePaymentSubmit);

  document.getElementById("closeIssuedReceiptBtn")?.addEventListener("click", closeIssuedReceiptModal);
  document.getElementById("printIssuedReceiptBtn")?.addEventListener("click", () => {
    window.print();
  });
  document.getElementById("issuedReceiptModal")?.addEventListener("click", (e) => {
    if (e.target.id === "issuedReceiptModal") closeIssuedReceiptModal();
  });

  document.getElementById("backToCustomersBtn")?.addEventListener("click", () => {
    document.getElementById("paymentDetailView").style.display = "none";
    document.getElementById("customerListView").style.display = "block";
    renderCustomerList();
  });
});