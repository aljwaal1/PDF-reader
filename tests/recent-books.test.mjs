import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const html=fs.readFileSync(new URL('../pwa/index.html',import.meta.url),'utf8');
function source(name){return html.match(new RegExp('(?:async )?function '+name+'\\([^\\n]*\\n[\\s\\S]*?\\n\\}'))?.[0]||''}
test('content identity, not same filename or metadata, determines the recent book',async()=>{
  assert.ok(source('bookId'));
  const bookId=vm.runInNewContext(source('bookId')+';bookId',{crypto:webcrypto});
  const first=new Uint8Array([0,1,2]),second=new Uint8Array([0,1,3]);
  assert.equal(await bookId(first.buffer),await bookId(first.slice().buffer));
  assert.notEqual(await bookId(first.buffer),await bookId(second.buffer));
});
test('recent order is unique and bounded to 3, with old page not assigned to a different file',()=>{
  assert.ok(source('upsertRecent'));
  const upsert=vm.runInNewContext(source('upsertRecent')+';upsertRecent');
  const originals=[{id:'a',page:25},{id:'b',page:6},{id:'c',page:17}];
  const newest=upsert(originals,{id:'d',page:1});
  assert.equal(JSON.stringify(newest),'[{"id":"d","page":1},{"id":"a","page":25},{"id":"b","page":6}]');
  assert.equal(JSON.stringify(upsert(newest,{id:'b',page:9})),'[{"id":"b","page":9},{"id":"d","page":1},{"id":"a","page":25}]');
  assert.equal(originals[0].page,25);
});
