const general = "folder-general";
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const limit = 20_000_000;
function check(condition) {
  if (!condition) throw new Error("importValidationFailed");
}
function string(value) {
  check(typeof value === "string");
  return value;
}
function id(prefix, value) {
  if (value == null || value === "") return prefix + crypto.randomUUID();
  const raw = string(value).replace(new RegExp("^" + prefix), "");
  check(guid.test(raw) && raw !== "00000000-0000-0000-0000-000000000000");
  return prefix + raw.toLowerCase();
}
// Match Guid(byte[]) in the Windows importer, including its little-endian fields.
async function externalId(kind, value) {
  const input = new TextEncoder().encode("BRNV.External.v1:" + kind + ":" + value);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  const order = [3,2,1,0,5,4,7,6,8,9,10,11,12,13,14,15];
  const hex = order.map(i => bytes[i].toString(16).padStart(2,"0")).join("");
  return kind + "-" + [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}

function flag(value, fallback) {
  if (value == null || value === "") return fallback;
  check(/^(true|false)$/i.test(String(value)));
  return String(value).toLowerCase() === "true";
}
function plain(html) {
  // Template contents stay inert, including images and scripts.
  const template = document.createElement("template");
  template.innerHTML = html.replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h[1-6])\s*>/gi, "\n");
  template.content.querySelectorAll("script,style").forEach(node => node.remove());
  return template.content.textContent;
}
function records(source) {
  const rows = [];
  let row = [], field = "", quoted = false, closed = false;
  function end() { row.push(field); field = ""; closed = false; }
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ",") end();
    else if (c === "\r" || c === "\n") {
      end();
      if (row.length > 1 || row[0]) rows.push(row);
      row = [];
      if (c === "\r" && source[i+1] === "\n") i++;
    } else {
      check(!closed);
      if (c === '"') { check(!field); quoted = true; }
      else field += c;
    }
  }
  check(!quoted);
  if (row.length || field || closed) { end(); rows.push(row); }
  return rows;
}
function csv(source) {
  const rows = records(source);
  check(rows.length);
  const headers = rows[0].map(v => v.trim().toLowerCase());
  const schema = [["trigger","text"],["abbreviation","snippet"],["abbreviation","content"],
    ["shortcut","contents"],["shortcut","content"],["shortcut","text"]]
    .find(pair => pair.every(h => headers.includes(h)));
  if (schema) {
    check(new Set(headers).size === headers.length);
    rows.shift();
  }
  return rows.map(row => {
    check(schema ? row.length === headers.length : [2,3].includes(row.length));
    const get = (...names) => row[headers.findIndex(h => names.includes(h))];
    if (!schema) return {trigger:row[0], content:row[1], name:row[2], html:true};
    return {trigger:get(schema[0]), content:get(schema[1]), name:get("label","name","title"),
      folder:get("folder","folder name","group"), id:get("id"), enabled:get("enabled"),
      favorite:get("favorite"), html:schema[0] === "abbreviation"};
  });
}
function apple(text) {
  check(!/<!ENTITY/i.test(text));
  const xml = new DOMParser().parseFromString(text, "application/xml");
  const array = xml.querySelector("plist > array");
  check(array && !xml.querySelector("parsererror"));
  return Array.from(array.children, dict => {
    check(dict.localName === "dict");
    const fields = new Map();
    for (let i = 0; i < dict.children.length; i += 2) {
      const key = dict.children[i], value = dict.children[i+1];
      check(key.localName === "key" && value?.localName === "string" && !fields.has(key.textContent));
      fields.set(key.textContent, value.textContent);
    }
    return {trigger:string(fields.get("shortcut")),content:string(fields.get("phrase"))};
  });
}
const decode = bytes => new TextDecoder("utf-8",{fatal:true}).decode(bytes);
async function alfred(bytes, folder) {
  const view = new DataView(bytes);
  const u32 = offset => view.getUint32(offset,true);
  const u16 = offset => view.getUint16(offset,true);
  let end = bytes.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end--;
  check(end >= 0 && u16(end+10) <= 10000);
  const rows = [];
  let pos = u32(end+16), remaining = limit;
  for (let i = 0; i < u16(end+10); i++) {
    check(u32(pos) === 0x02014b50);
    const name = decode(bytes.slice(pos+46,pos+46+u16(pos+28)));
    const local = u32(pos+42), method = u16(pos+10), length = u32(pos+20), size = u32(pos+24);
    pos += 46 + u16(pos+28) + u16(pos+30) + u16(pos+32);
    if (!/\.json$/i.test(name) || /(^__MACOSX\/|(?:^|\/)\._)/.test(name)) continue;
    check(u32(local) === 0x04034b50 && [0,8].includes(method) && !(u16(local+6)&1) && size <= remaining);
    remaining -= size;
    const start = local + 30 + u16(local+26) + u16(local+28);
    check(start + length <= end);
    let stream = new Blob([bytes.slice(start,start+length)]).stream();
    if (method === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
    const output = new Uint8Array(size);
    let offset = 0;
    for await (const chunk of stream) { output.set(chunk,offset); offset += chunk.length; }
    check(offset === size);
    const item = JSON.parse(decode(output)).alfredsnippet;
    rows.push({folder,name:item.name,trigger:item.keyword ?? "",content:item.snippet,enabled:!item.dontautoexpand});
  }
  return rows;
}

export async function readImport(file) {
  check(file.size <= limit);
  const bytes = await file.arrayBuffer();
  const extension = file.name.split(".").pop().toLowerCase();
  let entries, folders = [], formatting = false;
  if (extension === "alfredsnippets") entries = await alfred(bytes,file.name.replace(/\.alfredsnippets$/i,""));
  else if (extension === "plist") entries = apple(decode(bytes));
  else if (extension === "csv") entries = csv(decode(bytes));
  else {
    const data = JSON.parse(decode(bytes));
    if (Array.isArray(data)) entries = data.map(x => ({name:string(x.name),trigger:x.keyword ?? "",content:x.text}));
    else if ("SchemaVersion" in data) {
      check(data.SchemaVersion === 1);
      folders = data.Categories.map(f => ({id:id("folder-",string(f.Id)),name:f.Name,pinned:f.Pinned === true}));
      entries = data.Shortcuts.filter(x => !x.Deleted).map(x => ({
        id:string(x.Id),name:x.Name,trigger:x.Trigger,content:x.Text,enabled:x.Enabled,favorite:x.Favorite,
        folderId:x.CategoryId ? id("folder-",x.CategoryId) : general
      }));
    } else if (data.version === 7) {
      entries = data.folders.flatMap(f => f.snippets.map(x => {
        check(["text","html"].includes(x.type));
        formatting ||= x.type === "html";
        return {name:x.name,trigger:x.shortcut,content:x.text || (x.type === "html" ? plain(string(x.html)) : ""),folder:string(f.name)};
      }));
    } else {
      check(data.version === 1 && Array.isArray(data.shortcuts));
      folders = data.folders.filter(f => f.id !== general).map(f => ({id:id("folder-",f.id),name:f.name}));
      entries = data.shortcuts;
    }
  }
  check(entries.length || folders.length);
  const ids = new Set([general]);
  for (const f of folders) {
    check(string(f.name).trim() && !ids.has(f.id));
    ids.add(f.id);
  }
  const named = new Map();
  const rows = [];
  for (const x of entries) {
    let folderId = x.folderId ?? general;
    if (x.folder) {
      if (!named.has(x.folder)) {
        const f = {name:string(x.folder),id:await externalId("folder",x.folder),byName:true};
        named.set(x.folder,f);
        folders.push(f);
        ids.add(f.id);
      }
      folderId = named.get(x.folder).id;
    }
    check(ids.has(folderId));
    let content = string(x.content);
    if ((extension === "csv" && x.html) && /<(span|p|div|br|b|strong|i|em|a|ul|ol|li)\b/i.test(content)) {
      formatting = true;
      content = plain(content);
    }
    const trigger = string(x.trigger);
    const rowId = x.id ? id("shortcut-",x.id) : trigger ? await externalId("shortcut",trigger) : id("shortcut-");
    rows.push({id:rowId,name:string(x.name ?? "") || trigger,trigger,
      content,folderId,enabled:flag(x.enabled,true),favorite:flag(x.favorite,false)});
  }
  return {rows,folders,formatting,templates:rows.some(r => /\{\{|\{(?:\w+[:=]|=|clipboard\}|cursor\}|date\}|time\})|%fill|%clipboard/i.test(r.content))};
}

export function desktopArchive(data) {
  const folders = data.folders.filter(f => f.id !== general);
  return {SchemaVersion:1,Categories:folders.map(f => ({Id:f.id.slice(7),Name:f.name,ParentId:null,Pinned:!!f.pinned})),
    Shortcuts:data.shortcuts.map(s => ({Id:s.id.slice(9),Name:s.name,Trigger:s.trigger,Text:s.content,
      CategoryId:s.folderId === general ? null : s.folderId.slice(7),Enabled:s.enabled !== false,Favorite:!!s.favorite}))};
}
export function desktopCsv(data) {
  const folders = new Map(data.Categories.map(f => [f.Id,f.Name]));
  const quote = value => '"' + String(value).replaceAll('"','""') + '"';
  return "id,name,trigger,text,folder,enabled,favorite\r\n" + data.Shortcuts.map(s =>
    [s.Id,s.Name,s.Trigger,s.Text,folders.get(s.CategoryId) ?? "",s.Enabled,s.Favorite].map(quote).join(",")).join("\r\n");
}
