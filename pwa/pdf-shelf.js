'use strict';
const PdfShelf = (() => {
  const stores = ['shelf','shelf-files'];
  const maxBytes = 64 * 1024 * 1024;
  const cleanPage = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 1;
  const updateBookmarks=(existing,page,saved)=>{
    if(!Number.isSafeInteger(page)||page<1)throw new Error('رقم الصفحة غير صالح.');
    const next=new Set((Array.isArray(existing)?existing:[]).filter(x=>Number.isSafeInteger(x)&&x>0));
    if(saved){if(!next.has(page)&&next.size>=100)throw new Error('حُفظت 100 علامة. أزل علامة قبل إضافة أخرى.');next.add(page);}
    else next.delete(page);
    return [...next].sort((a,b)=>a-b);
  };
  const open=()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('explapp-trial-pdf-reader-shelf',1);
    r.onupgradeneeded=()=>{
      for (const name of stores) if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name);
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
  async function importBook(file,{legacy=false,page=1,validate,stillCurrent=()=>true}={}){
    if(!(file instanceof Blob)||file.size===0||(!legacy&&file.size>maxBytes))throw new Error('اختر ملف PDF غير فارغ بحجم لا يتجاوز 64 ميغابايت.');
    const signature=new TextDecoder().decode(await file.slice(0,1024).arrayBuffer());
    if(!signature.includes('%PDF-'))throw new Error('الملف المحدد ليس PDF صالحًا.');
    const largeLegacy=legacy&&file.size>maxBytes;
    const data=largeLegacy?null:await file.arrayBuffer();
    if(!stillCurrent())return null;
    const id=largeLegacy?'legacy-existing':Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
    if(!stillCurrent())return null;
    if(!legacy){
      // Recognition of a PDF header alone cannot make a book readable.
      if(typeof validate!=='function')throw new Error('لم يُحفظ الملف: تعذّر التحقق منه.');
      await validate(data);
      if(!stillCurrent())return null;
    }
    return transact(stores,'readwrite',async t=>{
      const meta=t.objectStore('shelf');
      const old=await request(meta.get(id));
      if(!stillCurrent())return null;
      if(old)return old;
      const next={id,name:String(file.name||'كتاب PDF'),size:file.size,page:cleanPage(page),updated:Date.now(),legacy};
      if(!legacy)t.objectStore('shelf-files').put(file,id);
      meta.put(next,id);
      return next;
    });
  }
  const list=()=>transact(['shelf'],'readonly',async t=>(await request(t.objectStore('shelf').getAll())).sort((a,b)=>b.updated-a.updated||a.name.localeCompare(b.name,'ar')));
  async function get(id){
    const item=await transact(stores,'readonly',async t=>{
      const meta=await request(t.objectStore('shelf').get(id));
      if(!meta)return null;
      const file=meta.legacy?null:await request(t.objectStore('shelf-files').get(id));
      return {meta,file};
    });
    if(item?.meta?.legacy){
      const db=await openLegacy();
      try{item.file=await request(db.transaction('books').objectStore('books').get('current'))}finally{db.close()}
    }
    return item?.file?item:null;
  }
  const openLegacy=()=>new Promise((ok,fail)=>{
    const r=indexedDB.open('explapp-trial-pdf-reader-notes',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('books');
    r.onsuccess=()=>ok(r.result);
    r.onerror=()=>fail(r.error);
  });
  const remember=(id,page)=>transact(['shelf'],'readwrite',async t=>{
    const s=t.objectStore('shelf'),item=await request(s.get(id));
    if(item)s.put({...item,page:cleanPage(page),updated:Date.now()},id);
  });
  const bookmarks=id=>transact(['shelf'],'readonly',async t=>{
    const item=await request(t.objectStore('shelf').get(id));
    return Array.isArray(item?.bookmarks)?item.bookmarks.filter(value=>Number.isSafeInteger(value)&&value>0):[];
  });
  const setBookmark=(id,page,saved)=>transact(['shelf'],'readwrite',async t=>{
    const store=t.objectStore('shelf'),item=await request(store.get(id));
    if(!item)throw new Error('الكتاب غير محفوظ في المكتبة.');
    const next=updateBookmarks(item.bookmarks,page,saved);
    store.put({...item,bookmarks:next},id);
    return next;
  });
  return {openLegacy,importBook,list,get,remember,cleanPage,maxBytes,bookmarks,setBookmark,updateBookmarks};
})();
if(typeof module==='object'&&module.exports)module.exports=PdfShelf;
