const settingsState = {
  settings: null,
  language: "en"
};

document.getElementById("driveProbeForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  if (window.top !== window || button.disabled) return;
  const id = document.getElementById("driveFileId").value.trim();
  if (!/^[\w-]{1,200}$/.test(id)) return;
  const result = document.getElementById("driveResult");
  result.textContent = "";
  button.disabled = true;
  let message = "driveDenied";
  try {
    const { token } = await chrome.identity.getAuthToken({ interactive: true });
    if (!token) throw new Error();
    message = "driveUnavailable";
    const response = await fetch("https://www.googleapis.com/drive/v3/files/" + id + "?alt=media", {
      headers: { Authorization: "Bearer " + token, Range: "bytes=0-63" },
      redirect: "error", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(20000)
    });
    if (response.status === 401) await chrome.identity.removeCachedAuthToken({ token });
    if (response.ok) {
      const marker = "BRNV synthetic sync probe v1";
      const reader = response.body.getReader();
      const expected = new TextEncoder().encode(marker);
      let offset = 0;
      message = "driveMismatch";
      try {
        while (offset <= expected.length) {
          const { value, done } = await reader.read();
          if (done) {
            if (offset === expected.length) message = "driveVerified";
            break;
          }
          if (value.length > expected.length - offset || value.some((b, i) => b !== expected[offset + i])) break;
          offset += value.length;
        }
      } finally { await reader.cancel(); }
    }
  } catch { /* Show only localized status. */ }
  finally {
    result.textContent = settingsText(message);
    button.disabled = false;
  }
});

function settingsText(key) {
  return BRNVI18n.t(settingsState.language, key);
}

function applySettingsTheme(isDark) {
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
}

function closeSettingsModal() {
  const root = document.getElementById("settingsModalRoot");
  root.classList.add("hidden");
  root.innerHTML = "";
}

function openSettingsInfoModal({ title, message, actionLabel }) {
  return new Promise((resolve) => {
    const root = document.getElementById("settingsModalRoot");
    root.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <h2 class="modal-title">${title}</h2>
          <button id="closeSettingsInfoButton" class="close-button" type="button">×</button>
        </div>
        <p class="modal-copy">${message}</p>
        <div class="modal-actions">
          <button id="confirmSettingsInfoButton" class="primary-button" type="button">${actionLabel || settingsText("ok")}</button>
        </div>
      </div>
    `;
    root.classList.remove("hidden");

    const finish = () => {
      document.removeEventListener("keydown", handleKeydown, true);
      closeSettingsModal();
      resolve();
    };

    const handleKeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        finish();
      }
    };

    root.querySelector("#closeSettingsInfoButton").addEventListener("click", finish);
    root.querySelector("#confirmSettingsInfoButton").addEventListener("click", finish);
    document.addEventListener("keydown", handleKeydown, true);
    root.addEventListener("click", (event) => {
      if (event.target === root) {
        finish();
      }
    }, { once: true });
  });
}

function openSupportModal() {
  const root = document.getElementById("settingsModalRoot");
  root.innerHTML = `
    <div class="modal-panel">
      <div class="modal-header">
        <h2 class="modal-title">${settingsText("supportTitle")}</h2>
        <button id="closeSupportModalButton" class="close-button" type="button">×</button>
      </div>
      <p class="modal-copy">${settingsText("supportModalCopy")}</p>
      <div class="support-wallet">
        <p class="support-network">USDT TRC20</p>
        <button id="copyWalletButton" class="wallet-code" type="button">TKQF5fJQ6VLZJka7xZyYKCUScWWJphm6tW</button>
      </div>
      <div class="modal-actions">
        <button id="closeSupportModalAction" class="secondary-button" type="button">${settingsText("close")}</button>
      </div>
      <div id="copyToast" class="copy-toast">${settingsText("walletCopied")}</div>
    </div>
  `;
  root.classList.remove("hidden");

  const handleKeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };
  const close = () => {
    document.removeEventListener("keydown", handleKeydown, true);
    closeSettingsModal();
  };
  root.querySelector("#closeSupportModalButton").addEventListener("click", close);
  root.querySelector("#closeSupportModalAction").addEventListener("click", close);
  document.addEventListener("keydown", handleKeydown, true);
  root.querySelector("#copyWalletButton").addEventListener("click", async () => {
    await navigator.clipboard.writeText("TKQF5fJQ6VLZJka7xZyYKCUScWWJphm6tW");
    const toast = root.querySelector("#copyToast");
    clearTimeout(window.brnvCopyToastTimer);
    toast.classList.remove("is-visible");
    requestAnimationFrame(() => {
      toast.classList.add("is-visible");
    });
    window.brnvCopyToastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1500);
  });
  root.addEventListener("click", (event) => {
    if (event.target === root) {
      close();
    }
  }, { once: true });
}

function openSettingsConfirmModal({ title, message, confirmLabel }) {
  return new Promise((resolve) => {
    const root = document.getElementById("settingsModalRoot");
    root.innerHTML = `
      <div class="modal-panel">
        <div class="modal-header">
          <h2 class="modal-title">${title}</h2>
          <button id="closeSettingsConfirmButton" class="close-button" type="button">×</button>
        </div>
        <p class="modal-copy">${message}</p>
        <div class="modal-actions">
          <button id="cancelSettingsConfirmButton" class="secondary-button" type="button">${settingsText("cancel")}</button>
          <button id="approveSettingsConfirmButton" class="danger-button" type="button">${confirmLabel || settingsText("yes")}</button>
        </div>
      </div>
    `;
    root.classList.remove("hidden");

    const finish = (value) => {
      document.removeEventListener("keydown", handleKeydown, true);
      closeSettingsModal();
      resolve(value);
    };

    const handleKeydown = (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
      }
    };

    root.querySelector("#closeSettingsConfirmButton").addEventListener("click", () => finish(false));
    root.querySelector("#cancelSettingsConfirmButton").addEventListener("click", () => finish(false));
    root.querySelector("#approveSettingsConfirmButton").addEventListener("click", () => finish(true));
    document.addEventListener("keydown", handleKeydown, true);
    root.addEventListener("click", (event) => {
      if (event.target === root) {
        finish(false);
      }
    }, { once: true });
  });
}

function renderSettingsTexts() {
  document.documentElement.lang = settingsState.language;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = settingsText(node.dataset.i18n);
  });

  document.getElementById("backButton").textContent = settingsText("backToDashboard");
  document.getElementById("exportButton").textContent = settingsText("exportShortcuts");
  document.getElementById("importButton").textContent = settingsText("importShortcuts");
  document.getElementById("resetStatsButton").textContent = settingsText("resetStatistics");
  document.getElementById("supportToggleButton").textContent = settingsText("supportButton");
}

async function loadSettings() {
  await BRNVData.ensureDefaults();
  const syncData = await BRNVData.getSyncData();
  settingsState.settings = syncData.settings;
  settingsState.language = syncData.settings.language;

  renderSettingsTexts();
  document.getElementById("languageSelect").value = settingsState.settings.language;
  document.getElementById("darkThemeToggle").checked = !!settingsState.settings.darkTheme;
  document.getElementById("caseSensitiveToggle").checked = settingsState.settings.caseSensitive;
  document.getElementById("expansionToggle").checked = settingsState.settings.expansionEnabled;
  document.getElementById("syncInfoText").textContent = settingsText("syncInfoCopy");
  document.getElementById("disableAllToggle").checked = syncData.shortcuts.length > 0 && syncData.shortcuts.every((shortcut) => !shortcut.enabled);
  applySettingsTheme(!!settingsState.settings.darkTheme);
}

async function updateSetting(key, value) {
  if (key === "caseSensitive") {
    const syncData = await BRNVData.getSyncData();
    const validation = BRNVData.validateShortcutCollection(syncData.shortcuts, value);

    if (!validation.ok) {
      await openSettingsInfoModal({
        title: settingsText("settings"),
        message: settingsText(validation.errorKey)
      });
      document.getElementById("caseSensitiveToggle").checked = settingsState.settings.caseSensitive;
      return;
    }
  }

  const nextSettings = { ...settingsState.settings, [key]: value };
  await BRNVData.setSettings(nextSettings);
  settingsState.settings = nextSettings;

  if (key === "language") {
    settingsState.language = value;
    renderSettingsTexts();
    document.getElementById("syncInfoText").textContent = settingsText("syncInfoCopy");
  }

  if (key === "darkTheme") {
    applySettingsTheme(!!value);
  }
}

async function exportData() {
  const payload = await BRNVData.exportData();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "brnv-text-shortcuts-export.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

async function importData(file) {
  const text = await file.text();
  let payload;

  try {
    payload = JSON.parse(text);
  } catch (_error) {
    await openSettingsInfoModal({
      title: settingsText("importShortcuts"),
      message: settingsText("importInvalidJson")
    });
    return;
  }

  try {
    await BRNVData.importData(payload);
    await loadSettings();
    await openSettingsInfoModal({
      title: settingsText("importShortcuts"),
      message: settingsText("importSuccess")
    });
  } catch (error) {
    await openSettingsInfoModal({
      title: settingsText("importShortcuts"),
      message: error.message || settingsText("importValidationFailed")
    });
  }
}

async function resetStatistics() {
  const confirmed = await openSettingsConfirmModal({
    title: settingsText("resetStatistics"),
    message: settingsText("resetStatisticsConfirm"),
    confirmLabel: settingsText("yes")
  });
  if (!confirmed) {
    return;
  }

  await BRNVData.resetStats();
  await openSettingsInfoModal({
    title: settingsText("resetStatistics"),
    message: settingsText("resetStatisticsDone")
  });
}

async function disableAllShortcutsAction() {
  const confirmed = await openSettingsConfirmModal({
    title: settingsText("disableAllShortcuts"),
    message: settingsText("disableAllShortcutsConfirm"),
    confirmLabel: settingsText("yes")
  });
  if (!confirmed) {
    return;
  }

  await BRNVData.disableAllShortcuts();
  await openSettingsInfoModal({
    title: settingsText("disableAllShortcuts"),
    message: settingsText("disableAllShortcutsDone")
  });
  await loadSettings();
}

async function initSettings() {
  await loadSettings();

  document.getElementById("backButton").addEventListener("click", () => {
    window.location.href = chrome.runtime.getURL("dashboard.html");
  });

  document.getElementById("languageSelect").addEventListener("change", (event) => {
    updateSetting("language", event.target.value);
  });

  document.getElementById("darkThemeToggle").addEventListener("change", (event) => {
    updateSetting("darkTheme", event.target.checked);
  });

  document.getElementById("caseSensitiveToggle").addEventListener("change", (event) => {
    updateSetting("caseSensitive", event.target.checked);
  });

  document.getElementById("expansionToggle").addEventListener("change", (event) => {
    updateSetting("expansionEnabled", event.target.checked);
  });

  document.getElementById("exportButton").addEventListener("click", exportData);
  document.getElementById("importButton").addEventListener("click", () => {
    document.getElementById("importFileInput").click();
  });
  document.getElementById("importFileInput").addEventListener("change", async (event) => {
    const [file] = event.target.files || [];
    if (file) {
      await importData(file);
      event.target.value = "";
    }
  });
  document.getElementById("disableAllToggle").addEventListener("change", async (event) => {
    if (!event.target.checked) {
      await loadSettings();
      return;
    }
    await disableAllShortcutsAction();
    const syncData = await BRNVData.getSyncData();
    event.target.checked = syncData.shortcuts.length > 0 && syncData.shortcuts.every((shortcut) => !shortcut.enabled);
  });
  document.getElementById("resetStatsButton").addEventListener("click", resetStatistics);
  document.getElementById("supportToggleButton").addEventListener("click", openSupportModal);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const root = document.getElementById("settingsModalRoot");
      if (!root.classList.contains("hidden")) {
        closeSettingsModal();
        event.preventDefault();
        event.stopPropagation();
      }
    }
  }, true);
}

document.addEventListener("DOMContentLoaded", initSettings);
