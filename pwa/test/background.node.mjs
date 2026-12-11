import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').match(/<script type="module">([\s\S]+?)<\/script>/)[1].replace(/\bhome\(\);\s*$/,'globalThis.app={state,speakFrom,home};');
function app(fetcher, confirms=true){
 const dom=new Map();const callbacks={};const voices=[];
 const element=id=>{
  if(!dom.has(id))dom.set(id,{textContent:'',value:'pdf',classList:{add(){},toggle(){},remove(){}},removeAttribute(){},addEventListener(){}});
  return dom.get(id);
 };
 const synth={resume(){},cancel(){},speak(u){voices.push(u.text);}};
 const sandbox={document:{getElementById:element,querySelector:()=>null,addEventListener:(name,fn)=>callbacks[name]=fn},window:{scrollTo(){},addEventListener:(name,fn)=>callbacks[name]=fn,speechSynthesis:synth,confirm:()=>confirms},navigator:{},AbortController,fetch:fetcher,localStorage:{},speechSynthesis:synth,SpeechSynthesisUtterance:function (text){this.text=text},clearTimeout,setTimeout};
 vm.runInNewContext(source,sandbox);
 const file={name:'private.pdf',size:128,lastModified:1};
 Object.assign(sandbox.app.state,{pdf:{numPages:3},file,page:1,text:'This is a private reading sample.',textIdentity:{file,page:1,seq:0}});
 return {...sandbox.app,element,callbacks,voices};
}
test('reading aloud does not send PDF text to the translation service',async()=>{
 const calls=[];const a=app(url=>{calls.push(url);return Promise.resolve({ok:true,json:async()=>({responseData:{translatedText:'demo'}})});});
 a.speakFrom();
 await new Promise(resolve=>setTimeout(resolve,80));
 assert.deepEqual(a.voices,['This is a private reading sample.']);
 assert.equal(calls.length,0);
});
test('declining translation keeps the PDF text on-device', async()=>{
 let calls=0;
 const a=app(async()=>{calls++;return {ok:true,json:async()=>({responseData:{translatedText:'demo'}})};},false);
 await a.element('translate').onclick();
 assert.equal(calls,0);
});
test('backgrounding cancels explicit translation without saving or displaying a stale result',async()=>{
 let resolveFetch;let signal;
 const a=app((_url,opts)=>{signal=opts.signal;return new Promise(resolve=>resolveFetch=resolve);});
 const pending=a.element('translate').onclick();
 a.callbacks.pagehide();
 resolveFetch({ok:true,json:async()=>({responseData:{translatedText:'stale result'}})});
 await pending;
 assert.equal(signal?.aborted,true);
 assert.equal(a.state.translations.size,0);
 assert.notEqual(a.element('translation').textContent,'stale result');
 assert.equal(a.element('translate').disabled,false);
});
test('a temporary server error serves the installed reader shell',async()=>{
 const events={};const shell=new Response('installed reader');
 vm.runInNewContext(fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{
  self:{location:{origin:'https://test.local'},registration:{scope:'https://test.local/pwa/'},addEventListener:(name,fn)=>events[name]=fn},
  caches:{open:async()=>({match:async id=>id==='./index.html'?shell:undefined})},
  fetch:async()=>new Response('maintenance',{status:503}),URL,Response,Request:class{},
 });
 const request={url:'https://test.local/pwa/',mode:'navigate',method:'GET'};
 assert.equal(await new Promise(resolve=>events.fetch({request,respondWith:resolve})),shell);
});

test('navigation immediately invalidates previous text, including when rendering fails',async()=>{
 let calls=0,rejectPage;
 const a=app(async()=>{calls++;return {ok:true,json:async()=>({responseData:{translatedText:'wrong page'}})};});
 a.state.pdf.getPage=()=>new Promise((_resolve,reject)=>{rejectPage=reject});
 const navigation=a.element('next').onclick();
 assert.equal(a.state.page,2);
 await a.element('translate').onclick();
 a.speakFrom();
 assert.equal(calls,0,'never export text belonging to the previous page');
 assert.deepEqual(a.voices,[]);
 rejectPage(Error('page unavailable'));
 await navigation;
 await a.element('translate').onclick();
 assert.equal(calls,0,'never export stale text when extraction fails');
});
test('translation refuses text after a file changes even on the same page',async()=>{
 let calls=0;
 const a=app(async()=>{calls++;return {ok:true,json:async()=>({responseData:{translatedText:'wrong book'}})};});
 a.state.file={name:'replacement.pdf'};
 await a.element('translate').onclick();
 assert.equal(calls,0,'never export text belonging to the previous book');
});
