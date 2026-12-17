'use strict';
const PdfShelf = (() => {
  const stores = ['shelf','shelf-files'];
  const maxBytes = 64 * 1024 * 1024;
  const cleanPage = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
  const open=()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('pdf-reader',2);
    r.onupgradeneeded=()=>{
      for (const name of ['books',...stores]) if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name);
    };
    let settled=false;
    r.onsuccess=()=>{const db=r.result;if(settled){db.close();return}db.onversionchange=()=>db.close();settled=true;resolve(db)};
    r.onerror=()=>{settled=true;reject(r.error)};
    r.onblocked=()=>{settled=true;reject(new Error('أغلق أي نافذة قديمة لقارئ PDF ثم حاول مرة أخرى.'))};
  });
  const request=r=>new Promise((yes,no)=>{r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error)});
  async function transact(names,mode,work){
    const db=await open();
    try{
      const t=db.transaction(names,mode);
      let result;
      const done=new Promise((yes,no)=>{t.oncomplete=yes;t.onabort=()=>no(t.error||new Error('لم تكتمل عملية التخزين.'))});
      try{ result=await work(t); }catch(error){try{t.abort()}catch{}await done.catch(()=>{});throw error}
      await done;
      return result;
    }finally{db.close()}
  }
  async function importBook(file,{legacy=false,page=1}={}){
    if(!(file instanceof Blob)||file.size===0||(!legacy&&file.size>maxBytes))throw new Error('اختر ملف PDF غير فارغ بحجم لا يتجاوز 64 ميغابايت.');
    const signature=new TextDecoder().decode(await file.slice(0,1024).arrayBuffer());
    if(!signature.includes('%PDF-'))throw new Error('الملف المحدد ليس PDF صالحًا.');
    const id=legacy&&file.size>maxBytes?'legacy-existing':Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    return transact(stores,'readwrite',async t=>{
      const meta=t.objectStore('shelf');
      const old=await request(meta.get(id));
      if(old)return old;
      const next={id,name:String(file.name||'كتاب PDF'),size:file.size,page:cleanPage(page),updated:Date.now(),legacy};
      if(!legacy)t.objectStore('shelf-files').put(file,id);
      meta.put(next,id);
      return next;
    });
  }
  const list=()=>transact(['shelf'],'readonly',async t=>(await request(t.objectStore('shelf').getAll())).sort((a,b)=>b.updated-a.updated||a.name.localeCompare(b.name,'ar')));
  async function get(id){
    return transact(['shelf','shelf-files','books'],'readonly',async t=>{
      const meta=await request(t.objectStore('shelf').get(id));
      if(!meta)return null;
      const file=await request(meta.legacy?t.objectStore('books').get('current'):t.objectStore('shelf-files').get(id));
      return file?{meta,file}:null;
    });
  }
  const remember=(id,page)=>transact(['shelf'],'readwrite',async t=>{
    const s=t.objectStore('shelf'),item=await request(s.get(id));
    if(item)s.put({...item,page:cleanPage(page),updated:Date.now()},id);
  });
  return {open,importBook,list,get,remember,cleanPage,maxBytes};
})();
if(typeof module==='object'&&module.exports)module.exports=PdfShelf;
