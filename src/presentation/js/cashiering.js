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
  return `₱${Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function getUnpaidSummary(customer) {
  const unpaidBills = (customer.bills || []).filter((b) => b.status === "Unpaid" && Number(b.balance) > 0);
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
      acc.id.toLowerCase().includes(searchVal) ||
      acc.name.toLowerCase().includes(searchVal)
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

  const tbody = document.getElementById("billsTableBody");
  if (unpaidBills.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">
          No outstanding billing statements for this account.
        </td>
      </tr>
    `;
  } else {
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
                ${idx === 0 ? "checked" : ""}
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
  }

  const dateInput = document.getElementById("paymentDate");
  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().split("T")[0];
  }

  document.getElementById("payorName").value = "";
  const initialSelected = getSelectedTotal();
  const amtInput = document.getElementById("paymentAmount");
  if (amtInput) {
    amtInput.value = initialSelected > 0 ? initialSelected.toFixed(2) : "";
    amtInput.dataset.autoSynced = "true";
  }
  document.getElementById("amountTendered").value = "";
  document.getElementById("paymentMethod").value = "";
  document.getElementById("checkRefNo").value = "";
  document.getElementById("paymentRemarks").value = "";

  document.querySelectorAll(".bill-checkbox").forEach((cb) => {
    cb.addEventListener("change", () => {
      const amtEl = document.getElementById("paymentAmount");
      if (amtEl && amtEl.dataset.autoSynced !== "false") {
        const nextTotal = getSelectedTotal();
        amtEl.value = nextTotal > 0 ? nextTotal.toFixed(2) : "";
      }
      updatePaymentTotals();
    });
  });

  updatePaymentTotals();
};

function getSelectedTotal() {
  let sum = 0;
  document.querySelectorAll(".bill-checkbox:checked").forEach((cb) => {
    sum += Number(cb.dataset.balance || 0);
  });
  return sum;
}

function getEffectivePaymentAmount() {
  const selectedTotal = getSelectedTotal();
  const rawInput = document.getElementById("paymentAmount")?.value;
  if (rawInput === "" || rawInput === undefined || rawInput === null) {
    return selectedTotal;
  }
  return Math.max(0, Number(rawInput || 0));
}

function updatePaymentTotals() {
  const selectedTotal = getSelectedTotal();
  const paymentAmount = getEffectivePaymentAmount();
  const tendered = Number(document.getElementById("amountTendered")?.value || 0);
  const change = tendered > paymentAmount ? tendered - paymentAmount : 0;
  const remainingOnSelected = Math.max(0, selectedTotal - paymentAmount);

  document.getElementById("selectedTotalDisplay").textContent = formatPesoExact(selectedTotal);
  const remEl = document.getElementById("remainingAfterDisplay");
  if (remEl) remEl.textContent = formatPesoExact(remainingOnSelected);
  document.getElementById("changeDisplay").textContent = formatPesoExact(change);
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
  const amountToPay = getEffectivePaymentAmount();
  const tendered = Number(document.getElementById("amountTendered").value || 0);

  if (amountToPay <= 0) {
    alert("Please enter a payment amount greater than ₱0.00.");
    return;
  }
  if (amountToPay > selectedTotal + 0.009) {
    alert(`Payment amount (${formatPesoExact(amountToPay)}) cannot exceed selected bills total (${formatPesoExact(selectedTotal)}).`);
    return;
  }
  if (tendered < amountToPay) {
    alert("Amount tendered must be at least equal to the payment amount.");
    return;
  }

  const payorName = document.getElementById("payorName").value.trim();
  const paymentDate = document.getElementById("paymentDate").value;
  const paymentMethod = document.getElementById("paymentMethod").value;
  const checkRefNo = document.getElementById("checkRefNo").value.trim();
  const remarks = document.getElementById("paymentRemarks").value.trim();
  const change = tendered - amountToPay;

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
    remarks: finalRemarks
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
      const nextBal = Math.max(0, Number((Number(bill.balance || 0) - allocLookup.get(bill.billNo)).toFixed(2)));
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

  const tbody = document.getElementById("billsTableBody");
  if (unpaidBills.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">
          All bills for this account have been paid.
        </td>
      </tr>
    `;
  } else {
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
                ${idx === 0 ? "checked" : ""}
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

    document.querySelectorAll(".bill-checkbox").forEach((cb) => {
      cb.addEventListener("change", updatePaymentTotals);
    });
  }

  const amtEl = document.getElementById("paymentAmount");
  if (amtEl) {
    const nextSel = getSelectedTotal();
    amtEl.value = nextSel > 0 ? nextSel.toFixed(2) : "";
    amtEl.dataset.autoSynced = "true";
  }
  updatePaymentTotals();

  const sys = JSON.parse(localStorage.getItem("sawasaSystemSettings") || "{}");
  const headerBlock = sys.districtName
    ? `<div style="margin-bottom:0.5rem;padding-bottom:0.5rem;border-bottom:1px dashed #cbd5e1;font-size:0.82rem;">
         <strong>${sys.districtName}</strong>${sys.tinHeader ? ` · ${sys.tinHeader}` : ""}<br />
         ${sys.officeAddress || ""}${sys.contactNumber ? ` · ${sys.contactNumber}` : ""}
       </div>`
    : "";

  const banner = document.getElementById("receiptBanner");
  banner.innerHTML = `
    ${headerBlock}
    <strong>Official Receipt Issued: ${orNumber}</strong> ${isPartial ? "(Partial Payment)" : ""}<br />
    Payor: ${payorName} · Paid: ${formatPesoExact(amountToPay)} · Tendered: ${formatPesoExact(tendered)} · Change: ${formatPesoExact(change)} · Method: ${paymentMethod} (${paymentDate})
  `;
  banner.classList.add("visible");
}

document.addEventListener("DOMContentLoaded", () => {
  loadAccounts();

  document.getElementById("customerSearchInput")?.addEventListener("input", renderCustomerList);
  document.getElementById("paymentAmount")?.addEventListener("input", (e) => {
    e.target.dataset.autoSynced = "false";
    updatePaymentTotals();
  });
  document.getElementById("amountTendered")?.addEventListener("input", updatePaymentTotals);
  document.getElementById("paymentForm")?.addEventListener("submit", handlePaymentSubmit);

  document.getElementById("backToCustomersBtn")?.addEventListener("click", () => {
    document.getElementById("paymentDetailView").style.display = "none";
    document.getElementById("customerListView").style.display = "block";
    renderCustomerList();
  });
});