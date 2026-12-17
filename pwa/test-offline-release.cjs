const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {test}=require('node:test');
const assert=require('node:assert/strict');
let read=name=>readFileSync(join(__dirname,name),'utf8');
test('reader shell preloads the local PDF engine and worker',()=>{
  const html=read('index.html'),sw=read('sw.js');
  for(const name of ['pdf.min.mjs','pdf.worker.min.mjs']){
    assert.ok(existsSync(join(__dirname,'vendor/pdf',name)),name);
    assert.ok(html.includes('./vendor/pdf/'+name));
    assert.ok(sw.includes('vendor/pdf/'+name));
  }
  assert.ok(sw.includes('theme.css'));
});
test('reading and annotations do not send page contents to an external translator',()=>{
  const html=read('index.html');
  assert.ok(!html.includes('api.mymemory.translated.net'));
  assert.match(html,/id="noteEditor"/);
  assert.match(html,/id="noteForm"/);
  assert.match(html,/isEvalSupported:false/);
});
