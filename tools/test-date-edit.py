#!/usr/bin/env python3
"""Date editing regression against the included manual preview or a served build."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium');parser.add_argument('--url');args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'preview'
with sync_playwright() as p:
 opts={'headless':True,'args':['--disable-dev-shm-usage']}
 if args.chromium: opts['executable_path']=args.chromium
 b=p.chromium.launch(**opts);page=b.new_page(viewport={'width':1360,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 if args.url: page.goto(args.url,wait_until='networkidle')
 else:
  page.set_content('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>');page.add_style_tag(content=(root/'assets/rightful-v3.css').read_text());page.add_script_tag(content=(root/'assets/rightful-v3.js').read_text(),type='module')
 page.get_by_role('button',name='Compare income routes').click()
 page.get_by_role('button',name='01 Household').click()
 for group in ['Application','Assets']:
  detail=page.locator('details.fact-group').filter(has=page.get_by_text(group,exact=True));
  if not detail.evaluate('e=>e.open'): detail.locator('summary').click()
 f=lambda key:page.locator(f'[id="fact-{key}"]')
 date=f('application.date');prior=f('income.priorYearAnnual');current=f('income.currentYearMonthlyAverage');net=f('assets.priorYearNet');noncorp=f('assets.priorYearNonCorporate')
 assert [x.input_value() for x in [prior,current,net,noncorp]]==['21000','890','1200','1200']
 date.fill('');assert [x.input_value() for x in [prior,current,net,noncorp]]==['21000','890','1200','1200']
 page.get_by_role('button',name='03 Evidence & routes').click();assert page.get_by_text('Confirm a supported application date').is_visible();print('PASS blank date blocks conclusions without losing amounts')
 page.get_by_role('button',name='01 Household').click();date.fill('2026-11-21');assert current.input_value()=='890';print('PASS restoring same date preserves current-year amount')
 date.fill('');date.fill('2026-11-22');assert [x.input_value() for x in [prior,current,net,noncorp]]==['21000','','1200','1200'];assert f('household.singleParentConfirmed').input_value()=='';print('PASS same-year date edit preserves annual facts, invalidates reviews')
 date.fill('');date.fill('2027-01-01');assert [x.input_value() for x in [prior,current,net,noncorp]]==['','','',''];print('PASS actual year change invalidates annual facts')
 assert not errors,errors;b.close()
