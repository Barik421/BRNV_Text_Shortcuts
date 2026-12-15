const settingsState = {
  settings: null,
  language: "en"
};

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
  const folderSelect = document.getElementById("transferFolder");
  const previous = folderSelect.value;
  folderSelect.replaceChildren(new Option(settingsText("transferAll"),""),
    ...syncData.folders.map(f => new Option(f.name,f.id)));
  if (syncData.folders.some(f => f.id === previous)) folderSelect.value = previous;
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
    document.getElementById("transferFolder").options[0].text = settingsText("transferAll");
    document.getElementById("syncInfoText").textContent = settingsText("syncInfoCopy");
  }

  if (key === "darkTheme") {
    applySettingsTheme(!!value);
  }
}

async function exportData() {
  const {desktopArchive, desktopCsv} = await import("./shared/exchange.mjs");
  const data = await BRNVData.exportData();
  const folder = document.getElementById("transferFolder").value;
  if (folder) {
    data.folders = data.folders.filter(f => f.id === folder);
    data.shortcuts = data.shortcuts.filter(s => s.folderId === folder);
  }
  const format = document.getElementById("transferFormat").value;
  const csv = format === "csv";
  const archive = format === "chrome" ? data : desktopArchive(data);
  const text = csv ? "\uFEFF" + desktopCsv(archive) : JSON.stringify(archive,null,2);
  const url = URL.createObjectURL(new Blob([text],{type:csv ? "text/csv;charset=utf-8" : "application/json"}));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "brnv-shortcuts." + (csv ? "csv" : "json");
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}

async function importData(file) {
  try {
    const {readImport} = await import("./shared/exchange.mjs");
    const preview = await readImport(file);
    const current = await BRNVData.getSyncData();
    const destination = document.getElementById("transferFolder").value;
    const dialog = document.createElement("dialog");
    dialog.className = "transfer-review";
    const add = (tag,text,parent = dialog) => {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    };
    add("h2",settingsText("reviewTitle"));
    add("p",settingsText("reviewHelp"));
    if (preview.formatting || preview.templates) add("p",settingsText("plainWarning"));
    const status = add("p","");
    status.setAttribute("role","status");
    const list = add("div","");
    list.className = "review-list";
    const ids = new Set(current.shortcuts.map(x => x.id));
    const accepted = [...current.shortcuts];
    const fields = preview.rows.map(row => {
      const panel = add("div","",list);
      const label = add("label","",panel);
      const box = add("input","",label);
      box.type = "checkbox";
      const folder = current.folders.find(f => f.id === destination) || preview.folders.find(f => f.id === row.folderId);
      add("strong",row.name || row.trigger || "—",label);
      if (folder) add("small",folder.name,label);
      const title = add("input","",panel);
      title.value = row.name;
      title.setAttribute("aria-label",settingsText("name"));
      const trigger = add("input","",panel);
      trigger.value = row.trigger;
      trigger.setAttribute("aria-label",settingsText("transferTrigger"));
      const content = add("textarea","",panel);
      content.value = row.content;
      content.setAttribute("aria-label",settingsText("textContent"));
      box.checked = !ids.has(row.id) && row.content.trim() && row.trigger.length >= 2 &&
        row.trigger.length <= 64 && !/[\s\p{Cc}]/u.test(row.trigger) &&
        BRNVData.validateTrigger(row.trigger,accepted,null,current.settings.caseSensitive).ok;
      if (box.checked) { accepted.push(row); ids.add(row.id); }
      return {box,title,trigger,content,row};
    });
    if (!fields.length) {
      for (const folder of preview.folders) add("p",folder.name,list);
    }
    const actions = add("div","");
    actions.className = "actions-grid";
    const cancel = add("button",settingsText("cancel"),actions);
    cancel.className = "secondary-button";
    const save = add("button",settingsText("importShortcuts"),actions);
    save.className = "primary-button";
    function update() {
      const count = fields.filter(f => f.box.checked).length;
      status.textContent = settingsText("transferSelected") + " " + count + " / " + fields.length;
      save.disabled = !count && (fields.length > 0 || !!destination);
    }
    dialog.onchange = update;
    update();
    cancel.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    save.onclick = async () => {
      const rows = fields.filter(f => f.box.checked).map(({row,title,trigger,content}) => ({
        ...row,name:title.value.trim() || trigger.value,trigger:trigger.value,
        content:content.value === row.content.replace(/\r\n?/g,"\n") ? row.content : content.value
      }));
      save.disabled = cancel.disabled = true;
      dialog.oncancel = event => event.preventDefault();
      try {
        await BRNVData.mergeImport({rows,folders:preview.folders},destination);
      } catch (error) {
        status.textContent = settingsText(/quota|capacity/i.test(error.message) ? "importCapacity" : "transferConflict");
        save.disabled = cancel.disabled = false;
        dialog.oncancel = null;
        return;
      }
      dialog.close();
      await loadSettings();
      await openSettingsInfoModal({title:settingsText("importShortcuts"),message:settingsText("importSuccess")});
    };
    document.body.append(dialog);
    dialog.showModal();
  } catch {
    await openSettingsInfoModal({title:settingsText("importShortcuts"),message:settingsText("importValidationFailed")});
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
