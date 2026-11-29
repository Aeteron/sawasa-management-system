const CUSTOMERS_KEY = "sawasaPaymentAccounts";
const RECEIPTS_KEY = "sawasaOfficialReceipts";

const defaultAccounts = [
  {
    id: "EMP-001",
    name: "Ako paba?",
    address: "J.C. Aquino Ave, Butuan City",
    classification: "Residential",
    status: "Active",
    bills: [
      {
        billNo: "BILL-2026-1101",
        period: "Oct 2026 - Nov 2026",
        usage: "18 m³",
        dueDate: "2026-12-10",
        status: "Unpaid",
        balance: 1414
      }
    ]
  },
  {
    id: "EMP-0012",
    name: "Sana ako nalang",
    address: "Montilla Blvd, Butuan City",
    classification: "Commercial",
    status: "Active",
    bills: [
      {
        billNo: "BILL-2026-1102",
        period: "Oct 2026 - Nov 2026",
        usage: "42 m³",
        dueDate: "2026-12-12",
        status: "Unpaid",
        balance: 5143
      }
    ]
  }
];

let selectedCustomerId = null;

function getAccounts() {
  const saved = localStorage.getItem(CUSTOMERS_KEY);
  if (!saved) {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(defaultAccounts));
    return structuredClone(defaultAccounts);
  }
  return JSON.parse(saved);
}

function saveAccounts(accounts) {
  localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(accounts));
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
  const unpaidBills = (customer.bills || []).filter((b) => b.status === "Unpaid" && b.balance > 0);
  const total = unpaidBills.reduce((sum, b) => sum + Number(b.balance), 0);
  return { unpaidBills, total };
}

function renderCustomerList() {
  const container = document.getElementById("customerRowsContainer");
  const searchVal = (document.getElementById("customerSearchInput")?.value || "").trim().toLowerCase();
  if (!container) return;

  const accounts = getAccounts();
  const filtered = accounts.filter((acc) => {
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
  const accounts = getAccounts();
  const customer = accounts.find((c) => c.id === customerId);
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

  // Default payment date to today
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

function handlePaymentSubmit(event) {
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

  const accounts = getAccounts();
  const customer = accounts.find((c) => c.id === selectedCustomerId);
  const paidBillNos = checkedBoxes.map((cb) => cb.dataset.billNo);

  customer.bills = customer.bills.map((bill) => {
    if (paidBillNos.includes(bill.billNo)) {
      return { ...bill, status: "Paid", balance: 0 };
    }
    return bill;
  });

  saveAccounts(accounts);

  const orNumber = `OR-${Date.now().toString().slice(-6)}`;
  const existingReceipts = JSON.parse(localStorage.getItem(RECEIPTS_KEY) || "[]");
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
  existingReceipts.unshift(receiptRecord);
  localStorage.setItem(RECEIPTS_KEY, JSON.stringify(existingReceipts));

  const { total: remainingBalance } = getUnpaidSummary(customer);
  document.getElementById("detailTotalBalance").textContent = formatPeso(remainingBalance);

  // Remove paid rows from table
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

  const banner = document.getElementById("receiptBanner");
  banner.innerHTML = `
    <strong>Official Receipt Issued: ${orNumber}</strong><br />
    Payor: ${payorName} · Paid: ${formatPesoExact(selectedTotal)} · Tendered: ${formatPesoExact(tendered)} · Change: ${formatPesoExact(change)} · Method: ${paymentMethod} (${paymentDate})
  `;
  banner.classList.add("visible");
}

document.addEventListener("DOMContentLoaded", () => {
  renderCustomerList();

  document.getElementById("customerSearchInput")?.addEventListener("input", renderCustomerList);
  document.getElementById("amountTendered")?.addEventListener("input", updatePaymentTotals);
  document.getElementById("paymentForm")?.addEventListener("submit", handlePaymentSubmit);

  document.getElementById("backToCustomersBtn")?.addEventListener("click", () => {
    document.getElementById("paymentDetailView").style.display = "none";
    document.getElementById("customerListView").style.display = "block";
    renderCustomerList();
  });
});