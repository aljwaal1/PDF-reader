const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const get=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
test('multi-book reader isolates trial storage and uses a separate metadata and file store',()=>{
 const html=get('index.html'), mod=get('pdf-shelf.js');
 assert.match(html,/id="bookShelf"/);
 assert.match(mod,/indexedDB\.open\('explapp-trial-pdf-reader-shelf',1\)/);
 assert.match(mod,/\['shelf','shelf-files'\]/);
 assert.doesNotMatch(html,/dbGet\('current'\)/);
 assert.match(get('sw.js'),/pdf-shelf\.js/);
});
test('valid restored pages must be positive safe integers',()=>{
 const {cleanPage}=require('./pdf-shelf.js');
 assert.equal(cleanPage(3),3);assert.equal(cleanPage('007'),7);
 for(const v of [null,0,-1,1.25,NaN,Infinity,9007199254740992,'2.5','x'])assert.equal(cleanPage(v),1);
});
