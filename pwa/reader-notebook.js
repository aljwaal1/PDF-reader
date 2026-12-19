(function(root){
'use strict';
function range(prefix){
 const base=JSON.stringify(prefix).slice(0,-1)+',';
 return {lower:base,upper:base+'\uffff'};
}
function parseNote(key,text,prefix){
 if(typeof key!=='string'||typeof text!=='string'||!text.trim())return null;
 let parsed;try{parsed=JSON.parse(key);}catch{return null;}
 if(!Array.isArray(parsed)||parsed.length!==prefix.length+1||
    prefix.some((part,i)=>part!==parsed[i]))return null;
 const page=parsed.at(-1);
 return Number.isSafeInteger(page)&&page>0?{page,text:text.trim()}:null;
}
function markdown(name,notes){
 const title=String(name).replace(/[\r\n]+/g,' ').trim();
 return '# '+title+'\n\n'+[...notes].sort((a,b)=>a.page-b.page).map(n=>'## صفحة '+n.page+'\n\n'+n.text).join('\n\n')+'\n';
}
async function list(open,prefix,maxPage){
 const db=await open();
 try {
  return await new Promise((resolve,reject)=>{
   const {lower,upper}=range(prefix),notes=[];
   const t=db.transaction('books','readonly');
   const cursor=t.objectStore('books').openCursor(IDBKeyRange.bound(lower,upper,false,true));
   t.oncomplete=()=>resolve(notes.sort((a,b)=>a.page-b.page));
   t.onabort=()=>reject(t.error||Error('تعذّر فتح الملاحظات.'));
   cursor.onsuccess=()=>{
    const row=cursor.result;if(!row)return;
    const note=parseNote(row.key,row.value,prefix);
    if(note&&note.page<=maxPage)notes.push(note);
    row.continue();
   };
  });
 }finally{db.close();}
}
const api={range,parseNote,markdown,list};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ExplAppNotebook=api;
})(globalThis);
