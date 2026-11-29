#!/usr/bin/env python3
"""Chromium smoke on a routed loopback origin. No real Firebase or network calls.
Run with installed Python Playwright and Chromium; tests IndexedDB/WebCrypto/Web Locks.
"""
from pathlib import Path
import argparse,mimetypes
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium');args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'preview';url='http://localhost:8765/'
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':args.chromium} if args.chromium else {}),headless=True,args=['--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':1360,'height':1000});errors=[]
 def intercept(route):
  path=route.request.url[len(url):].split('?')[0];f=root/(path or 'index.html')
  if f.is_file() and f.resolve().is_relative_to(root):route.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
  else:route.fulfill(status=404,body='Not found')
 ctx.route(url+'**',intercept)
 def open_page():
  page=ctx.new_page();page.on('pageerror',lambda e: errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.goto(url);page.get_by_role('button',name='María: October payslip').wait_for();return page
 a=open_page();assert a.evaluate('isSecureContext && !!crypto.subtle && !!navigator.locks');print('PASS secure loopback origin, WebCrypto and Web Locks')
 a.get_by_role('button',name='María: October payslip').click();a.get_by_text('Session storage',exact=True).click();a.get_by_role('button',name='Save encrypted (with consent)').click();a.get_by_role('button',name='Save encrypted (with consent)').wait_for(state='visible');a.wait_for_function("!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Save encrypted')).disabled")
 raw=a.evaluate('''async()=>{const req=indexedDB.open('rightful-vault',1);const db=await new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=fail});const read=store=>new Promise((ok,fail)=>{const r=db.transaction(store).objectStore(store).get('current');r.onsuccess=()=>ok(r.result);r.onerror=fail});const key=await read('keys'),rec=await read('sessions');db.close();return {extractable:key.extractable,ciphertext:rec.ciphertext.byteLength,keys:Object.keys(rec)}}''');assert raw['extractable'] is False and raw['ciphertext']>0 and set(raw['keys'])=={'iv','ciphertext','savedAt'};print('PASS persisted non-extractable key and ciphertext record')
 c=open_page();c.get_by_text('Session storage',exact=True).click();c.get_by_role('button',name='Restore saved session').click();c.get_by_text('Fictional session',exact=True).wait_for();c.get_by_role('button',name='03 Evidence & routes').click();assert c.locator('.coverage-value').all_text_contents()==['0 / 365 days','31 / 325 days'];print('PASS saved session restored in second tab')
 c.get_by_role('button',name='Delete session & saved copy').click();c.wait_for_function("!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Delete session & saved copy')).disabled");assert c.evaluate("indexedDB.databases().then(d=>!d.some(x=>x.name==='rightful-vault'))");a.get_by_role('button',name='Restore saved session').click();a.get_by_role('alert').filter(has_text='No readable saved session').wait_for();print('PASS deletion from second tab removes stored key/data and prevents restore')
 assert not errors,errors;print('PASS no JavaScript errors during storage flow');b.close()
