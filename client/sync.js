window.rkAndroidAlerts=location.hostname==="rk.invalid"&&navigator.userAgent.includes("RKAlerts/1")
const sb=window.supabase?.createClient('https://rmwbyxyydrdnclwtxupw.supabase.co','sb_publishable_XdISawIPy0Ur1tJdhHLVQg_Xyv_D4oH',{auth:{detectSessionInUrl:false,storageKey:'rk-couple-v1'}})
const empty=()=>({couple:'',start:'',items:[]})
let uid='',rows={},people=[],local,connected=false,busy=false,again=false,epoch=0,stream,notice='',saveTail=Promise.resolve()
const uuid=()=>crypto.randomUUID()
const cloudBtn=document.querySelector('#cloudBtn')
const cacheKey=()=>uid?'pair:'+uid:1
function readCache(key){
 return new Promise((resolve,reject)=>{
 const q=db.transaction('rk').objectStore('rk').get(key)
 q.onsuccess=()=>resolve(q.result)
 q.onerror=()=>reject(q.error)
 })
}
function persist(key,value){
 const job=saveTail.then(()=>new Promise((ok,fail)=>{
 const tx=db.transaction('rk','readwrite')
 tx.objectStore('rk').put(value,key)
 tx.oncomplete=ok
 tx.onabort=()=>fail(tx.error)
 }))
 saveTail=job.catch(()=>{})
 return job
}
function syncStatus(){
 const dirty=Object.values(rows).filter(r=>r.dirty).length
 const label=!uid?'Só neste aparelho':notice||(!navigator.onLine?'Offline':busy?'Sincronizando…':dirty?'Aguardando envio':connected?'Sincronizado':'Conectando…')
 paintAvatar()
 document.querySelector('#cloudLabel').textContent=label+(dirty?' · '+dirty+' pendente(s)':'')
 const state=form.querySelector('#stateLabel')
 if(state)state.textContent=document.querySelector('#cloudLabel').textContent
}
function value(id){return rows[id]?.doc}
function person(id){return people.find(p=>p.id===id)?.name||'Pessoa do casal'}
function display(){
 const info=value('couple')||{}
 const items=Object.entries(rows).filter(([id,r])=>r.doc&&id!=='couple'&&!id.includes(':')).map(([id,r])=>{
 const item={...r.doc,id,by:r.author}
 if(item.kind===9){
 const scores=people.map(p=>value('rating:'+id+':'+p.id)?.score).filter(n=>[1,2,3,4,5].includes(n))
 if(scores.length)item.score=scores.reduce((a,b)=>a+b,0)/scores.length
 }
 return item
 })
 data={bodaNames:info.bodaNames||{},start:info.start||'',couple:info.couple||'',items}
}
function stage(target,id,doc){
 const old=target[id]
 target[id]={author:old?.author||uid,base:old?.base||null,dirty:uuid(),doc}
}
function enqueue(target,item){
 const {id,by,...doc}=item
 stage(target,id,doc)
}
async function savePair(next){
 const target={...rows}
 if(next.bodaNames!==data.bodaNames||next.start!==data.start||next.couple!==data.couple)stage(target,'couple',{start:next.start,couple:next.couple,bodaNames:next.bodaNames})
 const kept=new Set()
 for(const item of next.items){
  if(!item.id)item.id=uuid()
  kept.add(item.id)
  if(!data.items.includes(item)){
   enqueue(target,item)
   if(item.kind===9)stage(target,'rating:'+item.id+':'+uid,{score:item.score})
  }
 }
 for(const item of data.items)if(!kept.has(item.id))stage(target,item.id,null)
 await commitLocal(target)
}
async function commitLocal(target){
 epoch++
 const key=cacheKey()
 const prior=rows
 rows=target
 try{await persist(key,{rows:target,people})}
 catch{rows=prior;message('Sem espaço local. Libere espaço antes de tentar de novo.');return}
 if(key!==cacheKey())return
 display();modal.close();render();syncStatus();sync();return true
}
function result(res){if(res.error)throw res.error;return res.data}
const sentMedia=new Set()
const bucket=sb?.storage.from('rk')
async function media(src){
 if(!src)return null
 const blob=await (await fetch(src)).blob()
 const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
 const key=uid+'/'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')+'.jpg'
 if(sentMedia.has(key))return key
 const upload=await bucket.upload(key,blob,{contentType:'image/jpeg'})
 if(upload.error&&upload.error.statusCode!=409&&!/already exists/i.test(upload.error.message))throw upload.error
 sentMedia.add(key)
 return key
}
async function pack(doc){
 if(!doc)return null
 const packed={...doc}
 delete packed.photo
 if(doc.photo||doc.photos){
  packed.photos=[]
  for(const src of photos(doc))packed.photos.push(await media(src))
 }
 if(doc.attachments){packed.attachments=[];for(const src of doc.attachments)packed.attachments.push(await media(src))}
 if(doc.letter)packed.letter=await media(doc.letter)
 return packed
}
async function unpack(doc,id){
 if(!doc)return null
 if(!id.includes(':')&&id!=='couple'&&(!Number.isInteger(doc.kind)||!types[doc.kind]||typeof doc.title!=='string'||typeof doc.note!=='string'||!/^\d{4}-\d\d-\d\d$/.test(doc.day)))throw Error('invalid')
 if(id==='couple'&&doc.start&&(!/^\d{4}-\d\d-\d\d$/.test(doc.start)||doc.start<'1900-01-01'||doc.start>today()||iso(date(doc.start))!==doc.start))throw Error('invalid')
 async function fetchPhoto(path){
  if(!/^[0-9a-f-]{36}\/[0-9a-f]{64}\.jpg$/.test(path))throw Error('invalid')
  const blob=result(await bucket.download(path))
  return new Promise((ok,fail)=>{
   const reader=new FileReader()
   reader.onload=()=>ok('data:image/jpeg;base64,'+reader.result.split(',')[1])
   reader.onerror=fail
   reader.readAsDataURL(blob)
  })
 }
 const copy={...doc}
 delete copy.photo
 if(doc.photos)copy.photos=await Promise.all(doc.photos.map(fetchPhoto))
 if(doc.attachments)copy.attachments=await Promise.all(doc.attachments.map(fetchPhoto))
 if(doc.letter)copy.letter=await fetchPhoto(doc.letter)
 return copy
}
let toastTimer
const androidInbox=window.rkAndroidAlerts&&navigator.userAgent.includes('RKInbox/1')
let letterTarget=''
function openTarget(){
 if(!letterTarget||!uid||modal.open||panel.open||viewer.open)return
 const [id,reply]=letterTarget.split(':')
 const k=data.items.findIndex(i=>i.kind===8&&i.id===id)
 if(k<0||reply&&!data.items[k].reply)return
 letterTarget=''
 go(9);openLetter(k)
 if(reply)requestAnimationFrame(()=>form.querySelector('.letter hr')?.scrollIntoView({block:'start'}))
}
window.checkLetterTap=()=>{
 if(!androidInbox||!uid)return
 const target=prompt('rk-tap','')
 if(!target)return
 letterTarget=target
 openTarget()
 if(letterTarget)sync()
}
async function registerInbox(){
 if(!androidInbox||!uid)return
 const user=uid,key='rk-inbox:'+user
 let secret=localStorage.getItem(key)
 if(!secret){secret=(uuid()+uuid()).replaceAll('-','');localStorage.setItem(key,secret)}
 const res=await sb.rpc('rk_mural_register',{secret,enabled:true})
 if(!res.error&&uid===user)prompt('rk-inbox',secret)
}
function alertNote(text,id,reply){
 if(window.rkAndroidAlerts){
  prompt('rk-note',androidInbox?JSON.stringify({id,reply,text}):text)
 }else if(window.Notification?.permission==='granted'){
  try{
   const n=new Notification('Mural',{body:text})
   n.onclick=()=>{window.focus();letterTarget=id+(reply?':reply':'');openTarget()}
  }catch{}
 }
}
function enableAlerts(){
 if(window.rkAndroidAlerts)prompt('rk-enable','')
 else if(window.Notification)Notification.requestPermission().then(v=>message(v==='granted'?'Avisos ativados neste navegador.':'Permita notificações nas configurações do navegador.'))
}
function muralNotice(r,old,user){
 const doc=r.payload
 if(doc?.kind!==8)return
 if(!old&&r.author!==user){
  const name=person(r.author)
  const templates=[name+' escreveu um recadinho no mural! 💙','Chegou uma cartinha de '+name+' para você! 💌',name+' deixou um pouquinho de amor no mural. 💙','Tem uma surpresa de '+name+' esperando por você! 💙','Seu amor deixou uma mensagem especial! 💌']
  return templates[Math.floor(Math.random()*templates.length)]
 }
 if(doc.reply&&!old?.doc?.reply&&r.author===user&&doc.reply.by!==user)return person(doc.reply.by)+' respondeu ao seu recadinho! 💙'
}
async function sync(){
 if(!uid||!sb)return
 if(busy){again=true;return}
 if(!navigator.onLine){syncStatus();return}
 busy=true;notice='';syncStatus()
 const mark=epoch,key=cacheKey()
 try{
  const members=result(await sb.from('rk_members').select('*').order('slot'))
  if(!members.some(p=>p.id===uid))throw Error('membership')
  const target={...rows}
  const remote=[]
  for(let offset=0;;offset+=250){
   const batch=result(await sb.from('rk_records').select('*').order('id').range(offset,offset+249))
   remote.push(...batch)
   if(batch.length<250)break
  }
  if(mark!==epoch)return
  let changed=people.length!==members.length||members.some((m,i)=>m.id!==people[i]?.id||m.name!==people[i]?.name),conflict=false
  let visibleChange=changed
  const alerts=[]
  for(const r of remote){
   const old=target[r.id]
   if(old?.base===r.version)continue
   if(old?.dirty===r.version){
    target[r.id]={...old,dirty:null,base:r.version};changed=true;continue
   }
   if(old?.dirty){
    if(old.doc&&!r.id.includes(':')&&r.id!=='couple'){
     stage(target,uuid(),{...old.doc,title:old.doc.title+' (cópia offline)'})
     conflict=true
    }else if(old.doc){
     target[r.id]={...old,base:r.version}
     continue
    }else conflict=true
   }
   if(connected||people.length)alerts.push([r,old])
   visibleChange=true
   target[r.id]={doc:await unpack(r.payload,r.id),base:r.version,author:r.author}
   changed=true
  }
  for(const [id,r] of Object.entries(target)){
   if(!r.dirty)continue
   if(mark!==epoch)return
   const doc=await pack(r.doc)
   if(mark!==epoch)return
   const accepted=result(await sb.rpc('rk_write',{rid:id,doc,expected:r.base,stamp:r.dirty}))
   if(!accepted){again=true;continue}
   target[id]={...r,base:r.dirty,dirty:null};changed=true
  }
  if(mark!==epoch)return
  if(changed){
   if(visibleChange&&(modal.open||viewer.open||panel.open)){notice='Atualização pendente';return}
   await persist(key,{rows:target,people:members})
   if(mark!==epoch)return
   rows=target;people=members
   mondayUpdate()
   if(visibleChange)refreshShared()
   for(const [r,old] of alerts){
    const text=muralNotice(r,old,uid)
    if(text&&letterTarget.split(':')[0]!==r.id)alertNote(text,r.id,r.author===uid)
   }
   openTarget()
   if(conflict)message('Houve duas alterações no mesmo registro. Confira a versão compartilhada e as cópias offline.')
  }
  connected=true
 }catch(err){
  notice=err.status===401||err.code==='PGRST301'?'Entre novamente':'Sincronização pendente'
 }finally{
  busy=false;syncStatus()
  if(again){again=false;setTimeout(sync,500)}
 }
}
const nativeMondays=window.rkAndroidAlerts&&navigator.userAgent.includes('RKWeekly/1')
const firstAlert='2026-12-21'
const brazilClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
function approvedMonday(){
 return people.some(p=>value('profile:'+p.id)?.monday===firstAlert)
}
function mondayUpdate(){
 if(!uid)return
 const approved=approvedMonday()
 if(nativeMondays)return prompt('rk-weekly',approved?'today':'on')
 const now=brazilClock.format(new Date()),day=now.slice(0,10)
 const weeks=(Date.parse(day)-Date.parse('2026-01-12'))/604800000
 if(!Number.isInteger(weeks)||day<firstAlert||now.slice(11,16)<'09:00'||day===firstAlert&&!approved)return
 const key='rk-monday:'+uid
 if(localStorage.getItem(key)===day)return
 const title='Nossas segundas 💙',body='Hoje é a nossa '+(weeks+1)+'ª segunda-feira juntinhos!'
 if(document.hidden){
  if(window.Notification?.permission!=='granted')return
  try{new Notification(title,{body,tag:'rk-monday'})}catch{return}
 }else{
  if(modal.open||viewer.open||panel.open)return
  const toast=document.querySelector('#rkToast')
  toast.onclick=()=>{toast.hidden=true;go(0)}
  toast.textContent=body;toast.hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,9000)
 }
 localStorage.setItem(key,day)
}
function mondayPanel(){
 const mode=mondayUpdate()
 return `<h3>Nossas segundas 💙</h3><small>Segunda-feira às 09:00 · Brasília</small>
 ${mode==='approx'?'<button type=button onclick="prompt(\'rk-weekly\',\'settings\')">Permitir horário exato</button>':''}
 ${brazilClock.format(new Date()).startsWith(firstAlert)&&!approvedMonday()?'<button type=button class=primary onclick="authorizeMonday()">Autorizar aviso de hoje para o casal</button>':''}`
}
function authorizeMonday(){
 message('Enviar o aviso da 50ª segunda-feira para vocês dois hoje?',async()=>{
  if(!uid||approvedMonday()||!brazilClock.format(new Date()).startsWith(firstAlert))return
  const target={...rows},id='profile:'+uid
  stage(target,id,{...value(id),monday:firstAlert})
  if(await commitLocal(target))mondayUpdate()
 },'Autorizar')
}
if(!nativeMondays)setInterval(mondayUpdate,30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)mondayUpdate()})
function defaultAlerts(){
 if(window.rkAndroidAlerts){
  if(!localStorage.getItem('rk-alerts-requested')){
   localStorage.setItem('rk-alerts-requested','1')
   prompt('rk-enable','')
  }
 }else if(window.Notification?.permission==='default'){
  const ask=e=>{
   if(!e.isTrusted)return
   document.removeEventListener('click',ask)
   if(uid&&Notification.permission==='default')Notification.requestPermission().catch(()=>{})
  }
  document.addEventListener('click',ask)
 }
}
async function connect(user){
 uid=user.id;epoch++
 defaultAlerts()
 const saved=await readCache(cacheKey())
 rows=saved?.rows||{};people=saved?.people||[]
 mondayUpdate()
 display();render();syncStatus()
 registerInbox().catch(()=>{})
 window.checkLetterTap()
 stream=sb.channel('rk-live').on('postgres_changes',{event:'*',schema:'public',table:'rk_records'},sync)
 .on('postgres_changes',{event:'*',schema:'public',table:'rk_members'},sync).subscribe(state=>{if(state==='SUBSCRIBED')sync()})
 await sync()
}
async function startRK(){
 localAvatar=await readCache('avatar')||'';cover=await readCache('cover')||bundledCover
 local=await readCache(1)||empty()
 let cached
 try{cached=sb&&(await sb.auth.getSession()).data.session}catch{}
 if(cached)await connect(cached.user)
 else{if(androidInbox)prompt('rk-inbox','');if(nativeMondays)prompt('rk-weekly','off');data=local;render();syncStatus()}
 cloudBtn.disabled=false
}
addEventListener('online',()=>{sync();registerInbox().catch(()=>{})})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
setInterval(()=>{
 if(!document.hidden&&navigator.onLine&&(stream?.state!=='joined'||!connected||notice||Object.values(rows).some(r=>r.dirty)))sync()
},30000)
for(const dialog of [modal,viewer,panel])dialog.addEventListener('close',()=>{if(notice==='Atualização pendente')sync();openTarget()})
function authentication(register=false){
 show(`<h3>${register?'Ativar minha conta':'Entrar no RK'}</h3>
 <p>${register?'Cada pessoa cria seu próprio usuário. Guarde seu usuário e sua senha. Não há recuperação por e-mail.':'Entre para ver o espaço compartilhado.'}</p>
 ${register?'<label>Seu nome<input required name=name maxlength=40></label><label>Código de ativação ou convite<input required name=token autocapitalize=none autocomplete=off></label>':''}
 <label>Usuário<input name=login required autocomplete=username autocapitalize=none placeholder="Letras, números e _"></label>
 <label>Senha<input type=password required name=password autocomplete="${register?'new-password':'current-password'}" placeholder="Mínimo de 10 caracteres"></label>
 <button type=button class=on onclick="authentication(${!register})">${register?'Já tenho conta':'Criar conta com código'}</button>`,async f=>{
 const login=f.get('login').trim().toLowerCase(),password=f.get('password')
 if(!/^[a-z0-9_]{4,30}$/.test(login)||password.length<10||new TextEncoder().encode(password).length>72)return message('Use um usuário de 4 a 30 letras sem acentos, números ou _. A senha precisa ter pelo menos 10 caracteres e até 72 bytes.')
 const btn=form.querySelector('.primary')
 btn.disabled=true;btn.textContent='Aguarde…'
 try{
  if(register){
   const check=result(await sb.functions.invoke('rk-register',{body:{token:f.get('token').trim().toLowerCase(),login,password,name:f.get('name')}}))
   if(!check.ok)return message('Confira o código, o prazo do convite e se o usuário já existe.')
  }
  const session=result(await sb.auth.signInWithPassword({email:login+'@rk.invalid',password}))
  modal.close();page=0
  await connect(session.user)
  account()
 }catch{message('Não foi possível entrar. Confira sua conexão, usuário e senha. Se você já se cadastrou, tente Entrar.')}
 finally{btn.disabled=false;btn.textContent=register?'Ativar conta':'Entrar'}
 })
 form.querySelector('.primary').textContent=register?'Ativar conta':'Entrar'
}
function importLocal(source=local){
 if(!connected)return message('Conecte-se antes de importar.')
 message('Compartilhar os registros desta cópia, incluindo fotos e cartas, com o casal? Os dados atuais serão mantidos. Importações repetidas podem duplicar registros.',async()=>{
 const target={...rows}
 if(source===local&&local.sharedWith===uid)return message('Os dados locais já foram compartilhados. Para adicionar outros registros, importe uma cópia.')
 if(source.start||source.bodaNames){
  const current=value('couple')
  stage(target,'couple',{start:current?.start||source.start,couple:current?.couple||source.couple,bodaNames:{...source.bodaNames,...current?.bodaNames}})
 }
 for(const i of source.items){
  const id=uuid()
  enqueue(target,{...i,id})
  if(i.kind===9)stage(target,'rating:'+id+':'+uid,{score:i.score})
 }
 const saved=await commitLocal(target)
 if(saved&&source===local){
  local={...local,sharedWith:uid}
  await persist(1,local)
 }
 },'Compartilhar')
}
async function invite(){
 try{
  const code=result(await sb.rpc('rk_invite'))
  if(!code)return message('O casal já tem duas contas.')
  panel.innerHTML=`<h3>Convite do casal</h3><p>Compartilhe somente com seu par. Válido uma vez por 24 horas. Um novo convite substitui este.</p><input readonly value="${esc(code)}" onclick="this.select()"><div class=row><button onclick="panel.close()">Fechar</button><button class=primary>Copiar</button></div>`
  panel.querySelector('.primary').onclick=async e=>{
   panel.querySelector('input').select()
   try{await navigator.clipboard.writeText(code);e.target.textContent='Copiado'}catch{document.execCommand('copy')}
  }
  panel.showModal()
 }catch{message('Não foi possível criar um convite. Tente novamente com internet.')}
}
async function leave(){
 if(Object.values(rows).some(r=>r.dirty))return message('Aguarde o envio dos registros pendentes antes de sair.')
 message('Sair da conta? O app voltará aos registros locais deste dispositivo.',async()=>{
  epoch++
  await sb.removeChannel(stream)
  if(androidInbox){
   const key='rk-inbox:'+uid,secret=localStorage.getItem(key)
   if(secret)await sb.rpc('rk_mural_register',{secret,enabled:false})
   prompt('rk-inbox','');localStorage.removeItem(key)
  }
  const out=await sb.auth.signOut({scope:'local'})
  if(out.error){message('Falha ao sair. Verifique sua conexão.');return}
  if(nativeMondays)prompt('rk-weekly','off')
  await persist(cacheKey(),null)
  location.reload()
 },'Sair')
}
const bundledCover='__RK_COVER__'
let localAvatar='',cover=''
function profilePicture(){
 return (uid?value('profile:'+uid)?.photos?.[0]:localAvatar)||''
}
function paintAvatar(){
 const src=profilePicture()
 if(cloudBtn.dataset.source===src)return
 cloudBtn.dataset.source=src
 cloudBtn.innerHTML=src?`<img alt="" src="${esc(src)}">`:'<svg viewBox="0 0 24 24" width="26" aria-hidden="true" fill="currentColor"><circle cx="12" cy="8" r="5"/><path d="M3 22a9 8 0 0118 0Z"/></svg>'
}
async function setCover(input){
 const file=input.files[0]
 if(!file)return
 try{
  const image=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),scale=Math.min(1,960/Math.max(image.width,image.height))
  canvas.width=image.width*scale;canvas.height=image.height*scale
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  const src=canvas.toDataURL('image/png')
  await persist('cover',src)
  cover=src;modal.close();go(0)
 }catch{message('Não foi possível salvar a ilustração.')}
}
async function resetCover(){
 await persist('cover','');cover=bundledCover;modal.close();go(0)
}
function account(){
 form.onsubmit=e=>e.preventDefault()
 const picture=profilePicture()
 form.innerHTML=`<div class=row><h3>Meu perfil</h3><button type=button onclick="modal.close()">Fechar</button></div>
 <div class=member>${picture?`<img alt="Perfil" src="${esc(picture)}">`:'♡'}<div><strong>${uid?esc(person(uid)):'Neste aparelho'}</strong><br><small id=stateLabel>${esc(document.querySelector('#cloudLabel').textContent)}</small></div></div>
 <label class=upload>Minha foto de perfil<input type=file multiple accept="image/*" onchange="avatar(this)"></label>
 ${!uid?'<button class=primary type=button onclick="authentication()">Conectar casal</button>':`
 ${people.filter(p=>p.id!==uid).map(p=>`<div class=member>${value('profile:'+p.id)?.photos?.[0]?`<img src="${esc(value('profile:'+p.id).photos[0])}" alt="Perfil">`:'♡'} ${esc(p.name)}</div>`).join('')}
 ${people.length===1&&people[0].slot===1?'<button type=button class=primary onclick="invite()">Gerar convite</button>':''}
 ${(local.items.length||local.start||local.bodaNames)&&local.sharedWith!==uid?`<button type=button class=on onclick="importLocal()">Compartilhar dados locais (${local.items.length})</button>`:''}
 ${window.rkAndroidAlerts||window.Notification?'<button type=button onclick="enableAlerts()">Ativar avisos do mural</button>':""}
 ${mondayPanel()}
 <button type=button onclick="modal.close();sync()">Sincronizar agora</button>`}
 <h3>Cópia dos registros</h3><div class=row><button type=button class=on onclick="backup()">Baixar cópia</button><button type=button class=on onclick="restore.click()">Importar cópia</button></div>
 <label class=upload>Ilustração do início neste aparelho<input type=file multiple accept="image/*" onchange="setCover(this)"></label>
 ${cover&&cover!==bundledCover?'<button type=button onclick="resetCover()">Restaurar ilustração</button>':''}
 ${uid?'<p>Os dois podem ver e editar os registros compartilhados. As cápsulas são ocultadas apenas na interface.</p><button type=button onclick="leave()">Sair</button>':''}`
 if(!modal.open)modal.showModal()
}
async function avatar(input){
 if(!input.files.length)return
 try{
 const photo=await jpeg(input.files[0])
 if(!input.isConnected||!modal.open)return
 if(!uid){await persist('avatar',photo);localAvatar=photo;paintAvatar();account();return}
 const target={...rows}
 stage(target,'profile:'+uid,{...value('profile:'+uid),photos:[photo]})
 await commitLocal(target)
 }catch{message('Não foi possível ler a foto.')}
}
function ratings(i){
 if(!uid)return stars(i.score)
 const scores=people.map(p=>[p.name,value('rating:'+i.id+':'+p.id)?.score]).filter(([,n])=>n)
 return stars(Math.round(i.score))+'<small>Média '+Number(i.score).toLocaleString('pt-BR')+' / 5<br>'+scores.map(([n,s])=>esc(n)+' · '+esc(s)).join(' / ')+'</small>'
}
