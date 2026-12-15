import {syncChrome} from "./shared/chrome-sync.mjs";
import {chooseConflict} from "./conflicts.mjs";
const button = document.getElementById("librarySync");
const status = document.getElementById("libraryStatus");
const auto = document.getElementById("libraryAuto");
async function showLastSync() {
  const {driveLastSuccess,driveIssue}=await chrome.storage.local.get(["driveLastSuccess","driveIssue"]);
  const parts=[];
  if(driveIssue) parts.push(settingsText(driveIssue));
  if(driveLastSuccess) parts.push(settingsText("libraryLast")+" "+new Date(driveLastSuccess).toLocaleString());
  if(parts.length) status.textContent=parts.join(" · ");
}
await showLastSync();
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==="local" && (changes.driveLastSuccess || changes.driveIssue)) showLastSync();
});
auto.checked = Boolean((await chrome.storage.local.get("driveAuto")).driveAuto);
auto.onchange = async () => {
  try {
    if (auto.checked) await syncChrome(BRNVData,true);
    await chrome.storage.local.set({driveAuto:auto.checked});
    status.textContent = "";
  } catch { auto.checked = false; status.textContent = settingsText("libraryFailed"); }
};
button.onclick = async () => {
  if (window !== window.top || button.disabled) return;
  button.disabled = true;
  status.textContent = settingsText("libraryBusy");
  try {
    const decisions=[];
    for (;;) {
      try {
        const counts = await syncChrome(BRNVData,true,decisions);
        status.textContent = settingsText("libraryDone")+" ("+counts.join(" / ")+")"; break;
      } catch(e) {
        if (!e.detail) throw e;
        const decision=await chooseConflict(e.detail,settingsText);
        if (!decision) throw e;
        decisions.push(decision);
      }
    }
  } catch (e) {
    status.textContent = settingsText(e.message === "conflict" ? "libraryConflict" : e.message === "account" ? "libraryAccount" : "libraryFailed");
  } finally { button.disabled = false; }
};
