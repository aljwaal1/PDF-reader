const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const path=require('node:path');
const read=name=>readFileSync(path.join(__dirname,name),'utf8');
test('reader loads the shared shell, update UI and install icon offline',()=>{
 const html=read('index.html'), sw=read('sw.js');
 for(const asset of ['explapp-base.v1.css','explapp-ui.v1.mjs','reader-ios.v1.css','apple-touch-icon.png']){
  assert.ok(html.includes(asset),asset+' is not linked from the reader');
  assert.ok(sw.includes(asset),asset+' is not precached');
  assert.ok(existsSync(path.join(__dirname,asset)),asset+' is missing');
 }
 assert.match(html,/installUpdates\(\{/);
 assert.match(html,/canLeave:.*noteDialog/);
 assert.match(html,/rel="apple-touch-icon"/);
 assert.match(read('reader-ios.v1.css'),/font-size:\s*16px/);
 assert.match(read('reader-ios.v1.css'),/prefers-color-scheme:\s*dark/);
});
test('a new worker waits and cache cleanup is scoped to this reader',()=>{
 const sw=read('sw.js');
 assert.match(sw,/const APP_ID = 'pdf-reader-ios-preview'/);
 assert.match(sw,/SCOPE.href/);
 assert.doesNotMatch(sw,/skipWaiting\(\)[\s\S]*addEventListener\('message'/);
 assert.match(sw,/EXPLAPP_ACTIVATE/);
 assert.match(sw,/startsWith\(PREFIX\)/);
});
test('staging ignores production databases and keys and installs with a distinct name',()=>{
 const dbs=Array.from(read('pdf-shelf.js').matchAll(/indexedDB\.open\('([^']+)'/g),x=>x[1]);
 assert.deepEqual(dbs,['explapp-trial-pdf-reader-shelf','explapp-trial-pdf-reader-notes']);
 const html=read('index.html');
 assert.doesNotMatch(html,/localStorage\.lastPage|PdfShelf\.importBook\(f,\{legacy:true/);
 assert.match(html,/explapp-trial-reading-position/);
 assert.equal(JSON.parse(read('manifest.json')).id,'./ios-trial-reader-v1');
});
