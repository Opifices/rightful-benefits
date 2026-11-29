#!/usr/bin/env python3
"""Additional UI regression tests. Inline preview; not a Firebase or secure-storage test."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium');args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'preview'
with sync_playwright() as p:
 b=p.chromium.launch(**({'executable_path':args.chromium} if args.chromium else {}),headless=True,args=['--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1360,'height':1000});errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
 dialogs=[];accept=True
 def handle(d):
  dialogs.append(d.message)
  if accept:d.accept()
  else:d.dismiss()
 page.on('dialog',handle)
 page.set_content('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>');page.add_style_tag(content=(root/'assets/rightful-v3.css').read_text());page.add_script_tag(content=(root/'assets/rightful-v3.js').read_text(),type='module')
 demo=page.get_by_role('button',name='María: October payslip');demo.wait_for();demo.hover();assert demo.evaluate("""e=>{const c=getComputedStyle(e);const L=s=>s.match(/[\\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);const a=L(c.color),b=L(c.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}""")>=4.5;print('PASS demo hover contrast')
 demo.click();page.wait_for_function("document.activeElement?.textContent==='Evidence & eligibility pathways'");print('PASS demo navigation focuses results heading')
 accept=False;page.get_by_role('button',name='Compare income routes').click();assert dialogs and 'Replace the current working session' in dialogs[-1];assert page.get_by_text('The document covers a different period.').is_visible();print('PASS cancel case replacement preserves working data')
 accept=True;page.get_by_role('button',name='Compare income routes').click();assert page.get_by_text('The current-year route passes preliminary screening.').is_visible();print('PASS alternate case has distinct finding')
 page.get_by_role('button',name='Review household income').click();income=page.locator('[id="fact-income.priorYearAnnual"]');assert income.evaluate('e=>e===document.activeElement');income.fill('-1');assert income.input_value()=='-1' and income.get_attribute('aria-invalid')=='true';assert page.get_by_text('Invalid value. Screening treats this fact as unknown.').is_visible();page.get_by_role('button',name='03 Evidence & routes').click();assert page.get_by_text('Prior calendar year:').is_visible();assert page.get_by_text('Not determined',exact=True).is_visible();print('PASS invalid money remains visible but excluded from screening')
 page.get_by_role('button',name='Review household income').click();income.fill('0');assert income.get_attribute('aria-invalid') is None;page.get_by_role('button',name='03 Evidence & routes').click();assert page.get_by_text('Declared',exact=True).count()==2;print('PASS valid zero is retained')
 page.get_by_role('button',name='See action plan').click();assert not page.locator('.sheet').is_visible();page.get_by_role('button',name='Show summary').click();assert page.locator('.sheet').is_visible();print('PASS printable summary starts collapsed and can open')
 page.get_by_text('Session storage',exact=True).click();accept=False;page.get_by_role('button',name='Restore saved session').click();assert 'Replace the current working session' in dialogs[-1];assert page.locator('.sheet').is_visible();print('PASS restore cancellation leaves current session untouched')
 page.get_by_text('Session storage',exact=True).click();accept=True;page.get_by_role('button',name='New blank session').click();assert not page.get_by_text('Fictional session',exact=True).is_visible();assert income.input_value()=='';assert page.get_by_text('Blank session started.',exact=False).is_visible();print('PASS start blank clears synthetic state and invalid drafts')
 page.locator('details.fact-group').filter(has_text='Application').locator('summary').click();page.locator('[id="fact-application.date"]').fill('2026-11-21');page.get_by_role('button',name='02 Documents').click();assert page.get_by_text('Add a document or continue without one.').is_visible();assert page.get_by_role('button',name='Add document manually').is_enabled();print('PASS manual document entry remains available without AI')
 page.get_by_role('button',name='Add document manually').click();confirm=page.get_by_role('button',name='Confirm document');assert page.get_by_label('Period start').input_value()=='' and not confirm.is_enabled();print('PASS manual document does not invent a date')
 page.get_by_label('Period start').fill('2026-10-01');page.get_by_label('Period end').fill('2026-10-31');page.get_by_label('Document amount in euros').fill('890.001');assert not confirm.is_enabled();page.get_by_label('Document amount in euros').fill('890');assert confirm.is_enabled();confirm.click();assert page.get_by_text('Confirmed documents (1)').is_visible();page.get_by_role('button',name='Remove',exact=True).click();assert page.get_by_text('Confirmed documents (0)').is_visible();print('PASS manual document validates cents, confirms and removes')
 page.set_viewport_size({'width':390,'height':844});page.get_by_text('Session storage',exact=True).click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('PASS mobile storage controls fit viewport')
 assert not errors,errors;print('PASS no JavaScript errors in additional UI tests');b.close()
