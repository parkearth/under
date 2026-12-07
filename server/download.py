"""Download only operator-selected official resources. Not exposed as a web endpoint."""
import argparse,json,urllib.request,urllib.parse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--profile',required=True);p.add_argument('--out',required=True);a=p.parse_args();profile=json.loads(Path(a.profile).read_text());url=profile['download_url'];parsed=urllib.parse.urlparse(url)
if parsed.scheme!='https' or parsed.hostname not in ('data.taipei','data.gov.tw'):raise ValueError('Only reviewed official HTTPS URLs allowed')
class OfficialRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  p=urllib.parse.urlparse(newurl)
  if p.scheme!='https' or p.hostname not in ('data.taipei','data.gov.tw'):raise ValueError('Review redirected download URL before use')
  return super().redirect_request(req,fp,code,msg,headers,newurl)
out=Path(a.out);out.parent.mkdir(parents=True,exist_ok=True);temp=out.with_suffix(out.suffix+'.part');opener=urllib.request.build_opener(OfficialRedirect())
try:
 with opener.open(url,timeout=120) as response,temp.open('wb') as f:
  total=0
  while chunk:=response.read(1024*1024):
   total+=len(chunk)
   if total>2*1024**3:raise ValueError('Resource larger than 2 GiB cap')
   f.write(chunk)
 temp.replace(out);print(f'Saved {total} bytes')
except Exception:
 temp.unlink(missing_ok=True);raise
