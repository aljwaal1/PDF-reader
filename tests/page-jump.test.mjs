import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../pwa/index.html',import.meta.url),'utf8');
const source=name=>html.match(new RegExp('(?:async )?function '+name+'\\([^\\n]+\\n[\\s\\S]*?\\n\\}'))?.[0];
test('reader accepts only safe one-based page numbers in supported scripts',()=>{
  const parse=vm.runInNewContext(source('parseJumpPage')+';parseJumpPage');
  for(const [input,page] of [['١',1],['۰۲',2],[' 5 ',5],['0',null],['5.0',null],['۱e0',null],['6',null],['2-4',null],['+1',null],['-1',null],['',null],['9007199254740999',null]])assert.equal(parse(input,5),page,input);
});
test('busy, invalid and current-page jumps do nothing; valid jump preserves prior offset before changing page',async()=>{
  const trace=[],state={pdf:{numPages:5},page:2},translation={textContent:'old page'};
  const sandbox={busy:true,state,$:()=>translation,stopSpeech:reset=>trace.push(['speech',state.page,reset]),cancelTranslation:()=>trace.push(['cancel',state.page]),refreshPageJump:()=>trace.push(['navigation',state.page]),renderPage:async()=>trace.push(['render',state.page]),window:{scrollTo:()=>{}}};
  const jump=vm.runInNewContext(source('goToPage')+';goToPage',sandbox);
  await jump(4);sandbox.busy=false;
  await jump(0);await jump(6);await jump(2);
  assert.deepEqual(trace,[]);
  assert.equal(translation.textContent,'old page');
  await jump(4);
  assert.deepEqual(trace,[['speech',2,false],['cancel',2],['navigation',4],['render',4]]);
  assert.equal(translation.textContent,'');
});
test('jump control stays a labeled native form and prev/next use the same navigation path',()=>{
  assert.match(html,/<form id="pageJump"/);
  assert.match(html,/<label for="pageJumpInput">/);
  assert.match(html,/<input id="pageJumpInput"[^>]+ inputmode="numeric"/);
  assert.match(html,/<input id="pageJumpInput"[^>]+ aria-describedby="pageJumpHelp"/);
  assert.match(html,/\$\('prev'\)\.onclick=\(\)=>void goToPage\(state\.page-1\)/);
  assert.match(html,/\$\('next'\)\.onclick=\(\)=>void goToPage\(state\.page\+1\)/);
});
