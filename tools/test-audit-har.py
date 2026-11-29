import importlib.util, unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('audit',Path(__file__).with_name('audit-har.py')); audit=importlib.util.module_from_spec(spec); spec.loader.exec_module(audit)
def h(*req):return {'log':{'entries':[{'request':r} for r in req]}}
class AuditTests(unittest.TestCase):
 def test_no_match(self):
  self.assertEqual(audit.scan(h({'url':'https://example.test/public','method':'GET'}),['DEMO-PRIVATE-123'])['interpretation'],'NO LITERAL MATCH IN CAPTURED REQUEST FIELDS')
 def test_encoded_marker(self):
  self.assertEqual(len(audit.scan(h({'url':'https://example.test/?q=DEMO%2DPRIVATE%2D123','method':'GET'}),['DEMO-PRIVATE-123'])['matches']),1)
 def test_body(self):
  self.assertEqual(len(audit.scan(h({'url':'https://example.test/','method':'POST','postData':{'text':'DEMO-PRIVATE-123'}}),['DEMO-PRIVATE-123'])['matches']),1)
 def test_missing_body(self):
  self.assertEqual(audit.scan(h({'url':'https://example.test/','method':'POST'}),['DEMO-PRIVATE-123'])['interpretation'],'INCONCLUSIVE')
 def test_empty(self):
  self.assertEqual(audit.scan(h(),['DEMO-PRIVATE-123'])['interpretation'],'INCONCLUSIVE')
if __name__=='__main__':unittest.main()
