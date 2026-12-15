import {test} from "node:test";
import assert from "node:assert/strict";
import {readImport,desktopArchive,desktopCsv} from "../shared/exchange.mjs";
import "../shared/data.js";

const general = BRNVData.DEFAULT_FOLDER_ID;
const folder = {id:"folder-"+crypto.randomUUID(),name:"Work"};
const sample = {id:"shortcut-"+crypto.randomUUID(),folderId:folder.id,name:"Answer",trigger:";hi",
  content:'  Привіт, "👋"\n  текст  ',favorite:true,enabled:false};
const data = {folders:[folder],shortcuts:[sample]};
const file = (value,name="sample.json") => new File([typeof value === "string" ? value : JSON.stringify(value)],name);

test("Windows archive and CSV preserve IDs, content, status and folders",async()=>{
  const archive = desktopArchive(data);
  const win = await readImport(file(archive));
  assert.deepEqual(win.rows,[sample]);
  const csv = await readImport(file(desktopCsv(archive),"sample.csv"));
  assert.equal(csv.folders[0].name,"Work");
  assert.deepEqual(csv.rows,[{...sample,folderId:csv.folders[0].id}]);
  await assert.rejects(readImport(file({...archive,SchemaVersion:2})));
  await assert.rejects(readImport(file({...archive,Categories:[]})));
});
test("competitor exports and Chrome backups",async()=>{
  assert.deepEqual((await readImport(file({...data,version:1}))).rows,[sample]);
  const blaze = {version:7,folders:[{name:"A",snippets:[{type:"text",shortcut:";hi",name:"Greeting",text:"{clipboard}"}]}]};
  assert.equal((await readImport(file(blaze))).templates,true);
  assert.equal((await readImport(file([{name:"Missing",text:"Text"}]))).rows[0].trigger,"");
  assert.equal((await readImport(file('label,abbreviation,snippet\nA,;a,"one,two"',"x.csv"))).rows[0].content,"one,two");
  await assert.rejects(readImport(file('abc,"bad',"x.csv")));
});
test("large imports, repeated import, conflicts and incomplete sync writes",async()=>{
  const sync = {}, local = {};
  function area(store) {
    return {
      get(keys,done) { done(structuredClone(store)); },
      set(values,done) {
        for (const [k,v] of Object.entries(values)) assert.ok(Buffer.byteLength(JSON.stringify(v))+k.length <= 8192);
        Object.assign(store,structuredClone(values)); done();
      },
      remove(keys,done) { for(const key of keys) delete store[key]; done(); }
    };
  }
  globalThis.chrome = {runtime:{},storage:{sync:area(sync),local:area(local)}};
  Object.defineProperty(navigator,"locks",{value:{request:(_,fn)=>fn()}});
  const rows = Array.from({length:300},(_,i)=>({...sample,id:"shortcut-"+crypto.randomUUID(),trigger:";"+String(i).padStart(3,"0")}));
  await BRNVData.mergeImport({folders:[folder],rows});
  assert.equal((await BRNVData.getSyncData()).shortcuts.length,300);
  await assert.rejects(BRNVData.mergeImport({folders:[folder],rows}));
  assert.equal((await BRNVData.getSyncData()).shortcuts.length,300);
  delete sync["shortcuts.part.0"];
  await assert.rejects(BRNVData.getSyncData());
});
