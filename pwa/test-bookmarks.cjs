const {test}=require('node:test');
const assert=require('node:assert/strict');
const shelf=require('./pdf-shelf.js');
test('bookmarks are unique, sorted, bounded and preserve other saved pages',()=>{
 assert.deepEqual(shelf.updateBookmarks([5,2,2,0,'9',-1],3,true),[2,3,5]);
 assert.deepEqual(shelf.updateBookmarks([1,3,5],3,false),[1,5]);
 assert.throws(()=>shelf.updateBookmarks(Array.from({length:100},(_,i)=>i+1),101,true));
 assert.throws(()=>shelf.updateBookmarks([],0,true));
});
