const BRNVData = (() => {
  const DEFAULT_FOLDER_ID = "folder-general";
  const SYNC_KEYS = ["folders", "shortcuts", "settings"];
  const LOCAL_STATS_KEY = "stats";

  const defaults = {
    folders: [
      {
        id: DEFAULT_FOLDER_ID,
        name: "General",
        createdAt: Date.now()
      }
    ],
    shortcuts: [],
    settings: {
      language: "en",
      darkTheme: false,
      caseSensitive: true,
      expansionEnabled: true
    }
  };

  function storageGet(area, keys) {
    return new Promise((resolve, reject) => {
      chrome.storage[area].get(keys, (result) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(result);
      });
    });
  }

  function storageSet(area, values) {
    return new Promise((resolve, reject) => {
      chrome.storage[area].set(values, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  function storageRemove(area, keys) {
    return new Promise((resolve, reject) => {
      chrome.storage[area].remove(keys, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve();
      });
    });
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function makeId(prefix) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeTrigger(trigger, caseSensitive) {
    return caseSensitive ? trigger : trigger.toLowerCase();
  }

  async function ensureDefaults() {
    const current = await readLibrary();
    const next = {};
    let changed = false;

    SYNC_KEYS.forEach((key) => {
      if (!Array.isArray(defaults[key]) && typeof defaults[key] !== "object") {
        return;
      }

      if (current[key] === undefined) {
        next[key] = clone(defaults[key]);
        changed = true;
      }
    });

    if (Array.isArray(current.folders) && !current.folders.some((folder) => folder.id === DEFAULT_FOLDER_ID)) {
      next.folders = [...current.folders, clone(defaults.folders[0])];
      changed = true;
    }

    if (changed) {
      await setSyncData(next);
    }

    const local = await storageGet("local", [LOCAL_STATS_KEY]);
    if (!local[LOCAL_STATS_KEY]) {
      await storageSet("local", {
        [LOCAL_STATS_KEY]: {
          totalExpansions: 0,
          daily: {},
          monthly: {},
          yearly: {}
        }
      });
    }
  }

  async function getSyncData() {
    await ensureDefaults();
    const data = await readLibrary();
    return {
      folders: data.folders || clone(defaults.folders),
      shortcuts: data.shortcuts || [],
      settings: { ...defaults.settings, ...(data.settings || {}) }
    };
  }

  async function getLocalStats() {
    await ensureDefaults();
    const data = await storageGet("local", [LOCAL_STATS_KEY]);
    return data[LOCAL_STATS_KEY];
  }

  // Large values use a manifest and gzip chunks in the same Chrome Sync write.
  // Never treat partially replicated data as an empty library.
  async function readLibrary() {
    const raw = await storageGet("sync", null);
    const data = {};
    for (const key of [...SYNC_KEYS, "brnvDriveBaselineV1"]) {
      const value = raw[key];
      if (!value?.brnvGzip) { data[key] = value; continue; }
      if (!Number.isInteger(value.count) || value.count < 1 || value.count > 16) throw new Error("importValidationFailed");
      const parts = [];
      for (let i = 0; i < value.count; i++) {
        const part = raw[key + ".part." + i];
        if (typeof part !== "string" || !part.startsWith(value.brnvGzip + ":")) throw new Error("importValidationFailed");
        parts.push(part.slice(value.brnvGzip.length + 1));
      }
      const bytes = Uint8Array.from(atob(parts.join("")), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      data[key] = await new Response(stream).json();
    }
    return data;
  }

  async function setSyncData(payload) {
    const updates = {};
    const previous = await storageGet("sync", Object.keys(payload));
    const obsolete = [];
    for (const [key,value] of Object.entries(payload)) {
      const bytes = new TextEncoder().encode(JSON.stringify(value));
      let count = 0;
      if (bytes.length < 8100) updates[key] = value;
      else {
        const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
        const packed = new Uint8Array(await new Response(stream).arrayBuffer());
        if (packed.length > 75000) throw new Error("importCapacity");
        const token = crypto.randomUUID();
        for (let i = 0; i < packed.length; i += 5700) {
          const chunk = packed.subarray(i,i+5700);
          updates[key + ".part." + count++] = token + ":" + btoa(String.fromCharCode(...chunk));
        }
        updates[key] = {brnvGzip:token,count};
      }
      const old = previous[key];
      if (old?.brnvGzip) for (let i = count; i < Math.min(old.count,16); i++) obsolete.push(key + ".part." + i);
    }
    await storageSet("sync", updates);
    if (obsolete.length) await storageRemove("sync",obsolete).catch(() => {});
  }

  async function setSettings(settings) {
    await setSyncData({
      settings: { ...defaults.settings, ...settings }
    });
  }

  function validateTrigger(trigger, shortcuts, excludeId, caseSensitive) {
    const normalized = normalizeTrigger(trigger, caseSensitive);
    const otherShortcuts = shortcuts.filter((item) => item.id !== excludeId);

    for (const shortcut of otherShortcuts) {
      const existing = normalizeTrigger(shortcut.trigger, caseSensitive);

      if (existing === normalized) {
        return { ok: false, errorKey: "errorTriggerDuplicate" };
      }

      if (existing.startsWith(normalized) || normalized.startsWith(existing)) {
        return { ok: false, errorKey: "errorTriggerPrefix" };
      }
    }

    return { ok: true };
  }

  function validateShortcutCollection(shortcuts, caseSensitive) {
    for (const shortcut of shortcuts) {
      const validation = validateTrigger(shortcut.trigger, shortcuts, shortcut.id, caseSensitive);
      if (!validation.ok) {
        return validation;
      }
    }

    return { ok: true };
  }

  async function upsertFolder(folder) {
    const data = await getSyncData();
    const name = (folder.name || "").trim();
    if (!name) {
      throw new Error("Folder name is required.");
    }

    const nextFolder = {
      ...data.folders.find(f => f.id === folder.id),
      id: folder.id || makeId("folder"),
      name,
      createdAt: folder.createdAt || Date.now()
    };

    const nextFolders = data.folders.some((item) => item.id === nextFolder.id)
      ? data.folders.map((item) => (item.id === nextFolder.id ? nextFolder : item))
      : [...data.folders, nextFolder];

    await setSyncData({ ...data, folders: nextFolders });
    return nextFolder;
  }

  async function deleteFolder(folderId) {
    if (folderId === DEFAULT_FOLDER_ID) {
      throw new Error("Default folder cannot be deleted.");
    }

    const data = await getSyncData();
    const nextFolders = data.folders.filter((item) => item.id !== folderId);
    const nextShortcuts = data.shortcuts.filter((shortcut) => shortcut.folderId !== folderId);
    await setSyncData({ ...data, folders: nextFolders, shortcuts: nextShortcuts });
  }

  async function upsertShortcut(shortcut, caseSensitive) {
    const data = await getSyncData();
    const cleanShortcut = {
      favorite: data.shortcuts.find(s => s.id === shortcut.id)?.favorite ?? false,
      id: shortcut.id || makeId("shortcut"),
      name: (shortcut.name || "").trim(),
      trigger: (shortcut.trigger || "").trim(),
      content: shortcut.content || "",
      folderId: shortcut.folderId || DEFAULT_FOLDER_ID,
      enabled: shortcut.enabled !== false,
      createdAt: shortcut.createdAt || nowIso(),
      updatedAt: nowIso()
    };

    if (!cleanShortcut.name) {
      throw new Error("Name is required.");
    }
    if (!cleanShortcut.trigger) {
      throw new Error("Trigger is required.");
    }
    if (!cleanShortcut.content.trim()) {
      throw new Error("Content is required.");
    }

    const validation = validateTrigger(cleanShortcut.trigger, data.shortcuts, shortcut.id, caseSensitive);
    if (!validation.ok) {
      throw new Error(validation.errorKey);
    }

    const nextShortcuts = data.shortcuts.some((item) => item.id === cleanShortcut.id)
      ? data.shortcuts.map((item) => (item.id === cleanShortcut.id ? { ...item, ...cleanShortcut } : item))
      : [...data.shortcuts, cleanShortcut];

    await setSyncData({ ...data, shortcuts: nextShortcuts });
    return cleanShortcut;
  }

  async function deleteShortcut(shortcutId) {
    const data = await getSyncData();
    await setSyncData({
      ...data,
      shortcuts: data.shortcuts.filter((item) => item.id !== shortcutId)
    });
  }

  async function disableAllShortcuts() {
    const data = await getSyncData();
    await setSyncData({
      ...data,
      shortcuts: data.shortcuts.map((shortcut) => ({ ...shortcut, enabled: false, updatedAt: nowIso() }))
    });
  }

  function makeDuplicateShortcut(shortcut, shortcuts, caseSensitive) {
    let copyIndex = 2;
    let trigger = `${shortcut.trigger}_copy`;
    let name = `${shortcut.name} Copy`;

    while (!validateTrigger(trigger, shortcuts, null, caseSensitive).ok) {
      trigger = `${shortcut.trigger}_copy${copyIndex}`;
      name = `${shortcut.name} Copy ${copyIndex}`;
      copyIndex += 1;
    }

    return {
      ...shortcut,
      id: makeId("shortcut"),
      name,
      trigger,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
  }

  async function recordUsage(shortcutId) {
    const stats = await getLocalStats();
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const monthKey = dayKey.slice(0, 7);
    const yearKey = dayKey.slice(0, 4);
    const next = clone(stats);

    next.totalExpansions += 1;
    next.daily[dayKey] = (next.daily[dayKey] || 0) + 1;
    next.monthly[monthKey] = (next.monthly[monthKey] || 0) + 1;
    next.yearly[yearKey] = (next.yearly[yearKey] || 0) + 1;

    if (shortcutId) {
      next.byShortcut = next.byShortcut || {};
      next.byShortcut[shortcutId] = (next.byShortcut[shortcutId] || 0) + 1;
    }

    await storageSet("local", { [LOCAL_STATS_KEY]: next });
    return next;
  }

  function getUsageForPeriod(stats, period) {
    if (!stats) {
      return 0;
    }

    const now = new Date().toISOString().slice(0, 10);
    if (period === "day") {
      return stats.daily?.[now] || 0;
    }
    if (period === "month") {
      return stats.monthly?.[now.slice(0, 7)] || 0;
    }
    return stats.yearly?.[now.slice(0, 4)] || 0;
  }

  async function exportData() {
    const data = await getSyncData();
    return {
      version: 1,
      exportedAt: nowIso(),
      folders: data.folders,
      shortcuts: data.shortcuts,
      settings: data.settings
    };
  }

  async function mergeImport({rows, folders}, destination) {
    const data = await getSyncData();
    const available = new Map(data.folders.map(f => [f.id,f]));
    const mapped = new Map([[DEFAULT_FOLDER_ID, DEFAULT_FOLDER_ID]]);
    if (destination && !available.has(destination)) throw new Error("importValidationFailed");
    if (!destination) for (const f of folders) {
      if (f.byName && !rows.some(r => r.folderId === f.id)) continue;
      const matches = data.folders.filter(other => other.name === f.name && other.id !== DEFAULT_FOLDER_ID);
      if (f.byName && matches.length > 1) throw new Error("importValidationFailed");
      const sameId = available.get(f.id);
      if (sameId && sameId.name !== f.name) throw new Error("importValidationFailed");
      const old = f.byName ? matches[0] : sameId;
      mapped.set(f.id,old?.id ?? f.id);
      if (!old) available.set(f.id,{id:f.id,name:f.name,createdAt:Date.now(),pinned:!!f.pinned});
    }
    const ids = new Set(data.shortcuts.map(s => s.id));
    const stamp = nowIso();
    for (const row of rows) {
      const folderId = destination || mapped.get(row.folderId);
      if (!folderId || ids.has(row.id) || !row.content.trim() || !row.name.trim() ||
          /[\s\p{Cc}]/u.test(row.trigger) || row.trigger.length < 2 || row.trigger.length > 64 ||
          !validateTrigger(row.trigger,data.shortcuts,null,data.settings.caseSensitive).ok)
        throw new Error("importValidationFailed");
      ids.add(row.id);
      data.shortcuts.push({...row,folderId,createdAt:stamp,updatedAt:stamp});
    }
    await setSyncData({folders:[...available.values()],shortcuts:data.shortcuts});
  }

  async function resetStats() {
    await storageRemove("local", [LOCAL_STATS_KEY]);
    await ensureDefaults();
  }

  const locked = fn => (...args) => navigator.locks.request("brnv-library-edit",() => fn(...args));
  return {
    DEFAULT_FOLDER_ID,
    escapeHtml,
    ensureDefaults,
    exportData,
    getLocalStats,
    getSyncData,
    getUsageForPeriod,
    mergeImport: locked(mergeImport),
    readLibrary, setSyncData,
    makeDuplicateShortcut,
    recordUsage,
    resetStats,
    setSettings: locked(setSettings),
    upsertFolder: locked(upsertFolder),
    upsertShortcut: locked(upsertShortcut),
    deleteFolder: locked(deleteFolder),
    deleteShortcut: locked(deleteShortcut),
    disableAllShortcuts: locked(disableAllShortcuts),
    validateShortcutCollection,
    validateTrigger
  };
})();
globalThis.BRNVData = BRNVData;
