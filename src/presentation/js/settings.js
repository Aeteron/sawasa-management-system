const SETTINGS_STORAGE_KEY = "sawasaSystemSettings";
const SETTINGS_API_URL = "http://localhost:5500/api/settings";
const ZONES_STORAGE_KEY = "sawasaSystemZones";
const ZONES_API_URL = "http://localhost:5500/api/zones";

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
  "instExcessRate",
  "activeBillingPeriod",
  "dueDateWindow",
  "gracePeriod",
  "latePenaltyPct",
  "reconnectionFee",
  "newConnectionFee",
  "highConsumptionThreshold"
];

let currentZones = [];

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
    instExcessRate: row.inst_excess_rate ?? 35,
    activeBillingPeriod: row.active_billing_period ?? "2026-12",
    dueDateWindow: row.due_date_window ?? 15,
    gracePeriod: row.grace_period ?? 5,
    latePenaltyPct: row.late_penalty_pct ?? 10,
    reconnectionFee: row.reconnection_fee ?? 500,
    newConnectionFee: row.new_connection_fee ?? 2500,
    highConsumptionThreshold: row.high_consumption_threshold ?? 50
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
    inst_excess_rate: Number(data.instExcessRate || 35),
    active_billing_period: data.activeBillingPeriod || "2026-12",
    due_date_window: Number(data.dueDateWindow ?? 15),
    grace_period: Number(data.gracePeriod ?? 5),
    late_penalty_pct: Number(data.latePenaltyPct ?? 10),
    reconnection_fee: Number(data.reconnectionFee ?? 500),
    new_connection_fee: Number(data.newConnectionFee ?? 2500),
    high_consumption_threshold: Number(data.highConsumptionThreshold ?? 50)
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

function renderZonesTable() {
  const tbody = document.getElementById("zonesTableBody");
  if (!tbody) return;

  if (!currentZones.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="3" style="text-align: center; color: var(--muted); padding: 1rem;">
          No zones configured yet. Add a zone above.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = currentZones
    .map(
      (z, idx) => `
        <tr>
          <td><strong>${z.zone_name}</strong></td>
          <td>${z.description || "—"}</td>
          <td>
            <div style="display:flex;gap:0.4rem;">
              <button type="button" class="btn-zone-sm" onclick="editZoneItem(${idx})">Edit / Rename</button>
              <button type="button" class="btn-zone-sm btn-zone-del" onclick="deleteZoneItem(${idx})">Delete</button>
            </div>
          </td>
        </tr>
      `
    )
    .join("");
}

async function loadZones() {
  try {
    const res = await fetch(ZONES_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    currentZones = await res.json();
    localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(currentZones));
  } catch (err) {
    console.warn("Zones API offline, using localStorage cache:", err.message);
    currentZones = JSON.parse(localStorage.getItem(ZONES_STORAGE_KEY) || "[]");
  }
  renderZonesTable();
}

function closeEditZoneModal() {
  document.getElementById("editZoneModal")?.classList.remove("open");
}

window.editZoneItem = function (index) {
  const zone = currentZones[index];
  if (!zone) return;

  document.getElementById("editZoneIndex").value = index;
  document.getElementById("editZoneNameInput").value = zone.zone_name || "";
  document.getElementById("editZoneDescInput").value = zone.description || "";
  document.getElementById("editZoneModal").classList.add("open");
  document.getElementById("editZoneNameInput")?.focus();
};

window.updateZoneItem = async function () {
  const index = Number(document.getElementById("editZoneIndex")?.value);
  const zone = currentZones[index];
  if (!zone) return;

  const cleanName = (document.getElementById("editZoneNameInput")?.value || "").trim();
  const cleanDesc = (document.getElementById("editZoneDescInput")?.value || "").trim();

  if (!cleanName) {
    alert("Please enter a zone name.");
    return;
  }

  try {
    if (zone.id) {
      const res = await fetch(`${ZONES_API_URL}/${zone.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zone_name: cleanName, description: cleanDesc })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      currentZones[index] = await res.json();
    } else {
      currentZones[index] = { ...zone, zone_name: cleanName, description: cleanDesc };
    }
  } catch (err) {
    console.warn("Zone update API error, saving locally:", err.message);
    currentZones[index] = { ...zone, zone_name: cleanName, description: cleanDesc };
  }

  localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(currentZones));
  closeEditZoneModal();
  renderZonesTable();
};

window.deleteZoneItem = async function (index) {
  const zone = currentZones[index];
  if (!zone) return;
  if (!confirm(`Delete zone "${zone.zone_name}"?`)) return;

  try {
    if (zone.id) {
      const res = await fetch(`${ZONES_API_URL}/${zone.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn("Zone delete API error, removing locally:", err.message);
  }

  currentZones.splice(index, 1);
  localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(currentZones));
  renderZonesTable();
};

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  loadZones();

  const form = document.getElementById("systemSettingsForm");
  if (form) {
    form.addEventListener("submit", saveSettings);
  }

  document.getElementById("closeEditZoneModalBtn")?.addEventListener("click", closeEditZoneModal);
  document.getElementById("cancelEditZoneBtn")?.addEventListener("click", closeEditZoneModal);
  document.getElementById("editZoneModal")?.addEventListener("click", (e) => {
    if (e.target.id === "editZoneModal") closeEditZoneModal();
  });

  document.getElementById("editZoneForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await window.updateZoneItem();
  });

  document.getElementById("addZoneBtn")?.addEventListener("click", async () => {
    const nameInput = document.getElementById("newZoneNameInput");
    const descInput = document.getElementById("newZoneDescInput");
    const zoneName = (nameInput?.value || "").trim();
    const description = (descInput?.value || "").trim();

    if (!zoneName) {
      alert("Please enter a zone name.");
      return;
    }

    try {
      const res = await fetch(ZONES_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zone_name: zoneName, description })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const created = await res.json();
      currentZones.push(created);
    } catch (err) {
      console.warn("Zone add API error, saving locally:", err.message);
      currentZones.push({ id: Date.now(), zone_name: zoneName, description });
    }

    localStorage.setItem(ZONES_STORAGE_KEY, JSON.stringify(currentZones));
    if (nameInput) nameInput.value = "";
    if (descInput) descInput.value = "";
    renderZonesTable();
  });
});