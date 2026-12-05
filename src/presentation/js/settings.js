const SETTINGS_STORAGE_KEY = "sawasaSystemSettings";
const SETTINGS_API_URL = "http://localhost:5500/api/settings";

const fieldIds = [
  "districtName",
  "tinHeader",
  "officeAddress",
  "contactNumber",
  "officialEmail",
  "currencySymbol",
  "minAllowance",
  "resMinCharge",
  "resExcessRate",
  "comMinCharge",
  "comExcessRate",
  "instMinCharge",
  "instExcessRate"
];

function fromDbSettings(row) {
  return {
    districtName: row.district_name ?? "",
    tinHeader: row.tin_header ?? "",
    officeAddress: row.office_address ?? "",
    contactNumber: row.contact_number ?? "",
    officialEmail: row.official_email ?? "",
    currencySymbol: row.currency_symbol ?? "₱",
    minAllowance: row.min_allowance ?? 10,
    resMinCharge: row.res_min_charge ?? 220,
    resExcessRate: row.res_excess_rate ?? 28,
    comMinCharge: row.com_min_charge ?? 440,
    comExcessRate: row.com_excess_rate ?? 45,
    instMinCharge: row.inst_min_charge ?? 350,
    instExcessRate: row.inst_excess_rate ?? 35
  };
}

function toDbSettingsPayload(data) {
  return {
    district_name: data.districtName,
    tin_header: data.tinHeader,
    office_address: data.officeAddress,
    contact_number: data.contactNumber,
    official_email: data.officialEmail,
    currency_symbol: data.currencySymbol || "₱",
    min_allowance: Number(data.minAllowance || 10),
    res_min_charge: Number(data.resMinCharge || 220),
    res_excess_rate: Number(data.resExcessRate || 28),
    com_min_charge: Number(data.comMinCharge || 440),
    com_excess_rate: Number(data.comExcessRate || 45),
    inst_min_charge: Number(data.instMinCharge || 350),
    inst_excess_rate: Number(data.instExcessRate || 35)
  };
}

function populateForm(data) {
  if (!data) return;
  fieldIds.forEach((id) => {
    const input = document.getElementById(id);
    if (input && data[id] !== undefined) {
      input.value = data[id];
    }
  });
}

async function loadSettings() {
  try {
    const res = await fetch(SETTINGS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const row = await res.json();
    const normalized = fromDbSettings(row);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    populateForm(normalized);
  } catch (err) {
    console.warn("Settings API offline, using localStorage cache:", err.message);
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "null");
    populateForm(saved);
  }
}

async function saveSettings(event) {
  event.preventDefault();

  const settingsData = {};
  fieldIds.forEach((id) => {
    const input = document.getElementById(id);
    settingsData[id] = input ? input.value.trim() : "";
  });

  const statusEl = document.getElementById("saveStatusMsg");

  try {
    const res = await fetch(SETTINGS_API_URL, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toDbSettingsPayload(settingsData))
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const savedRow = await res.json();
    const normalized = fromDbSettings(savedRow);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    populateForm(normalized);

    if (statusEl) {
      statusEl.textContent = "Configuration saved to PostgreSQL!";
      setTimeout(() => { statusEl.textContent = ""; }, 3000);
    }
  } catch (err) {
    console.warn("Settings save API error, saving locally:", err.message);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsData));
    if (statusEl) {
      statusEl.textContent = "Saved locally (server offline).";
      setTimeout(() => { statusEl.textContent = ""; }, 3000);
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  const form = document.getElementById("systemSettingsForm");
  if (form) {
    form.addEventListener("submit", saveSettings);
  }
});