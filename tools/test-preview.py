#!/usr/bin/env python3
"""Run with Python Playwright and installed Chromium. Inline UI smoke or served URL.
Usage: python tools/test-preview.py [--chromium /path/to/chromium] [--url http://localhost:8080]
Without --url loads local CSS/JS in an isolated blank page, not a production or storage test.
"""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--chromium');parser.add_argument('--url');parser.add_argument('--screenshots',type=Path);args=parser.parse_args()
root=Path(__file__).resolve().parents[1]/'preview'
with sync_playwright() as p:
 opts={'headless':True,'args':['--disable-dev-shm-usage']}
 if args.chromium:opts['executable_path']=args.chromium
 b=p.chromium.launch(**opts);page=b.new_page(viewport={'width':1360,'height':1000});errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.on('dialog',lambda d:d.accept())
 if args.url:page.goto(args.url,wait_until='networkidle')
 else:
  page.set_content('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div></body></html>');page.add_style_tag(content=(root/'assets/rightful-v3.css').read_text());page.add_script_tag(content=(root/'assets/rightful-v3.js').read_text(),type='module')
 page.get_by_role('button',name='María: October payslip').click(timeout=10000)
 page.get_by_text('The document covers a different period.').wait_for()
 assert page.locator('.coverage-value').all_text_contents()==['0 / 365 days','31 / 325 days'];print('PASS María calendar periods')
 if args.screenshots:args.screenshots.mkdir(parents=True,exist_ok=True);page.evaluate('window.scrollTo(0,0)');page.mouse.move(0,0);page.screenshot(path=args.screenshots/'evidence-desktop.png',full_page=True)
 page.get_by_role('button',name='See action plan').click();assert page.locator('.action-item').count()>0
 page.get_by_role('button',name='What was the legally countable household income for the previous calendar year (Article 20)? Leave unknown if not calculated. →').first.click();page.wait_for_function("document.activeElement?.id === 'fact-income.priorYearAnnual'");print('PASS action plan links to missing fact')
 page.get_by_role('button',name='03 Evidence & routes').click();page.get_by_role('button',name='See action plan').click();page.get_by_role('button',name='View privacy audit').click();assert page.get_by_text('Rules-only mode. No live model calls have been made.',exact=False).is_visible();print('PASS honest rules-only audit')
 page.get_by_role('button',name='Compare income routes').click();assert page.locator('.coverage-value').all_text_contents()==['365 / 365 days','0 / 325 days'];assert page.locator('.route-overview').first.get_by_text('Passes preliminary screening').is_visible();print('PASS declared-income alternate route')
 page.get_by_role('link',name='Law editor').click();page.get_by_text('Cloud comparison needs a Firebase configuration.',exact=False).wait_for();page.get_by_role('link',name='Family workspace').click();assert page.locator('.coverage-value').all_text_contents()==['365 / 365 days','0 / 325 days'];print('PASS session retained across editor navigation')
 page.get_by_role('button',name='01 Household').click();page.locator('details.fact-group').filter(has_text='Application').locator('summary').click();page.locator('[id="fact-application.date"]').fill('2027-01-01');page.get_by_role('button',name='03 Evidence & routes').click();assert page.get_by_text('Confirm a supported application date').is_visible();print('PASS out-of-year conclusions hidden')
 if args.url:
  page.get_by_role('button',name='María: October payslip').click();page.get_by_text('Session storage',exact=True).click();page.get_by_role('button',name='Save encrypted (with consent)').click();page.get_by_role('button',name='Restore saved session').click();page.get_by_role('button',name='Delete session & saved copy').click();page.get_by_role('button',name='03 Evidence & routes').click();assert page.get_by_text('No documents confirmed yet.').is_visible();print('PASS browser save/restore/wipe smoke (verify IndexedDB separately)')
 page.set_viewport_size({'width':390,'height':844});page.get_by_role('button',name='María: October payslip').click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('PASS 390px mobile layout')
 if args.screenshots:page.evaluate('window.scrollTo(0,0)');page.mouse.move(0,0);page.screenshot(path=args.screenshots/'evidence-mobile.png',full_page=True)
 assert not errors,errors;print('PASS no JavaScript page errors');b.close()
