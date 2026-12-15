export function chooseConflict(detail,t) {
  const dialog=document.createElement("dialog");
  function add(tag,text,parent=dialog) {
    const node=document.createElement(tag); node.textContent=text; parent.append(node); return node;
  }
  add("h2",t("libraryConflictTitle"));
  const columns=add("div",""); columns.style.cssText="display:flex;gap:1rem;flex-wrap:wrap";
  for (const [side,row] of [["left",detail.left],["right",detail.right]]) {
    const col=add("section","",columns);
    add("strong",detail.origin==="branches" ? t("libraryVariant")+" "+(side==="left"?"1":"2") : side==="left"?"Chrome":"Drive",col);
    const preview=add("pre",row ? [row.name,row.trigger,row.content,row.folderId,row.enabled==null?"":String(row.enabled)].filter(Boolean).join("\n") : t("libraryDeleted"),col);
    preview.style.cssText="white-space:pre-wrap;overflow:auto;max-height:40vh;max-width:36ch";
  }
  const both=detail.kind==="shortcuts" && detail.left && detail.right;
  const trigger=add("input",""); trigger.hidden=!both; trigger.placeholder=t("librarySecondTrigger");
  if (both) trigger.value=";"+crypto.randomUUID().slice(0,8);
  return new Promise(resolve=>{
    let result=null;
    for (const side of ["left","right",...(both?["both"]:[]),"cancel"]) {
      const b=add("button",t("libraryChoice"+side)); b.className="secondary-button";
      b.onclick=()=>{
        if(side==="both" && !/^\S{2,64}$/u.test(trigger.value)){trigger.focus();return;}
        if(side!=="cancel") result={detail,side,trigger:trigger.value,copyId:crypto.randomUUID()};
        dialog.close();
      };
    }
    dialog.onclose=()=>{dialog.remove();resolve(result)};
    document.body.append(dialog); dialog.showModal();
  });
}
