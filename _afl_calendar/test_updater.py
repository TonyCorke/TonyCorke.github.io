import importlib.util, pathlib, unittest, tempfile, json
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('updater',pathlib.Path(__file__).resolve().parent/'update_data.py')
u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
class Response:
    def __init__(self, code, content=b'payload', headers=None):self.status_code=code;self.content=content;self.headers=headers or {}
    def raise_for_status(self):pass
class Tests(unittest.TestCase):
    def test_season_discovery_and_history(self):
        html='<a href="1897.html">1897</a><a href="1898.html">1898</a><a href="2027sr.html">Records</a>'
        self.assertEqual(u.available_years(html, 2027), [1897, 1898])
        with self.assertRaises(ValueError): u.available_years('<a href="1900.html">1900</a>', 2027)
        old=[{'id':'1','comp':'M','season':'1897'}, {'id':'2','comp':'W','season':'2017'}]
        u.validate_history(old,old)
        with self.assertRaises(ValueError): u.validate_history(old[:1],old)
        with self.assertRaises(ValueError): u.validate_history([old[0],{'id':'3','comp':'W','season':'2018'}],old)
    def test_conditional_cache(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(u.requests,'get') as get, patch.object(u.requests,'head') as head:
            head.return_value=Response(405)
            c=u.Cache(tmp);get.return_value=Response(200,headers={'ETag':'version-1','Last-Modified':'yesterday'})
            self.assertEqual(c.get('https://example.test/data'),b'payload')
            get.return_value=Response(304,b'')
            self.assertEqual(c.get('https://example.test/data'),b'payload')
            self.assertEqual(get.call_args.kwargs['headers']['If-None-Match'],'version-1')
            self.assertEqual(c.stats,{'downloaded':1,'unchanged':1,'stale':0})
            head.return_value=Response(200,headers={'ETag':'version-1'})
            get.reset_mock();self.assertEqual(c.get('https://example.test/data'),b'payload');get.assert_not_called()
            head.return_value=Response(405)
            get.side_effect=u.requests.ConnectionError('offline')
            self.assertEqual(c.get('https://example.test/data'),b'payload');self.assertEqual(c.stats['stale'],1)
    def test_quarters(self):
        team={'periodScore':[{'periodNumber':i,'score':{'goals':i,'behinds':1}} for i in range(1,5)]}
        self.assertEqual(u.cumulative(team),[[1,1,7],[3,2,20],[6,3,39],[10,4,64]])
        team['periodScore'].pop(1);self.assertEqual(u.cumulative(team)[1:],[None,None,None])
    def test_scorigami(self):
        def g(id,date,comp,h,a):return dict(id=id,date=date,comp=comp,round='Round 1',finalType='',hf=[0,h,h],af=[0,a,a],hq=[[0,h,h]]*4,aq=[[0,a,a]]*4)
        gs=u.enrich([g('a','2000-01-01','M',10,5),g('b','2000-01-01','M',5,10),g('c','2000-01-02','M',10,5),g('d','2017-01-01','W',10,5)])
        self.assertEqual([x['scorigami'] for x in gs],[True,True,False,True])
if __name__=='__main__':unittest.main()
