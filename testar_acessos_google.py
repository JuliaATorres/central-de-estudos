"""Read-only credential checks locally; no copy/upload of auth material."""
from pathlib import Path
import argparse,json,os,subprocess,sys
from drive_estudos import SCOPE,token_path

def check_drive(path, expected):
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build
    saved=json.loads(path.read_text(encoding='utf-8'))
    if set(saved.get('scopes') or [])!={SCOPE} or not saved.get('refresh_token'):raise ValueError('drive.file/refresh_token required')
    creds=Credentials.from_authorized_user_info(saved,[SCOPE]);creds.refresh(Request())
    if not creds.valid or not creds.has_scopes([SCOPE]):raise ValueError('invalid refresh')
    service=build('drive','v3',credentials=creds,cache_discovery=False)
    user=service.about().get(fields='user(emailAddress)').execute(num_retries=0)['user']['emailAddress']
    if user.casefold()!=expected.casefold():raise ValueError('wrong account')
    return {'status':'ok','refresh_verified':True,'account_matches':True,'scope':'drive.file','writes':False}

def check_notebooklm(path,expected):
    state=json.loads(path.read_text(encoding='utf-8'))
    if state.get('notebooklm',{}).get('account',{}).get('email','').casefold()!=expected.casefold():raise ValueError('account metadata missing or different; inspect login locally')
    cli=Path(sys.executable).parent/('notebooklm.exe' if os.name=='nt' else 'notebooklm')
    env={k:v for k,v in os.environ.items() if k not in ('NOTEBOOKLM_AUTH_JSON','NOTEBOOKLM_REFRESH_CMD')}
    r=subprocess.run([str(cli),'--storage',str(path),'collection','list','--json'],capture_output=True,encoding='utf-8',errors='replace',timeout=60,env=env)
    if r.returncode:raise ValueError('session rejected')
    payload=json.loads(r.stdout)
    if payload.get('error') or not isinstance(payload.get('collections'),list):raise ValueError('session unconfirmed')
    return {'status':'ok','read_verified':True,'account_metadata_matches':True,'collections_count':len(payload['collections']),'writes':False}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--conta',required=True);p.add_argument('--drive-token',type=Path,default=token_path());p.add_argument('--nlm-storage',type=Path,default=Path.home()/'.notebooklm'/'profiles'/'default'/'storage_state.json');a=p.parse_args()
    result={}
    for key,fn,path in [('drive',check_drive,a.drive_token),('notebooklm',check_notebooklm,a.nlm_storage)]:
        try:result[key]=fn(path,a.conta)
        except Exception:result[key]={'status':'needs_review','message':'Confira sessão, conta e autorização localmente. Nenhum segredo foi exibido.'}
    print(json.dumps(result,ensure_ascii=False,indent=2));return 0 if all(x['status']=='ok' for x in result.values()) else 1
if __name__=='__main__':sys.exit(main())
