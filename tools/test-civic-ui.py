#!/usr/bin/env python3
"""Check civic theme contrast, responsive layout and all five screens in manual preview."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium');parser.add_argument('--screenshots',type=Path);args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'preview'
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':args.chromium} if args.chromium else {}),headless=True,args=['--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1360,'height':1000});errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 page.set_content('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>');page.add_style_tag(content=(root/'assets/rightful-v3.css').read_text());page.add_script_tag(content=(root/'assets/rightful-v3.js').read_text(),type='module')
 page.get_by_role('button',name='María: October payslip').wait_for()
 def shot(name):
  if args.screenshots:
   args.screenshots.mkdir(parents=True,exist_ok=True);page.evaluate('window.scrollTo(0,0)');page.mouse.move(0,0);page.screenshot(path=args.screenshots/(name+'.png'),full_page=False)
 shot('household-desktop')
 page.get_by_role('button',name='María: October payslip').click();shot('evidence-viewport')
 for name in ['02 Documents','04 Action plan','05 Privacy audit']:
  page.get_by_role('button',name=name).click();shot(name[3:].lower().replace(' ','-')+'-desktop')
 page.get_by_role('link',name='Law editor').click();page.get_by_role('heading',name='Rule editor').wait_for();shot('editor-desktop')
 page.get_by_role('link',name='Family workspace').click()
 for width in [320,390,768,1024,1360]:
  page.set_viewport_size({'width':width,'height':900})
  for name in ['01 Household','02 Documents','03 Evidence & routes','04 Action plan','05 Privacy audit']:
   page.get_by_role('button',name=name).click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,name)
  page.get_by_role('link',name='Law editor').click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,'editor');page.get_by_role('link',name='Family workspace').click()
  print('PASS all six screens at',width,'px')
 page.set_viewport_size({'width':1360,'height':1000});page.get_by_role('button',name='03 Evidence & routes').click()
 # Contrast of foreground against nearest opaque background; checks representative visible text and controls.
 check=page.evaluate('''() => {const L=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);return [...document.querySelectorAll('.top a,.brand,.hero h1,.hero-actions button,.hero-actions small,.steps button,.screening-notice,.insight h3,.insight p,.v-PENDING,.s-NOT_MET_BY_RULE,.section-heading button')].filter(e=>e.getClientRects().length&&!e.disabled).map(e=>{let p=e,bg;while(p){bg=getComputedStyle(p).backgroundColor;if(!bg.startsWith('rgba')||!bg.endsWith(', 0)'))break;p=p.parentElement;}const a=L(getComputedStyle(e).color),b=L(bg||'rgb(255,255,255)');return {text:e.textContent.slice(0,65),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})}''')
 assert all(x['ratio']>=4.5 for x in check),check
 print('PASS representative foreground contrast >= 4.5:1 for',len(check),'visible elements')
 assert not errors,errors;print('PASS no page errors');b.close()
