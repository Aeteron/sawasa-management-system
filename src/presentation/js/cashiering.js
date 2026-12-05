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
  document.getElementById("amountTendered").value = "";
  document.getElementById("paymentMethod").value = "";
  document.getElementById("checkRefNo").value = "";
  document.getElementById("paymentRemarks").value = "";

  document.querySelectorAll(".bill-checkbox").forEach((cb) => {
    cb.addEventListener("change", updatePaymentTotals);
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

function updatePaymentTotals() {
  const selectedTotal = getSelectedTotal();
  const tendered = Number(document.getElementById("amountTendered")?.value || 0);
  const change = tendered > selectedTotal ? tendered - selectedTotal : 0;

  document.getElementById("selectedTotalDisplay").textContent = formatPesoExact(selectedTotal);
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
  const tendered = Number(document.getElementById("amountTendered").value || 0);
  if (tendered < selectedTotal) {
    alert("Amount tendered must be at least equal to the selected total.");
    return;
  }

  const payorName = document.getElementById("payorName").value.trim();
  const paymentDate = document.getElementById("paymentDate").value;
  const paymentMethod = document.getElementById("paymentMethod").value;
  const checkRefNo = document.getElementById("checkRefNo").value.trim();
  const remarks = document.getElementById("paymentRemarks").value.trim();
  const change = tendered - selectedTotal;

  const customer = currentAccounts.find((c) => c.id === selectedCustomerId);
  if (!customer) return;

  const paidBillNos = checkedBoxes.map((cb) => cb.dataset.billNo);
  const orNumber = `OR-${Date.now().toString().slice(-6)}`;

  const receiptRecord = {
    orNumber,
    customerId: customer.id,
    customerName: customer.name,
    payorName,
    paidBills: paidBillNos,
    amountPaid: selectedTotal,
    amountTendered: tendered,
    change,
    paymentDate,
    paymentMethod,
    checkRefNo,
    remarks
  };

  try {
    await processPaymentApi({
      or_number: orNumber,
      account_id: customer.id,
      customer_name: customer.name,
      payor_name: payorName,
      paid_bills: paidBillNos,
      amount_paid: selectedTotal,
      amount_tendered: tendered,
      change_amount: change,
      payment_date: paymentDate,
      payment_method: paymentMethod,
      check_ref_no: checkRefNo,
      remarks
    });
  } catch (err) {
    console.warn("Payment process API error, saving locally:", err.message);
  }

  customer.bills = (customer.bills || []).map((bill) => {
    if (paidBillNos.includes(bill.billNo)) {
      return { ...bill, status: "Paid", balance: 0 };
    }
    return bill;
  });

  saveLocalAccounts(currentAccounts);

  const existingReceipts = JSON.parse(localStorage.getItem(RECEIPTS_KEY) || "[]");
  existingReceipts.unshift(receiptRecord);
  localStorage.setItem(RECEIPTS_KEY, JSON.stringify(existingReceipts));

  const { total: remainingBalance } = getUnpaidSummary(customer);
  document.getElementById("detailTotalBalance").textContent = formatPeso(remainingBalance);

  checkedBoxes.forEach((cb) => cb.closest("tr")?.remove());
  if (document.querySelectorAll("#billsTableBody tr").length === 0) {
    document.getElementById("billsTableBody").innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">
          All selected bills have been paid.
        </td>
      </tr>
    `;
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
    <strong>Official Receipt Issued: ${orNumber}</strong><br />
    Payor: ${payorName} · Paid: ${formatPesoExact(selectedTotal)} · Tendered: ${formatPesoExact(tendered)} · Change: ${formatPesoExact(change)} · Method: ${paymentMethod} (${paymentDate})
  `;
  banner.classList.add("visible");

  
}

document.addEventListener("DOMContentLoaded", () => {
  loadAccounts();

  document.getElementById("customerSearchInput")?.addEventListener("input", renderCustomerList);
  document.getElementById("amountTendered")?.addEventListener("input", updatePaymentTotals);
  document.getElementById("paymentForm")?.addEventListener("submit", handlePaymentSubmit);

  document.getElementById("backToCustomersBtn")?.addEventListener("click", () => {
    document.getElementById("paymentDetailView").style.display = "none";
    document.getElementById("customerListView").style.display = "block";
    renderCustomerList();
  });
});