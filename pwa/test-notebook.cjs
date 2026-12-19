const {test}=require('node:test');
const assert=require('node:assert/strict');
const {range,parseNote,markdown}=require('./reader-notebook.js');
test('identifies exact book and page, rejecting unrelated records',()=>{
 const k=['page-note-v2','abc'];
 const r=range(k);
 assert.ok('["page-note-v2","abc",12]' >= r.lower&&'["page-note-v2","abc",12]' < r.upper);
 assert.ok('["page-note-v2","abcd",12]' >= r.upper);
 assert.deepEqual(parseNote('["page-note-v2","abc",12]','سلام',k),{page:12,text:'سلام'});
 assert.equal(parseNote('["page-note-v2","other",12]','secret',k),null);
 assert.equal(parseNote('["page-note-v2","abc",0]','bad',k),null);
 assert.equal(parseNote('["page-note-v2","abc",12]','  ',k),null);
});
test('exports page order and Arabic text',()=>{
 assert.match(markdown('unit.pdf',[{page:12,text:'ثانية'},{page:1,text:'أولى'}]),/صفحة 1\n\nأولى[\s\S]+صفحة 12\n\nثانية/);
});
