#!/usr/bin/env python3
"""Local-only synthetic-demo HAR check. Never prints full URLs, headers or bodies.
A clean scan does not prove privacy: captures may omit bodies or encode data.
"""
import argparse, json, sys, unicodedata
from collections import Counter
from pathlib import Path
from urllib.parse import unquote_plus, urlsplit

def norm(value):
    value = str(value)
    for _ in range(2): value = unquote_plus(value)
    return unicodedata.normalize('NFKC', value).casefold()

def scan(har, canaries):
    entries=har['log']['entries']; hosts=Counter(); hits=[]; missing=0; invalid=0
    for i,entry in enumerate(entries):
        request=entry.get('request',{}); url=request.get('url',''); method=request.get('method','').upper()
        host=urlsplit(url).hostname or '(unknown)'; hosts[host]+=1
        if not url or not method: invalid+=1
        body=request.get('postData',{}); text=body.get('text') if isinstance(body,dict) else None
        params=body.get('params') if isinstance(body,dict) else None
        if method in {'POST','PUT','PATCH'} and not text and not params: missing+=1
        # Search outgoing request fields only, including cookies and URL query values.
        fields={'url':url,'headers':request.get('headers',[]),'cookies':request.get('cookies',[]),'query':request.get('queryString',[]),'body':body}
        matched=[j+1 for j,c in enumerate(canaries) if norm(c) in norm(json.dumps(fields,ensure_ascii=False))]
        if matched: hits.append({'request_index':i,'host':host,'canary_indices':matched})
    return {'request_count':len(entries),'hosts':dict(hosts),'canary_count':len(canaries),'matches':hits,'write_requests_without_captured_body':missing,'malformed_requests':invalid,'interpretation':'MATCH FOUND' if hits else 'INCONCLUSIVE' if missing or invalid or not entries else 'NO LITERAL MATCH IN CAPTURED REQUEST FIELDS','limitations':'Not proof of privacy. Cannot see omitted, encrypted, transformed, compressed or binary data. No prompts, payloads, cookies or full URLs are emitted.'}

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('har',type=Path);p.add_argument('--canary',action='append',required=True,help='Fictional distinctive marker; repeat for each marker. Never use real PII.');args=p.parse_args()
    if any(len(x.strip())<4 for x in args.canary):p.error('Use distinctive synthetic markers of at least four characters.')
    report=scan(json.loads(args.har.read_text()),args.canary); print(json.dumps(report,indent=2)); return 2 if report['matches'] else 1 if report['interpretation']=='INCONCLUSIVE' else 0
if __name__=='__main__':sys.exit(main())
