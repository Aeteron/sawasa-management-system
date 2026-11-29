const SETTINGS_STORAGE_KEY = "sawasaSystemSettings";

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

function loadSettings() {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY));
  if (!saved) return;

  fieldIds.forEach((id) => {
    const input = document.getElementById(id);
    if (input && saved[id] !== undefined) {
      input.value = saved[id];
    }
  });
}

function saveSettings(event) {
  event.preventDefault();

  const settingsData = {};
  fieldIds.forEach((id) => {
    const input = document.getElementById(id);
    settingsData[id] = input ? input.value.trim() : "";
  });

  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsData));

  const statusEl = document.getElementById("saveStatusMsg");
  if (statusEl) {
    statusEl.textContent = "Configuration saved!";
    setTimeout(() => {
      statusEl.textContent = "";
    }, 3000);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadSettings();
  const form = document.getElementById("systemSettingsForm");
  if (form) {
    form.addEventListener("submit", saveSettings);
  }
});