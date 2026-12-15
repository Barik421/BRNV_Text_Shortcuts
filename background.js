import "./shared/data.js";
import {syncChrome} from "./shared/chrome-sync.mjs";

const periodic = "brnv-drive-pull", edited = "brnv-drive-edited";
async function configure() {
  const {driveAuto} = await chrome.storage.local.get("driveAuto");
  if (driveAuto) {
    if (!await chrome.alarms.get(periodic)) await chrome.alarms.create(periodic,{periodInMinutes:1});
  }
  else { await chrome.alarms.clear(periodic); await chrome.alarms.clear(edited); }
}
chrome.runtime.onStartup.addListener(configure);
chrome.runtime.onInstalled.addListener(configure);
configure().catch(() => {});
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === "local" && changes.driveAuto) await configure();
  if (area === "sync" && (changes.shortcuts || changes.folders) && !changes.brnvDriveBaselineV1 &&
      (await chrome.storage.local.get("driveAuto")).driveAuto)
    await chrome.alarms.create(edited,{when:Date.now()+5000});
});
chrome.alarms.onAlarm.addListener(async ({name}) => {
  if (![periodic,edited].includes(name) || !(await chrome.storage.local.get("driveAuto")).driveAuto) return;
  try { await syncChrome(BRNVData,false); await chrome.action.setBadgeText({text:""}); }
  catch(e) {
    const driveIssue=e.message==="conflict"?"libraryConflict":e.message==="account"?"libraryAccount":"libraryFailed";
    await chrome.storage.local.set({driveIssue}); await chrome.action.setBadgeText({text:"!"});
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  await BRNVData.ensureDefaults();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "brnv:ensure-defaults") {
    BRNVData.ensureDefaults()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "brnv:record-expansion") {
    BRNVData.recordUsage(message.shortcutId)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});
