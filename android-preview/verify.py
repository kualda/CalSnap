import struct,hashlib,zlib,zipfile,io
from pathlib import Path
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
a=Path('CalSnap-0.7.0.apk').read_bytes()
def u(b,i=0,n=4):return int.from_bytes(b[i:i+n],'little')
def split(b):
 l=u(b);assert len(b)>=4+l
 return b[4:4+l],b[4+l:]
def one(b):
 v,tail=split(b);assert not tail;return v
e=a[-22:];assert e[:4]==b'PK\005\006'
cd=u(e,16);assert a[cd-16:cd]==b'APK Sig Block 42'
pos=cd-8-u(a,cd-24,8);assert u(a,pos,8)==cd-pos-8
assert u(a,pos+8,8)==cd-pos-40 and u(a,pos+16)==0x7109871a
block=one(one(a[pos+20:cd-24]))
signed,rest=split(block);sig,rest=split(rest);pub=one(rest)
sig=one(sig);assert u(sig)==0x103
dig,rest=split(signed);cert,attrs=split(rest);assert one(attrs)==b''
assert one(cert)==Path('signer.der').read_bytes()
key=x509.load_der_x509_certificate(one(cert)).public_key()
assert key.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)==pub
key.verify(one(sig[4:]),signed,padding.PKCS1v15(),hashes.SHA256())
sec=(a[:pos],a[cd:-22],e[:16]+pos.to_bytes(4,'little')+e[20:])
out=hashlib.sha256(b'\x5a\3\0\0\0')
for b in sec:out.update(hashlib.sha256(b'\xa5'+len(b).to_bytes(4,'little')+b).digest())
assert out.digest()==one(one(dig)[4:])
print('APK v2 RSA signature and content digest verified')
z=zipfile.ZipFile(io.BytesIO(a));assert z.testzip()==None
assert z.read('assets/index.html')==Path('index.html').read_bytes()
native=z.read('classes2.dex')
assert native==Path('classes2.dex').read_bytes() and native[:4]==b'dex\n'
assert u(native,32)==len(native) and u(native,8)==zlib.adler32(native[12:]) and native[12:32]==hashlib.sha1(native[32:]).digest()
assert z.read('assets/label.txt') in z.read('assets/index.html')
assert z.read('assets/meal.txt') in z.read('assets/index.html')
for cls in (b'MealBridge',b'LabelActivity',b'Plan',b'LoginService',b'AccountActivity',b'SignInAttempt',b'Vault',b'Session'):
 assert b'Lapp/calsnap/auth/'+cls+b';' in native
assert b'CalSnap.Account' in z.read('assets/index.html')
d=z.read('classes.dex');assert u(d,32)==len(d) and u(d,8)==zlib.adler32(d[12:]) and d[12:32]==hashlib.sha1(d[32:]).digest()
m=u(d,52);prev=-1
for i in range(u(d,m)):
 t,_,cnt,off=struct.unpack_from('<HHII',d,m+4+12*i)
 assert prev<off<len(d);prev=off
def table(k):return u(d,56+k*8),u(d,60+k*8)
count,off=table(0)
strings=[d[u(d,off+i*4)+1:].split(b'\0')[0].decode() for i in range(count)]
assert strings==sorted(strings)
count,off=table(1);types=[strings[u(d,off+4*i)] for i in range(count)]
assert types==sorted(types)
count,off=table(2);protos=[]
for i in range(count):
 short,ret,params=struct.unpack_from('<III',d,off+i*12)
 pars=[] if params==0 else [types[u(d,params+4+2*j,2)] for j in range(u(d,params))]
 descriptor=strings[short]
 full=[types[ret]]+pars
 assert len(descriptor)==len(full), (descriptor,full)
 for pos,(symbol,typ) in enumerate(zip(descriptor,full)):
  assert symbol in ('VZBSCIJFDL' if pos==0 else 'ZBSCIJFDL'), (descriptor,full)
  assert (typ.startswith(('L','[')) if symbol=='L' else typ==symbol), (descriptor,full)
 if any(t.startswith('[') for t in full):print('Array prototype',descriptor,full)
 protos.append((types[ret],pars))
assert protos==sorted(protos)
count,off=table(3);fields=[]
for i in range(count):
 owner,typ,n=struct.unpack_from('<HHI',d,off+i*8)
 fields.append((types[owner],strings[n],types[typ]))
assert fields==sorted(fields) and len(fields)==4
count,off=table(4);methods=[]
for i in range(count):
 t,pr,n=struct.unpack_from('<HHI',d,off+i*8)
 methods.append((types[t],strings[n],protos[pr]))
assert methods==sorted(methods)
def leb():
 global ptr
 v=0;shift=0
 while True:
  b=d[ptr];ptr+=1;v|=(b&127)<<shift
  if b<128:return v
  shift+=7
count,start=table(5);assert count==3
for idx in range(count):
 off=start+idx*32
 print('Class:',types[u(d,off)],'extends',types[u(d,off+8)])
 ptr=u(d,off+24)
 nvirtual=[3,10,7][idx]
 assert [leb() for i in range(4)]==[0,2 if idx==1 else 0,1,nvirtual]
 if idx==1:
  first,flag,second,flag2=leb(),leb(),leb(),leb()
  assert fields[first][1]=='camera' and fields[first+second][1]=='texture' and flag==flag2==2
  interfaces=u(d,off+12)
  assert u(d,interfaces)==2
  assert [types[u(d,interfaces+4+2*i,2)].split('$')[-1] for i in range(2)]==['AutoFocusCallback;','PreviewCallback;']
 prior=0
 for _ in range(nvirtual+1):
  mi,access,c=leb(),leb(),leb();assert c%4==0
  if _>0:mi+=prior;prior=mi
  n=u(d,c+12);code=struct.unpack_from('<'+'H'*n,d,c+16)
  regs,ins,outs,tries=struct.unpack_from('<4H',d,c)
  assert ins==1+len(methods[mi][2][1]) and regs>=ins
  if tries:
   assert tries==1
   pos=c+16+2*(n+n%2)
   startpc,span,handler=struct.unpack_from('<IHH',d,pos)
   assert startpc+span<=n and handler==1
   assert d[pos+8:pos+10]==bytes([1,0])
   saveptr=ptr;ptr=pos+10;catch=leb();ptr=saveptr
   assert code[catch]&255==13 and catch>=startpc+span
  i=0;calls=[];pcs=set();targets=[]
  while i<n:
   pcs.add(i)
   op=code[i]&255
   if op in (110,111,112,113,114,36):
    total=code[i]>>12
    assert total<=4 and (op==36 or total<=outs)
    assert all(((code[i+2]>>(4*k))&15)<regs for k in range(total))
   if op in [110,111,112,113,114]:
    cls,name,(ret,args)=methods[code[i+1]]
    assert sum(2 if arg in ("J","D") else 1 for arg in args)+(op!=113)==code[i]>>12
    calls.append(name);i+=3
   elif op in [51,56,57]:
    targets.append(i+code[i+1])
    i+=2
   elif op in [82,84,91]:
    owner,name,typ=fields[code[i+1]]
    assert (op==82)==(typ=='I') and (code[i]>>12)<regs and ((code[i]>>8)&15)<regs
    i+=2
   elif op==118:
    cls,name,(ret,args)=methods[code[i+1]]
    assert name=='<init>' and len(args)+1==code[i]>>8 and code[i]>>8<=outs and code[i+2]+len(args)<regs
    i+=3
   elif op==40:
    targets.append(i+(code[i]>>8));i+=1
   elif op in [19,26,31,32,34]:i+=2
   elif op==36:i+=3
   elif op in [1,7,10,11,12,13,14,15,17,18]:i+=1
   else:raise ValueError(op)
  assert set(targets)<=pcs and i==n
  assert (code[-1]&255) in [14,15,17]
  print(methods[mi][1],calls)
x=z.read('AndroidManifest.xml');assert len(x)==u(x,4)
ptr=8;stack=[]
while ptr<len(x):
 t,hs,size=struct.unpack_from('<HHI',x,ptr);assert size%4==0 and size
 if t==1:
  values=[]
  for j in range(u(x,ptr+8)):
   k=ptr+u(x,ptr+20)+u(x,ptr+hs+4*j)
   values.append(x[k+2:k+2+2*u(x,k,2)].decode('utf-16le'))
 if t==258:
  name=values[u(x,ptr+20)];stack.append(name);attrs={}
  for j in range(u(x,ptr+28,2)):
   n,idx,raw,l,zero,kind,v=struct.unpack_from('<IIIHBBI',x,ptr+36+j*20)
   attrs[values[idx]]=values[v] if kind==3 else v
  if name=='service':
   assert attrs=={'name':'app.calsnap.auth.LoginService','exported':0,'foregroundServiceType':2048}
  print(name,attrs)
 if t==259:assert values[u(x,ptr+20)]==stack.pop()
 ptr+=size
assert not stack and ptr==len(x)
