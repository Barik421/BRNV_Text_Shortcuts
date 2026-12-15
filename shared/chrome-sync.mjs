import {normalize,sync} from "./library-sync.mjs";
export async function syncChrome(BRNVData,interactive,decisions=[]) {
const general = BRNVData.DEFAULT_FOLDER_ID, key = "brnvDriveBaselineV1";
function strip(id,prefix) {
  if (typeof id !== "string" || !id.startsWith(prefix)) throw new Error("invalid");
  return id.slice(prefix.length);
}
function snapshot(raw) {
  return normalize({
    folders:raw.folders.filter(x => x.id !== general).map(x => ({id:strip(x.id,"folder-"),name:x.name})),
    shortcuts:raw.shortcuts.map(x => ({id:strip(x.id,"shortcut-"),name:x.name,trigger:x.trigger,content:x.content,
      enabled:x.enabled !== false,folderId:x.folderId === general ? null : strip(x.folderId,"folder-")}))
  });
}
    return navigator.locks.request("brnv-library-sync",async () => {
      await BRNVData.ensureDefaults();
      const read = () => BRNVData.readLibrary();
      const raw = await read(), local = snapshot(raw);
      const {token} = await chrome.identity.getAuthToken({interactive});
      if (!token) throw new Error("drive");
      const result = await sync(token,local,raw[key], data => {
        if (!BRNVData.validateShortcutCollection(data.shortcuts,raw.settings.caseSensitive).ok) throw new Error("conflict");
      },decisions);
      return navigator.locks.request("brnv-library-edit", async () => {
      const now = await read();
      if (JSON.stringify(now) !== JSON.stringify(raw)) throw new Error("conflict");
      const folderMap = new Map(raw.folders.map(x => [x.id,x]));
      const shortcutMap = new Map(raw.shortcuts.map(x => [x.id,x]));
      const folders = [folderMap.get(general),...result.data.folders.map(x => {
        const id = "folder-"+x.id;
        return {...(folderMap.get(id) || {createdAt:Date.now()}),id,name:x.name};
      })];
      const shortcuts = result.data.shortcuts.map(x => {
        const id = "shortcut-"+x.id, old = shortcutMap.get(id);
        const stamp = new Date().toISOString();
        return {...(old || {createdAt:stamp}),...x,id,folderId:x.folderId ? "folder-"+x.folderId : general,updatedAt:old?.updatedAt || stamp};
      });
      if (JSON.stringify(result.state) !== JSON.stringify(raw[key]) || JSON.stringify(local) !== JSON.stringify(result.data)) await BRNVData.setSyncData({folders,shortcuts,[key]:result.state});
      await chrome.storage.local.set({driveLastSuccess:Date.now(),driveIssue:""});
      return [shortcuts.length,result.data.folders.length];
      });
    });
}
