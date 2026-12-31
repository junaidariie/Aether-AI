from playwright.sync_api import sync_playwright,expect
import os,sys,io,wave,re,json,time,math,struct
from pathlib import Path
from urllib.parse import urlparse
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 t=b.new_page(viewport={'width':1440,'height':900})
 t.set_default_timeout(8000)
 errors=[];requests=[];docs=[]
 def fail(e):
  errors.append(e)
  print("ERROR",e)
 t.on('pageerror',fail)
 t.on('console',lambda m:print(m.type,m.text[:250]) if m.type in ['warning','error'] else None)
 def api(route):
  r=route.request
  path=urlparse(r.url).path
  headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'*','Access-Control-Allow-Headers':'*'}
  def send(data,status=200):route.fulfill(status=status,json=data,headers=headers)
  if r.method=='OPTIONS':return send({})
  requests.append(path)
  if path.startswith('/api/'):assert r.headers.get('authorization')=='Bearer sample'
  if path=='/health':return send({'status':'ok'})
  if path.startswith('/auth'):return send({'access_token':'sample','username':'TestUser','user_id':'7'})
  if path.endswith('/status'):return send({'has_documents':bool(docs)})
  if path.endswith('/documents'):return send({'documents':docs})
  if path.endswith('/upload'):
   assert b'name="files"' in r.post_data_buffer and 'thread_id=' in r.url
   docs.append({'document_id':'file1','filename':'test.pdf','chunks':3,'success':True})
   return send({'success':True,'results':docs})
  if r.method=='DELETE':docs.clear();return send({'success':True})
  if path.endswith('voices'):return send({'Voices':[{'Voice':'Kore'},{'Voice':'Puck'}]})
  if path.endswith('languages'):return send({'languages':['en','hi','fr']})
  if path=='/tts':
   buf=io.BytesIO()
   with wave.open(buf,'wb') as wav:
    wav.setparams((1,2,8000,0,'NONE','NONE'));wav.writeframes(b''.join(struct.pack('<h',int((7500+6800*math.sin(i/380))*math.sin(i/6))) for i in range(40000)))
   return route.fulfill(body=buf.getvalue(),content_type='audio/wav',headers=headers)
  if path=='/stt':
   assert b'name="file_path"' in r.post_data_buffer
   return send({'text':'dictated answer'})
  if path.endswith('/stream'):
   j=r.post_data_json
   if j['message']=='Expire':return send({'detail':'Expired'},401)
   if j['message']=='Test PDF':assert j['knowledge_base_available'] and j['profile_name']=='Juddy'
   wire='event: token\ndata: {"message_id":"incorrect","text":"bad"}\n\nevent: response_token\ndata: {"text":"Partial"}\n\n'
   if j['message']!='partial':wire+='event: done\ndata: {"answer":"Here is a **test** [link](javascript:alert)"}\n\n'
   return route.fulfill(body=wire,content_type='text/event-stream',headers=headers)
  raise Exception(path)
 t.route('http://127.0.0.1:8000/**',api)
 t.goto('http://127.0.0.1:5370')
 def but(n):return t.get_by_role('button',name=n,exact=True)
 def click(n):but(n).click()
 def tab(n):t.get_by_role('tab',name=n,exact=True).click()
 def wait():t.wait_for_timeout(400)
 def snap(k):
  wait()
  if os.getenv('AETHER_SCREENSHOTS'):t.screenshot(path=Path(os.getenv('AETHER_SCREENSHOTS')) / (k+'.png'))
 def submit(msg):t.locator('textarea').fill(msg);t.keyboard.press('Enter')
 tab('Register');t.locator('#username').fill('TestUser');t.locator('#password').fill('dummy1')
 click('Create account');t.wait_for_selector('textarea');wait()
 t.reload();t.wait_for_selector('textarea')
 print("registered and refreshed")
 click("Settings");snap("prefs");t.locator('.identity button').click()
 t.get_by_label('Display name',exact=True).fill('Juddy');t.keyboard.press('Enter')
 tab('Voice');snap('voice');click('Search voices');t.locator('.settings .search input').fill('Puck');t.keyboard.press('Escape')
 tab("Data");snap("data");tab('General');click('Close');wait()
 click('Open knowledge base');wait();t.locator('input[type=file]').set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4'})
 t.wait_for_selector('.doc .fileRow');snap("pdf")
 click('Close');wait();submit('Test PDF')
 t.wait_for_selector('.actions')
 assert not t.locator('.markdown a').count()
 click('Read aloud'); t.wait_for_selector('.playing .playbackWave')
 def bars():return t.locator('.playbackWave i').evaluate_all('(els)=>els.map(e=>e.style.transform)')
 wait(); before=bars();t.wait_for_timeout(185);assert len(before)==13 and before!=bars()
 click('Pause');wait();before=bars();wait();assert bars()==before
 click('Resume');wait();assert before!=bars()
 click('Stop audio');wait();assert not t.locator('.playbackWave').count()
 click('Like');click('Regenerate');t.wait_for_selector('.actions')
 click('Open knowledge base');click('Delete test.pdf');t.locator('.confirm .destructive').click();wait();assert not docs
 click('Close');wait()
 print('PDF, chat, audio, settings passed')
 submit('partial');t.wait_for_selector('.interrupt');assert t.get_by_text('Partial',exact=True).is_visible()
 click('Dictate');t.wait_for_selector('.wave');wait();click('Transcribe')
 expect(t.locator('textarea')).to_have_value('dictated answer')
 print('transcription passed')
 click('New conversation');wait();t.keyboard.press('Control+k');wait();assert t.locator('.search input').is_visible()
 t.keyboard.press('Escape');click('Actions for Test PDF');click('Pin');wait();click('Actions for Test PDF');click('Rename')
 t.locator('.thread input').fill('Renamed');t.keyboard.press('Enter');wait()
 click('Actions for Renamed');but('Delete conversation').press('Enter');wait();t.locator('.confirm .destructive').click();wait()
 assert not t.locator('.thread').count()
 print("menu passed")
 t.set_viewport_size({'width':360,'height':740});wait()
 click("Open sidebar");snap("mobileSide");click("Close sidebar");wait();click('Settings');tab("Voice");snap("mobileVoice");click("Close");wait()
 submit('Expire');t.wait_for_selector('#username')
 assert not t.evaluate('localStorage.getItem("aether.auth.token")')
 print('401 passed',requests)
 assert not errors
 b.close()

