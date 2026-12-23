from pathlib import Path
import struct,hashlib,zlib,io,zipfile,os,datetime
from cryptography import x509
from cryptography.hazmat.primitives.asymmetric import rsa,padding
from cryptography.hazmat.primitives import hashes,serialization as serial
def p(fmt,*a):return struct.pack('<'+fmt,*a)
def I(*a):return p('I'*len(a),*a)
def H(*a):return p('H'*len(a),*a)
def Q(a):return p('Q',a)
def pad(data):return data+bytes(-len(data)%4)
def ul(n):return bytes([n]) if n<128 else bytes([(n&127)|128])+ul(n>>7)
nil=0xffffffff
pkg='app.calsnap.community'
def chunk(k,head,payload):return H(k,8+len(head))+I(8+len(head)+len(payload))+head+payload
def pool(strings):
 b=b'';offsets=[]
 for name in strings:
  offsets.append(len(b));b+=H(len(name))+name.encode('utf-16le')+H(0)
 return chunk(1,I(len(strings),0,0,28+4*len(strings),0),I(*offsets)+pad(b))
def manifest():
 ids={'theme':0x01010000,'label':0x01010001,'name':0x01010003,'exported':0x01010010,'authorities':0x01010018,'grantUriPermissions':0x0101001b,'minSdkVersion':0x0101020c,'versionCode':0x0101021b,'versionName':0x0101021c,'targetSdkVersion':0x01010270,'allowBackup':0x01010280,'usesCleartextTraffic':0x010104ec,'foregroundServiceType':0x01010599,'enableOnBackInvokedCallback':0x0101066c}
 ss=list(ids)
 def idx(x):
  if x not in ss:ss.append(x)
  return ss.index(x)
 ns=idx('http://schemas.android.com/apk/res/android');pre=idx('android')
 def node(kind,data):return chunk(kind,I(1,nil),data)
 def tag(n,a={},kids=b''):
  head=I(nil,idx(n));attributes=b''
  for k,v in sorted(a.items(),key=lambda item:ids.get(item[0],nil)):
   if type(v)==str:t,d=3,idx(v)
   elif type(v)==bool:t,d=18,nil if v else 0
   elif type(v)==tuple:t,d=v
   else:t,d=16,v
   attributes+=I(ns if k in ids else nil,idx(k),d if t==3 else nil)+p('HBBI',8,0,t,d)
  return node(0x102,head+H(20,20,len(a),0,0,0)+attributes)+kids+node(0x103,head)
 intent=tag('intent-filter',{},tag('action',{'name':'android.intent.action.MAIN'})+tag('category',{'name':'android.intent.category.LAUNCHER'}))
 activity=tag('activity',{'name':pkg+'.MainActivity','exported':True},intent)
 activity+=tag('activity',{'name':'app.calsnap.auth.AccountActivity','exported':False})
 activity+=tag('activity',{'name':'app.calsnap.auth.LabelActivity','exported':False})
 activity+=tag('service',{'name':'app.calsnap.auth.LoginService','exported':False,'foregroundServiceType':(17,0x800)})
 activity+=tag('provider',{'name':pkg+'.ShotProvider','authorities':pkg+'.shot','exported':False,'grantUriPermissions':True})
 app=tag('application',{'theme':(1,0x01030006),'label':'CalSnap','allowBackup':False,'usesCleartextTraffic':False,'enableOnBackInvokedCallback':False},activity)
 sdk=tag('uses-sdk',{'minSdkVersion':26,'targetSdkVersion':34})
 sdk+=b''.join(tag('uses-permission',{'name':'android.permission.'+k}) for k in ['CAMERA','INTERNET','FOREGROUND_SERVICE'])
 body=tag('manifest',{'package':pkg,'versionCode':700,'versionName':'0.7.0'},sdk+app)
 return chunk(3,b'',pool(ss)+chunk(0x180,b'',I(*ids.values()))+node(0x100,I(pre,ns))+body+node(0x101,I(pre,ns)))
def dex():
 A='Landroid/app/Activity;';M='L'+pkg.replace('.','/')+'/MainActivity;'
 W='Landroid/webkit/WebView;';S='Landroid/webkit/WebSettings;';C='Landroid/webkit/WebChromeClient;';D='Landroid/webkit/WebViewClient;'
 T='Ljava/lang/String;';B='Landroid/os/Bundle;';V='V';Z='Z'
 url='file:///android_asset/index.html'
 methods=[]
 def method(cls,name,ret=V,*params):
  m=(cls,name,(ret,params));methods.append(m);return m
 ac=method(A,'<init>');mc=method(M,'<init>');ao=method(A,'onCreate',V,B);mo=method(M,'onCreate',V,B)
 wc=method(W,'<init>',V,'Landroid/content/Context;')
 get=method(W,'getSettings',S)
 js=method(S,'setJavaScriptEnabled',V,Z);dom=method(S,'setDomStorageEnabled',V,Z)
 files=method(S,'setAllowFileAccess',V,Z);content=method(S,'setAllowContentAccess',V,Z)
 chrome=method(C,'<init>');setc=method(W,'setWebChromeClient',V,C)
 client=method(D,'<init>');setd=method(W,'setWebViewClient',V,D)
 show=method(A,'setContentView',V,'Landroid/view/View;');load=method(W,'loadUrl',V,T)
 view='Landroid/view/View;'
 setId=method(view,'setId',V,'I')
 find=method(A,'findViewById',view,'I')
 getTitle=method(W,'getTitle',T)
 equals=method(T,'equals',Z,'Ljava/lang/Object;')
 evaluate=method(W,'evaluateJavascript',V,T,'Landroid/webkit/ValueCallback;')
 back=method(M,'onBackPressed')
 parentBack=method(A,'onBackPressed')
 script='window.calBack && window.calBack()'
 K='L'+pkg.replace('.','/')+'/CameraClient;'
 P='Landroid/webkit/PermissionRequest;';U='Landroid/net/Uri;';arr='['+T
 kc=method(K,'<init>');permission=method(K,'onPermissionRequest',V,P)
 origin=method(P,'getOrigin',U);scheme=method(U,'getScheme',T)
 grant=method(P,'grant',V,arr);deny=method(P,'deny')
 title=method(K,'onReceivedTitle',V,W,T)
 context=method(view,'getContext','Landroid/content/Context;')
 getUrl=method(W,'getUrl',T)
 ask=method(A,'requestPermissions',V,arr,'I')
 reply=method(M,'onRequestPermissionsResult',V,'I',arr,'[I')
 agent=method(S,'setUserAgentString',V,T)
 ua='CalSnap/0.7.0 (Android; app.calsnap.community)'
 video='android.webkit.resource.VIDEO_CAPTURE';cam='android.permission.CAMERA'
 signal='CalSnap.Camera';callback='window.cameraReady && window.cameraReady()'
 # System camera writes a full-size JPEG to a single private cache file.
 Hc='L'+pkg.replace('.','/')+'/ShotProvider;';CP='Landroid/content/ContentProvider;'
 X='Landroid/content/Context;';F='Ljava/io/File;';FD='Landroid/os/ParcelFileDescriptor;'
 CV='Landroid/content/ContentValues;';Obj='Ljava/lang/Object;';Intent='Landroid/content/Intent;'
 VC='Landroid/webkit/ValueCallback;';FC='Landroid/webkit/WebChromeClient$FileChooserParams;'
 shot='content://'+pkg+'.shot/barcode.jpg'
 name='barcode.jpg';mime='image/jpeg';action='android.media.action.IMAGE_CAPTURE'
 pc=method(CP,'<init>');hc=method(Hc,'<init>');initP=method(Hc,'onCreate',Z)
 ctx=method(CP,'getContext',X);cache=method(X,'getCacheDir',F)
 fileCtor=method(F,'<init>',V,F,T);remove=method(F,'delete',Z)
 fileMode=method(FD,'parseMode','I',T);fileOpen=method(FD,'open',FD,F,'I')
 openShot=method(Hc,'openFile',FD,U,T);mimeShot=method(Hc,'getType',T,U)
 query=method(Hc,'query','Landroid/database/Cursor;',U,arr,T,arr,T)
 insert=method(Hc,'insert',U,U,CV);update=method(Hc,'update','I',U,CV,T,arr)
 delete=method(Hc,'delete','I',U,T,arr)
 chooser=method(K,'onShowFileChooser',Z,W,VC,FC)
 result=method(M,'onActivityResult',V,'I','I',Intent)
 parse=method(U,'parse',U,T);intentCtor=method(Intent,'<init>',V,T)
 put=method(Intent,'putExtra',Intent,T,'Landroid/os/Parcelable;')
 flags=method(Intent,'addFlags',Intent,'I');launch=method(A,'startActivityForResult',V,Intent,'I')
 check=method(X,'checkSelfPermission','I',T)
 tag=method(view,'setTag',V,Obj);readTag=method(view,'getTag',Obj)
 send=method(VC,'onReceiveValue',V,Obj)
 matrix='Landroid/database/MatrixCursor;';longType='Ljava/lang/Long;'
 matInit=method(matrix,'<init>',V,arr)
 matAdd=method(matrix,'addRow',V,'['+Obj)
 length=method(F,'length','J');boxed=method(longType,'valueOf',longType,'J')
 # Direct rear camera. MainActivity owns both resources and callback interfaces.
 Cam='Landroid/hardware/Camera;';Par='Landroid/hardware/Camera$Parameters;'
 Af='Landroid/hardware/Camera$AutoFocusCallback;';Pv='Landroid/hardware/Camera$PreviewCallback;'
 Tex='Landroid/graphics/SurfaceTexture;';Size='Landroid/hardware/Camera$Size;'
 Rect='Landroid/graphics/Rect;';Yuv='Landroid/graphics/YuvImage;';List='Ljava/util/List;'
 Out='Ljava/io/ByteArrayOutputStream;';interfaces=(Af,Pv)
 fields=sorted([(M,'camera',Cam),(M,'texture',Tex),(Size,'width','I'),(Size,'height','I')])
 commands=['Direct.Open','Direct.A','Direct.B','Direct.Focus','Direct.Free']
 modes=['continuous-picture','auto','continuous-video']
 events=['ready','auto','video','fixed','sharp','blur','failed','released']
 emit={e:"window.calStatus?.('"+e+"')" for e in events}
 head="window.calFrame?.('";tail="')"
 option=method(Par,'get',T,T)
 hasSize=method(T,'contains',Z,'Ljava/lang/CharSequence;')
 setSize=method(Par,'setPreviewSize',V,'I','I')
 extras=['preview-size-values','1920x1080']+commands+modes+list(emit.values())+[head,tail]+[n for c,n,t in fields]
 launchCam=method(Cam,'open',Cam);dropCam=method(Cam,'release')
 texCtor=method(Tex,'<init>',V,Z);dropTex=method(Tex,'release')
 bindTex=method(Cam,'setPreviewTexture',V,Tex);startCam=method(Cam,'startPreview')
 frame=method(Cam,'setOneShotPreviewCallback',V,Pv)
 focus=method(Cam,'autoFocus',V,Af);unlock=method(Cam,'cancelAutoFocus')
 params=method(Cam,'getParameters',Par);apply=method(Cam,'setParameters',V,Par)
 supported=method(Par,'getSupportedFocusModes',List);contains=method(List,'contains',Z,Obj)
 setMode=method(Par,'setFocusMode',V,T);mode=method(Par,'getFocusMode',T)
 setFormat=method(Par,'setPreviewFormat',V,'I');sizeOf=method(Par,'getPreviewSize',Size)
 sendJs=method(M,'sendJs',V,T);closeCam=method(M,'releaseScanner')
 dispatch=method(M,'scanCommand',V,T);takeFrame=method(M,'onPreviewFrame',V,'[B',Cam)
 gotFocus=method(M,'onAutoFocus',V,Z,Cam);pause=method(M,'onPause');basePause=method(A,'onPause')
 yCtor=method(Yuv,'<init>',V,'[B','I','I','I','[I')
 rCtor=method(Rect,'<init>',V,'I','I','I','I')
 compress=method(Yuv,'compressToJpeg',Z,Rect,'I','Ljava/io/OutputStream;')
 outCtor=method(Out,'<init>');toBytes=method(Out,'toByteArray','[B')
 encode=method('Landroid/util/Base64;','encodeToString',T,'[B','I')
 concat=method(T,'concat',T,T)
 account=method('Lapp/calsnap/auth/AccountActivity;','open',V,A,T,W)
 protos=sorted(set(m[2] for m in methods))
 types=sorted(set(['['+U]+[m[0] for m in methods]+[s for r,ps in protos for s in (r,*ps)]))
 # DEX shorty descriptors use L for every reference, including arrays.
 def short(pr):return ''.join('L' if t.startswith('[') else t[0] for t in (pr[0],*pr[1]))
 strs=sorted(set(types+extras+[m[1] for m in methods]+[short(pr) for pr in protos]+[url,script,'CalSnap',signal,callback,ua,cam,video,'file',shot,name,mime,action,'_display_name','_size','output','CalSnap.Clean']))
 methods.sort();si=strs.index;ti=types.index;mi=methods.index
 offS=112;offT=offS+4*len(strs);offP=offT+4*len(types);offF=offP+12*len(protos);offM=offF+8*len(fields);offC=offM+8*len(methods);off=offC+96
 data=bytearray()
 def here():return off+len(data)
 def add(x):pos=here();data.extend(x);return pos
 def align():data.extend(bytes(-len(data)%4))
 maps=[(0,1,0),(1,len(strs),offS),(2,len(types),offT),(3,len(protos),offP),(4,len(fields),offF),(5,len(methods),offM),(6,3,offC)]
 maps.append((0x2002,len(strs),here()))
 st=I(*(add(ul(len(s))+s.encode()+b'\0') for s in strs));align()
 tl=sorted(set(ps for r,ps in protos if ps)|{interfaces});maps.append((0x1001,len(tl),here()))
 refs={ps:add(pad(I(len(ps))+H(*(ti(s) for s in ps)))) for ps in tl}
 pt=b''.join(I(si(short(pr)),ti(pr[0]),refs.get(pr[1],0)) for pr in protos)
 ft=b''.join(H(ti(c),ti(t))+I(si(n)) for c,n,t in fields)
 met=b''.join(H(ti(c),protos.index(pr))+I(si(n)) for c,n,pr in methods)
 def call(op,m,*args):
  assert len(args)==sum(2 if t in ('J','D') else 1 for t in m[2][1])+(op!=0x71)
  return [op|(len(args)<<12),mi(m),sum(v<<(4*i) for i,v in enumerate(args))]
 def make(reg,t):return [0x22|(reg<<8),ti(t)]
 def code(reg,ins,outs,u):return add(pad(H(reg,ins,outs,0)+I(0,len(u))+H(*u)))
 maps.append((0x2001,23,here()))
 ctor=code(1,1,1,call(0x70,ac,0)+[0x0e])
 # v0 WebView, v1 settings/client, v2 flag, v3 this, v4 savedInstanceState
 u=call(0x6f,ao,3,4)+make(0,W)+call(0x70,wc,0,3)+call(0x6e,get,0)+[0x010c,0x1212]
 u+=call(0x6e,setId,0,2)+call(0x6e,js,1,2)+call(0x6e,dom,1,2)+[0x0212]+call(0x6e,files,1,2)+call(0x6e,content,1,2)
 u+=[0x021a,si(ua)]+call(0x6e,agent,1,2)+make(1,K)+call(0x70,kc,1)+call(0x6e,setc,0,1)+make(1,D)+call(0x70,client,1)+call(0x6e,setd,0,1)
 u+=call(0x6e,show,3,0)+[0x011a,si(url)]+call(0x6e,load,0,1)+[0x0e]
 create=code(5,2,2,u)
 # v3 = Activity, v0 = WebView, v1/v2 = arguments
 b=[0x1112]+call(0x6e,find,3,1)+[0x000c,0x001f,ti(W)]
 nullCheck=len(b)
 b+=[0x0038,0]+call(0x6e,getTitle,0)+[0x020c,0x011a,si('CalSnap')]+call(0x6e,equals,1,2)+[0x020a]
 rootCheck=len(b)
 b+=[0x0239,0,0x011a,si(script),0x0212]+call(0x6e,evaluate,0,1,2)+[0x0e]
 for branch in (nullCheck,rootCheck):b[branch+1]=len(b)-branch
 b+=call(0x6f,parentBack,3)+[0x0e]
 backCode=code(4,1,3,b)
 # Re-enter the current scanner only if it is still open.
 u=[0x1112]+call(0x6e,find,3,1)+[0x000c,0x001f,ti(W),0x011a,si(callback),0x0212]+call(0x6e,evaluate,0,1,2)+[14]
 replyCode=code(7,4,3,u)
 cameraCtor=code(1,1,1,call(0x70,chrome,0)+[14])
 def single(value):return [0x001a,si(value),0x1024,ti(arr),0,0x000c]
 # Only grant the camera to the bundled file origin.
 u=call(0x6e,origin,3)+[0x000c]+call(0x6e,scheme,0)+[0x000c,0x011a,si('file')]+call(0x6e,equals,1,0)+[0x000a]
 branch=len(u)
 u+=[0x0038,0]+single(video)+call(0x6e,grant,3,0)+[14]
 u[branch+1]=len(u)-branch
 u+=call(0x6e,deny,3)+[14]
 permissionCode=code(4,2,2,u)
 def path(contextReg):
  return call(0x6e,cache,contextReg)+[0x010c]+make(0,F)+[0x021a,si(name)]+call(0x70,fileCtor,0,1,2)
 # onReceivedTitle(v3 this, v4 view, v5 title)
 u=call(0x6e,getUrl,4)+[0x000c,0x011a,si(url)]+call(0x6e,equals,1,0)+[0x000a]
 skips=[len(u)];u+=[0x0038,0]+call(0x6e,context,4)+[0x020c,0x2020,ti(M)]
 u+=[0x011a,si('CalSnap.Clean')]+call(0x6e,equals,1,5)+[0x010a]
 jump=len(u);u+=[0x0138,0]+path(2)+call(0x6e,remove,0)+[14]
 u[jump+1]=len(u)-jump
 skips.append(len(u));u+=[0x0038,0,0x021f,ti(M)]+call(0x71,account,2,5,4)+call(0x6e,dispatch,2,5)+[0x001a,si(signal)]+call(0x6e,equals,0,5)+[0x000a]
 skips.append(len(u));u+=[0x0038,0]+single(cam)+[0x1112]+call(0x6e,ask,2,0,1)
 for j in skips:u[j+1]=len(u)-j
 titleCode=code(6,3,3,u+[14])
 # Chooser v5 client, v6 WebView, v7 callback, v8 params. Reject remote pages.
 u=call(0x6e,getUrl,6)+[0x000c,0x011a,si(url)]+call(0x6e,equals,1,0)+[0x000a]
 skips=[len(u)];u+=[0x0038,0]+call(0x6e,context,6)+[0x040c,0x4020,ti(A)]
 skips.append(len(u));u+=[0x0038,0,0x041f,ti(A),0x011a,si(cam)]+call(0x6e,check,4,1)+[0x000a]
 skips.append(len(u));u+=[0x0039,0]+path(4)+call(0x6e,remove,0)
 u+=make(0,Intent)+[0x011a,si(action)]+call(0x70,intentCtor,0,1)
 u+=[0x011a,si(shot)]+call(0x71,parse,1)+[0x020c,0x011a,si('output')]+call(0x6e,put,0,1,2)
 u+=[0x3112]+call(0x6e,flags,0,1)+[0x7112]
 start=len(u);u+=call(0x6e,launch,4,0,1)
 u+=call(0x6e,tag,6,7)+[0x1012,0x000f]
 handler=len(u);u+=[0x000d]
 for j in skips:u[j+1]=len(u)-j
 u+=[0x0012,0x000f]
 # Catch unavailable or disabled camera applications.
 chooseCode=add(pad(pad(H(9,4,4,1)+I(0,len(u))+H(*u))+I(start)+H(3,1)+bytes([1,0])+ul(handler)))
 # onActivityResult v4 activity, v5 request code, v6 result, v7 data.
 u=[0x7012];skips=[len(u)];u+=[0x5033,0,0x1112]+call(0x6e,find,4,1)+[0x000c]
 skips.append(len(u));u+=[0x0038,0]+call(0x6e,readTag,0)+[0x010c,0x1020,ti(VC)]
 skips.append(len(u));u+=[0x0038,0,0x011f,ti(VC),0x0212,0xf012]
 branch=len(u);u+=[0x6033,0,0x001a,si(shot)]+call(0x71,parse,0)+[0x000c,0x1024,ti('['+U),0,0x020c]
 u[branch+1]=len(u)-branch
 u+=[0x1012]+call(0x6e,find,4,0)+[0x000c,0x0312]+call(0x6e,tag,0,3)+call(0x72,send,1,2)
 for j in skips:u[j+1]=len(u)-j
 resultCode=code(8,4,2,u+[14])
 providerCtor=code(1,1,1,call(0x70,pc,0)+[14])
 providerInit=code(4,1,3,call(0x6e,ctx,3)+[0x000c]+path(0)+call(0x6e,remove,0)+[0x1012,15])
 readFile=code(6,3,3,call(0x6e,ctx,3)+[0x000c]+path(0)+call(0x71,fileMode,5)+[0x010a]+call(0x71,fileOpen,0,1)+[0x000c,17])
 mimeCode=code(2,2,0,[0x001a,si(mime),17])
 providerMethods=[(initP,1,providerInit),(openShot,1,readFile),(mimeShot,1,mimeCode)]
 # Report the private file's name and length to the system file chooser.
 u=call(0x6e,ctx,5)+[0x000c]+path(0)+call(0x6e,length,0)+[0x010b]+call(0x71,boxed,1,2)+[0x040c]
 u+=[0x001a,si('_display_name'),0x011a,si('_size'),0x2024,ti(arr),0x10,0x000c]
 u+=make(2,matrix)+call(0x70,matInit,2,0)+[0x001a,si(name),0x2024,ti('['+Obj),0x40,0x000c]
 u+=call(0x6e,matAdd,2,0)+[0x0211]
 providerMethods.append((query,1,code(11,6,3,u)))
 for m in (insert,delete,update):
  size=1+len(m[2][1])
  providerMethods.append((m,1,code(size,size,0,[0x0012,15 if m[2][0]=='I' else 17])))
 # Small DEX helpers for camera commands. Resource errors return to manual input.
 def fi(name):return next(i for i,f in enumerate(fields) if f[1]==name)
 def field(op,v,obj,n):return [op|v<<8|obj<<12,fi(n)]
 def get(v,obj,n='camera'):return field(0x54,v,obj,n)
 def putF(v,obj,n='camera'):return field(0x5b,v,obj,n)
 def lit(v,value):return [0x1a|v<<8,si(value)]
 def virt(m,*args):return call(0x6e,m,*args)
 def init(m,*args):return call(0x70,m,*args)
 def obj(v):return [0x0c|v<<8]
 def report(reg,e):return lit(0,emit[e])+virt(sendJs,reg,0)
 def guarded(reg,ins,outs,u,recovery):
  pos=len(u);u=u+[0x0d]+recovery+[14]
  return add(pad(pad(H(reg,ins,outs,1)+I(0,len(u))+H(*u))+I(0)+H(pos,1)+bytes([1,0])+ul(pos)))
 def patch(u,pos):u[pos+1]=len(u)-pos
 directMethods=[]
 def addMethod(m,offset,access=1):directMethods.append((m,access,offset))
 u=[0x1012]+virt(find,2,0)+obj(0)+[0x0038,9,0x001f,ti(W),0x0112]+virt(evaluate,0,3,1)+[14]
 # branch to the final return
 u[6]=len(u)-1-5
 addMethod(sendJs,code(4,2,3,u))
 u=get(0,2)+[0x0112]+putF(1,2)+[0x0038,5]+virt(dropCam,0)
 u+=get(0,2,'texture')+putF(1,2,'texture')+[0x0038,5]+virt(dropTex,0)+[14]
 addMethod(closeCam,guarded(3,1,1,u,[]))
 addMethod(pause,code(1,1,1,call(0x6f,basePause,0)+virt(closeCam,0)+[14]),4)
 # AutoFocusCallback(v1 activity, v2 success, v3 camera)
 u=get(0,1);skip=len(u);u+=[0x3033,0,0x0238,8]+report(1,'sharp')+[14]+report(1,'blur')
 patch(u,skip);addMethod(gotFocus,code(4,3,2,u+[14]))
 # v6 Activity, v7 command. Unrelated titles also release a stale session.
 def match(command):return lit(0,command)+virt(equals,0,7)+[0x000a]
 u=match(commands[0]);other=len(u);u+=[0x0038,0]+virt(closeCam,6)
 u+=call(0x71,launchCam)+obj(1)+putF(1,6)+virt(params,1)+obj(2)
 u+=[0x0313,17]+virt(setFormat,2,3)+virt(supported,2)+obj(3)
 exits=[]
 for value in modes:
  u+=lit(4,value)+call(0x72,contains,3,4)+[0x000a,0x0038,6]+virt(setMode,2,4)
  exits.append(len(u));u+=[0x28]
 for j in exits:u[j]|=(len(u)-j)<<8
 u+=lit(4,'preview-size-values')+virt(option,2,4)+obj(3)
 missing=len(u);u+=[0x0338,0]+lit(4,'1920x1080')+virt(hasSize,3,4)+[0x000a]
 unsupported=len(u);u+=[0x0038,0,0x0313,1920,0x0413,1080]+virt(setSize,2,3,4)
 patch(u,missing);patch(u,unsupported)
 u+=virt(apply,1,2)+make(3,Tex)+[0x0412]+init(texCtor,3,4)+putF(3,6,'texture')
 u+=virt(bindTex,1,3)+virt(startCam,1)+virt(params,1)+obj(2)+virt(mode,2)+obj(3)
 for value,event in zip(modes,['ready','auto','video']):
  u+=lit(4,value)+virt(equals,4,3)+[0x000a,0x0038,8]+report(6,event)+[14]
 u+=report(6,'fixed')+[14]
 patch(u,other)
 u+=get(1,6);skip=len(u);u+=[0x0138,0]
 def changeFocus(value):
  ops=virt(params,1)+obj(2)+virt(supported,2)+obj(3)+lit(4,value)+call(0x72,contains,3,4)+[0x000a,0x0038,8]
  return ops+virt(setMode,2,4)+virt(apply,1,2)
 manualFocus=virt(unlock,1)+changeFocus('auto')+virt(focus,1,6)
 continuous=virt(unlock,1)+changeFocus('continuous-picture')+report(6,'released')
 for value,ops in zip(commands[1:],[virt(frame,1,6),virt(frame,1,6),manualFocus,continuous]):
  u+=match(value)+[0x0038,3+len(ops)]+ops+[14]
 u+=virt(closeCam,6);patch(u,skip);u+=[14]
 addMethod(dispatch,guarded(8,2,3,u,virt(closeCam,6)+report(6,'failed')))
 # NV21 preview -> JPEG for the private WebView. Only one frame in flight.
 # v10 Activity, v11 byte[], v12 Camera
 u=get(0,10);skip=len(u);u+=[0xc033,0]+virt(params,12)+obj(6)+virt(sizeOf,6)+obj(6)
 u+=field(0x52,3,6,'width')+field(0x52,4,6,'height')
 u+=make(0,Yuv)+[0xb107,0x0213,17,0x0512,0x0676,mi(yCtor),0]
 u+=make(5,Rect)+[0x0612,0x0712,0x3801,0x4901,0x0576,mi(rCtor),5]
 u+=make(6,Out)+init(outCtor,6)+[0x0713,85]+virt(compress,0,5,7,6)
 u+=virt(toBytes,6)+obj(0)+[0x2112]+call(0x71,encode,0,1)+obj(0)
 u+=lit(1,head)+virt(concat,1,0)+obj(0)+lit(1,tail)+virt(concat,0,1)+obj(0)+virt(sendJs,10,0)
 patch(u,skip);u+=[14]
 addMethod(takeFrame,guarded(13,3,6,u,virt(closeCam,10)+report(10,'failed')))
 maps.append((0x2000,3,here()))
 def classData(init,offset,virtual):
  raw=bytes([0,2 if init==mc else 0,1,len(virtual)])
  if init==mc:raw+=ul(fi('camera'))+ul(2)+ul(fi('texture')-fi('camera'))+ul(2)
  raw+=ul(mi(init))+ul(0x10001)+ul(offset)
  last=0
  for m,flags,pos in sorted(virtual,key=lambda v:mi(v[0])):
   raw+=ul(mi(m)-last)+ul(flags)+ul(pos);last=mi(m)
  return add(raw)
 cd=classData(mc,ctor,[(back,1,backCode),(mo,4,create),(reply,1,replyCode),(result,4,resultCode)]+directMethods)
 kd=classData(kc,cameraCtor,[(permission,1,permissionCode),(title,1,titleCode),(chooser,1,chooseCode)])
 pd=classData(hc,providerCtor,providerMethods)
 align()
 mapoff=here();maps.append((0x1000,1,mapoff));add(I(len(maps))+b''.join(H(k,0)+I(cnt,o) for k,cnt,o in maps))
 header=I(here(),112,0x12345678,0,0,mapoff,len(strs),offS,len(types),offT,len(protos),offP,len(fields),offF,len(methods),offM,3,offC,len(data),off)
 body=header+st+I(*(si(t) for t in types))+pt+ft+met+I(ti(K),1,ti(C),0,nil,0,kd,0)+I(ti(M),1,ti(A),refs[interfaces],nil,0,cd,0)+I(ti(Hc),1,ti(CP),0,nil,0,pd,0)+data
 assert len(body)+32==here()
 rest=hashlib.sha1(body).digest()+body
 return b'dex\n035\0'+I(zlib.adler32(rest))+rest
def signing_key():
 file=Path('.signing.pem')
 if not file.exists():
  key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
  with os.fdopen(os.open(file,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as fh:fh.write(key.private_bytes(serial.Encoding.PEM,serial.PrivateFormat.PKCS8,serial.NoEncryption()))
  name=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,'CalSnap Android Preview')])
  cert=x509.CertificateBuilder().subject_name(name).issuer_name(name).serial_number(x509.random_serial_number()).public_key(key.public_key()).not_valid_before(datetime.datetime(2025,1,1)).not_valid_after(datetime.datetime(2055,1,1)).sign(key,hashes.SHA256())
  Path('signer.der').write_bytes(cert.public_bytes(serial.Encoding.DER))
 return serial.load_pem_private_key(file.read_bytes(),password=None),Path('signer.der').read_bytes()
def lp(x):return I(len(x))+x
def sha(x):return hashlib.sha256(x).digest()
def sign(data):
 k,cert=signing_key();pub=k.public_key().public_bytes(serial.Encoding.DER,serial.PublicFormat.SubjectPublicKeyInfo)
 end=data[-22:];start=int.from_bytes(end[16:20],'little');parts=[data[:start],data[start:-22],end]
 assert all(0<len(x)<1048576 for x in parts)
 digest=sha(b'\x5a'+I(3)+b''.join(sha(b'\xa5'+lp(z)) for z in parts))
 alg=I(0x103)
 signed=lp(lp(alg+lp(digest)))+lp(lp(cert))+lp(b'')
 sig=k.sign(signed,padding.PKCS1v15(),hashes.SHA256())
 signer=lp(signed)+lp(lp(alg+lp(sig)))+lp(pub)
 v2=lp(lp(signer));pair=Q(len(v2)+4)+I(0x7109871a)+v2
 size=Q(len(pair)+24)
 block=size+pair+size+b'APK Sig Block 42'
 return parts[0]+block+parts[1]+end[:16]+I(start+len(block))+end[20:]
if __name__=='__main__':
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
  z.writestr('AndroidManifest.xml',manifest());z.writestr('classes.dex',dex());z.write('index.html','assets/index.html')
  prompt=Path('index.html').read_text().split('const labelPrompt=`',1)[1].split('`',1)[0]
  assert 'schema_version' in prompt
  z.writestr('assets/label.txt',prompt)
  meal=Path('index.html').read_text().split('const mealPrompt=`',1)[1].split('`',1)[0]
  assert 'meal_estimate' in meal and 'dishware' in meal
  z.writestr('assets/meal.txt',meal)
  z.write('classes2.dex','classes2.dex')
 out=sign(buf.getvalue());Path('CalSnap-0.7.0.apk').write_bytes(out)
 print(len(out),len(dex()))
