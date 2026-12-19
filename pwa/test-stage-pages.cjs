const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,readdirSync,readFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {spawnSync}=require('node:child_process');
const cli=join(__dirname,'stage-ios-pages.cjs');
const build=out=>spawnSync(process.execPath,[cli,out],{encoding:'utf8'});
function fixture(t){
 const temp=mkdtempSync(join(tmpdir(),'pdf-pages-test-'));
 t.after(()=>rmSync(temp,{recursive:true,force:true}));
 return temp;
}
test('stages only the offline iOS app, with a relocatable manifest and no workflows',t=>{
 const output=join(fixture(t),'site');
 const result=build(output);
 assert.equal(result.status,0,result.stderr);
 const files=readdirSync(output,{recursive:true}).map(String);
 const sw=readFileSync(join(output,'sw.js'),'utf8');
 const shell=sw.match(/const ASSETS = new Set\(\[([\s\S]+?)\]\.map/)[1];
 for(const [,asset] of shell.matchAll(/'([^']+)'/g)){
  assert.deepEqual(readFileSync(join(output,asset)),readFileSync(join(__dirname,asset)));
 }
 assert.deepEqual(files.filter(f=>/test|\.github|\.dart|android|flutter/i.test(f)),[]);
 assert.ok(files.includes('.nojekyll'));
 assert.ok(files.includes('vendor/pdf/LICENSE'));
 const manifest=JSON.parse(readFileSync(join(output,'manifest.json'),'utf8'));
 for(const name of ['id','scope','start_url']){
  const resolved=new URL(manifest[name],'https://example.github.io/ios-review/pdf-reader/');
  assert.ok(resolved.pathname.startsWith('/ios-review/pdf-reader/'),name);
 }
});
test('refuses to overwrite any existing folder or write within the checkout',t=>{
 assert.match(build(fixture(t)).stderr,/already exists/);
 assert.match(build(join(__dirname,'must-not-create')).stderr,/outside the checkout/);
});
