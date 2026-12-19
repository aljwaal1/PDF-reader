from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from reportlab.pdfgen.canvas import Canvas
import base64, os, subprocess, tempfile
from urllib.parse import urlsplit
tmp=tempfile.TemporaryDirectory()
root=Path(tmp.name)
repo=Path(__file__).resolve().parents[2]
app_path='pwa/'
web_root=repo
if os.environ.get('PAGES_STAGE')=='1':
 web_root=root/'site'
 web_root.mkdir()
 app_path='explapp-ios-trials/pdf-reader/'
 output=web_root/app_path
 output.parent.mkdir()
 subprocess.run(['node',str(repo/'pwa'/'stage-ios-pages.cjs'),str(output)],check=True)

pdfs=[root/'legacy-ledger.pdf',root/'new-audit.pdf']
for n,path in enumerate(pdfs):
 can=Canvas(str(path))
 for m in range(1,4):
  can.drawString(100,650,f'Book {n} page {m}, accounting and audit examples')
  can.showPage()
 can.save()
locked=root/'password-protected.pdf'
can=Canvas(str(locked),encrypt='local-fixture-pass')
can.drawString(100,650,'Password protected fixture')
can.showPage()
can.save()
invalid=root/'broken-header.pdf'
invalid.write_bytes(b'%PDF-1.7\nThis file has no PDF objects and cannot open.')
class ReaderServer(SimpleHTTPRequestHandler):
 worker_version = None
 def do_GET(self):
  if urlsplit(self.path).path == '/seed':
   self.send_response(200)
   self.send_header('Content-Type','text/html; charset=utf-8')
   self.end_headers()
   self.wfile.write(b'<!doctype html><title>Same-origin fixture</title>')
   return
  if self.worker_version and urlsplit(self.path).path == f'/{app_path}sw.js':
   raw=(repo/'pwa'/'sw.js').read_text().replace('v34-ios-reminders',self.worker_version).encode()
   self.send_response(200)
   self.send_header('Content-Type','application/javascript')
   self.send_header('Cache-Control','no-store')
   self.end_headers()
   self.wfile.write(raw)
   return
  super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(ReaderServer,directory=web_root))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
seed=base64.b64encode(pdfs[0].read_bytes()).decode()
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_EXEC']} if os.environ.get('CHROMIUM_EXEC') else {}),args=['--no-sandbox'])
 for w in [320,390]:
  ReaderServer.worker_version=None
  ctx=b.new_context(viewport={'width':w,'height':820},is_mobile=True,has_touch=True,color_scheme='dark');pg=ctx.new_page();errors=[]; requests=[]
  pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('request',lambda req:requests.append(req.url))
  pg.goto(base+'seed')
  pg.evaluate('''(b64)=>new Promise((ok,no)=>{const r=indexedDB.open('pdf-reader',1);r.onupgradeneeded=()=>r.result.createObjectStore('books');r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('books','readwrite'),store=tx.objectStore('books'),bytes=Uint8Array.from(atob(b64),x=>x.charCodeAt(0));store.put(new File([bytes],'legacy-ledger.pdf',{type:'application/pdf',lastModified:1}),'current');store.put('ملاحظة سابقة',JSON.stringify(['page-note-v1','legacy-ledger.pdf',bytes.length,1,2]));localStorage.lastPage=2;tx.oncomplete=()=>{db.close();ok()}}})''',seed)
  pg.goto(base+app_path);pg.wait_for_function('!!navigator.serviceWorker.controller')
  assert pg.evaluate("async () => (await navigator.serviceWorker.getRegistration()).scope") == base+app_path
  sibling=ctx.new_page()
  sibling.goto(base+'seed')
  assert sibling.evaluate("navigator.serviceWorker.controller === null")
  sibling.close()
  expect(pg.locator('#empty')).to_be_visible()
  expect(pg.locator('#bookShelf li')).to_have_count(0)
  pg.locator('#file').set_input_files(str(pdfs[0]))
  expect(pg.locator('#pageBadge')).to_have_text('1 / 3')
  expect(pg.locator('#pageBadge')).to_be_enabled()
  pg.locator('#next').click()
  expect(pg.locator('#pageBadge')).to_have_text('2 / 3')
  expect(pg.locator('#pageBadge')).to_be_enabled()
  expect(pg.locator('#translation')).not_to_contain_text('ملاحظة سابقة')
  pg.locator('#translate').click()
  pg.locator('#noteEditor').fill('ملاحظة النسخة التجريبية')
  pg.locator('#noteForm button[type=submit]').click()
  expect(pg.locator('#translation')).to_contain_text('ملاحظة النسخة التجريبية')
  ctx.set_offline(True)
  pg.locator('#file').set_input_files(str(invalid))
  expect(pg.locator('#readerStatus')).to_contain_text('لم يُحفظ')
  expect(pg.locator('#readerName')).to_have_text('legacy-ledger.pdf')
  expect(pg.locator('#pageBadge')).to_have_text('2 / 3')
  expect(pg.locator('#translation')).to_contain_text('ملاحظة النسخة التجريبية')
  pg.locator('#back').click()
  expect(pg.locator('#bookShelf li')).to_have_count(1)
  pg.locator('#file').set_input_files(str(invalid))
  expect(pg.locator('#shelfStatus')).to_contain_text('لم يُحفظ')
  expect(pg.locator('#bookShelf li')).to_have_count(1)
  pg.locator('#file').set_input_files(str(locked))
  expect(pg.locator('#shelfStatus')).to_contain_text('محمي بكلمة مرور')
  expect(pg.locator('#bookShelf li')).to_have_count(1)
  pg.reload(wait_until='domcontentloaded')
  expect(pg.locator('#bookShelf li')).to_have_count(1)
  expect(pg.locator('#bookName')).to_have_text('legacy-ledger.pdf')
  pg.locator('#file').set_input_files(str(pdfs[1]));expect(pg.locator('#readerName')).to_have_text('new-audit.pdf');expect(pg.locator('#pageBadge')).to_have_text('1 / 3');expect(pg.locator('#pageBadge')).to_be_enabled()
  pg.locator('#next').click();expect(pg.locator('#pageBadge')).to_have_text('2 / 3');expect(pg.locator('#pageBadge')).to_be_enabled()
  pg.locator('#next').click();expect(pg.locator('#pageBadge')).to_have_text('3 / 3');expect(pg.locator('#pageBadge')).to_be_enabled()
  pg.locator('#translate').click();pg.locator('#noteEditor').fill('ملاحظة كتاب التدقيق');pg.locator('#noteForm button[type=submit]').click();expect(pg.locator('#translation')).to_contain_text('ملاحظة كتاب التدقيق')
  pg.locator('#back').click();expect(pg.locator('#bookShelf li')).to_have_count(2)
  pg.locator('#shelfSearch').fill('legacy');expect(pg.locator('#bookShelf li:visible')).to_have_count(1)
  pg.get_by_role('button',name='فتح legacy-ledger.pdf').click();expect(pg.locator('#pageBadge')).to_have_text('2 / 3');expect(pg.locator('#translation')).to_contain_text('ملاحظة النسخة التجريبية')
  pg.reload(wait_until='domcontentloaded');expect(pg.locator('#bookShelf li')).to_have_count(2)
  pg.get_by_role('button',name='فتح new-audit.pdf').click();expect(pg.locator('#pageBadge')).to_have_text('3 / 3');expect(pg.locator('#translation')).to_contain_text('ملاحظة كتاب التدقيق')
  pg.locator('#openNotebook').click()
  expect(pg.locator('#notebookList')).to_contain_text('ملاحظة كتاب التدقيق')
  expect(pg.locator('#notebookList')).not_to_contain_text('ملاحظة النسخة التجريبية')
  pg.locator('#notebookSearch').fill('not a note')
  expect(pg.locator('#notebookStatus')).to_contain_text('لا توجد نتائج')
  pg.locator('#notebookSearch').fill('التدقيق')
  expect(pg.locator('#notebookList li')).to_have_count(1)
  exported=pg.locator('#notebookDownload').evaluate('(el)=>fetch(el.href).then(r=>r.text())')
  assert 'ملاحظة كتاب التدقيق' in exported and 'ملاحظة النسخة التجريبية' not in exported
  pg.get_by_role('button',name='فتح الصفحة 3').click()
  expect(pg.locator('#notebookDialog')).not_to_be_visible()
  expect(pg.locator('#pageBadge')).to_have_text('3 / 3')

  pg.locator('#file').set_input_files(str(pdfs[1]));expect(pg.locator('#pageBadge')).to_have_text('3 / 3');expect(pg.locator('#pageBadge')).to_be_enabled()
  pg.locator('#back').click();expect(pg.locator('#bookShelf li')).to_have_count(2)
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert pg.evaluate("() => new Promise((ok, no)=>{const r=indexedDB.open('pdf-reader',1);r.onsuccess=()=>{const db=r.result;ok(db.version===1 && localStorage.lastPage==='2');db.close()};r.onerror=()=>no(r.error)})")
  assert pg.evaluate('''() => new Promise((ok,no)=>{const r=indexedDB.open('explapp-trial-pdf-reader-shelf',1);r.onerror=()=>no(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction(['shelf','shelf-files']);const a=tx.objectStore('shelf').getAll(),b=tx.objectStore('shelf-files').count();tx.oncomplete=()=>{db.close();ok(a.result.length===2&&b.result===2&&a.result.every(row=>row.name!=='broken-header.pdf'))};tx.onabort=()=>no(tx.error)}})''')
  ctx.set_offline(False)
  pg.get_by_role('button',name='فتح new-audit.pdf').click()
  expect(pg.locator('#pageBadge')).to_be_enabled()
  assert pg.locator('#layoutSelect').evaluate('(el)=>parseFloat(getComputedStyle(el).fontSize) >= 16')
  assert pg.locator('body').evaluate("(el)=>getComputedStyle(el).backgroundColor==='rgb(16, 24, 39)'")
  assert pg.locator('link[rel=apple-touch-icon]').get_attribute('sizes')=='180x180'
  pg.locator('#translate').click()
  pg.locator('#noteEditor').fill('مسودة مفتوحة قبل التحديث')
  peer=ctx.new_page()
  peer.goto(base+app_path)
  peer.wait_for_function("!!navigator.serviceWorker.controller")
  pg.evaluate("caches.open('different-app-cache')")
  ReaderServer.worker_version='v34-test-update'
  peer.evaluate("async ()=> (await navigator.serviceWorker.getRegistration()).update()")
  peer.get_by_role('button',name='تفعيل التحديث').click()
  expect(pg.locator('#readerUpdate')).to_contain_text('تم تفعيل التحديث')
  expect(pg.locator('#noteEditor')).to_have_value('مسودة مفتوحة قبل التحديث')
  pg.locator('#noteForm button[type=submit]').click()
  expect(pg.locator('#translation')).to_contain_text('مسودة مفتوحة قبل التحديث')
  assert pg.evaluate("async ()=> (await caches.keys()).includes('different-app-cache')")
  ctx.set_offline(True)
  pg.get_by_role('button',name='إعادة تحميل').click()
  expect(pg.locator('#bookShelf li')).to_have_count(2)
  pg.get_by_role('button',name='فتح new-audit.pdf').click()
  expect(pg.locator('#translation')).to_contain_text('مسودة مفتوحة قبل التحديث')
  print('PASS',w,'dark mode, 16px select, icon, update between tabs, no forced reload, saved note offline',flush=True)
  assert not errors,errors
  assert all(x.startswith((base,'blob:'+base)) for x in requests),requests
  print('PASS',w,'invalid and password-protected PDFs rejected before saving; original DB ignored and legacy key preserved, 2 distinct PDFs, filter, independent page & note, idempotent import, reload offline',flush=True)
  ctx.close()
 b.close()
