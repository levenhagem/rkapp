const deck=new Audio()
let activeTrack=null,localSource='',fadeTimer
function audioKey(id){return 'audio:'+cacheKey()+':'+id}
function trackEmbed(link){
 if(!music(link))return ''
 let u
 try{u=new URL(link)}catch{return ''}
 const host=u.hostname.replace(/^(www|m|music)\./,'')
 if(host==='open.spotify.com'){
  const m=u.pathname.match(/\/track\/([a-zA-Z0-9]{22})(?:\/|$)/)
  if(m)return 'https://open.spotify.com/embed/track/'+m[1]+'?theme=0'
 }
 const id=host==='youtu.be'?u.pathname.slice(1):host==='youtube.com'?u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1]:''
 return /^[\w-]{11}$/.test(id||'')?'https://www.youtube-nocookie.com/embed/'+id:''
}
function soundIcon(action){
 const paths={play:'M6 3L21 12 6 21Z',pause:'M5 4H10V20H5Z M14 4H19V20H14Z',prev:'M4 5H7V19H4Z M20 4L8 12 20 20Z',next:'M17 5H20V19H17Z M4 4L16 12 4 20Z'}
 return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[action]}"/></svg>`
}
function editCurrentTrack(){
 const reel=main.querySelector('.musicHead+.reel')
 if(reel)edit(+reel.children[reelIndex(reel)].dataset.index)
}
function focusTrack(card){
 const reel=card.parentElement
 reel.scrollTo({left:card.offsetLeft-reel.firstElementChild.offsetLeft,behavior:'instant'})
 card.classList.add('out')
 card.querySelector('.record').scrollIntoView({block:'center',inline:'center',behavior:'smooth'})
}
function playerCard(i,k){
 const cover=photos(i)[0],art=cover?`<img alt="Capa do disco" src="${esc(cover)}">`:'♫'
 return `<div class="slide track" data-index="${k}"><h3>${esc(i.title)}</h3><small>${esc(i.artist||'Artista não informado')}</small>
 <div class=record><div class=vinyl aria-hidden=true><div class=platter><div class=labelArt>${cover?art:'<span class=mark>RK</span>'}</div></div></div><div class=cover>${art}</div></div>
 <div class=transport><button aria-label="Anterior" onclick="stepTrack(this,-1)">${soundIcon('prev')}</button>
 <button class=listen aria-label="Reproduzir" onclick="playTrack(this)">${soundIcon('play')}</button>
 <button aria-label="Próxima" onclick="stepTrack(this,1)">${soundIcon('next')}</button></div>
 <div class=timeline><span>0:00</span><input type=range min=0 max=1 step=0.1 value=0 disabled aria-label="Posição da música"><span>–:––</span></div>
 <div class=provider></div><small class=playStatus role=status></small>
 <div class=trackLinks>${music(i.url)?`<a href="${esc(i.url)}" target="_blank" rel="noreferrer">Abrir link ↗</a>`:''}</div><p>${esc(i.note)}</p></div>`
}
function clockText(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function paintDeck(){
 if(!activeTrack)return
 const bar=activeTrack.querySelector('input'),duration=deck.duration
 bar.previousElementSibling.textContent=clockText(deck.currentTime)
 if(Number.isFinite(duration)&&duration>0){
  bar.disabled=false;bar.max=duration;bar.value=deck.currentTime;bar.style.setProperty("--played",100*deck.currentTime/duration+"%")
  bar.nextElementSibling.textContent=clockText(duration)
 }
}
function playIcon(card,playing){
 const button=card.querySelector('.listen')
 button.innerHTML=soundIcon(playing?'pause':'play')
 button.setAttribute('aria-label',playing?'Pausar':'Reproduzir')
 card.classList.toggle('spinning',playing)
}
function stopDeck(){
 if(!activeTrack)return
 clearInterval(fadeTimer)
 const card=activeTrack
 activeTrack=null
 deck.pause();deck.removeAttribute('src');deck.load()
 if(localSource)URL.revokeObjectURL(localSource)
 localSource=''
 card.classList.remove('out','embedded')
 card.querySelector('.provider').replaceChildren()
 card.querySelector('.playStatus').textContent=''
 const bar=card.querySelector('input')
 bar.disabled=true;bar.value=0;bar.style.setProperty('--played','0%');bar.nextElementSibling.textContent='–:––';bar.previousElementSibling.textContent='0:00'
 playIcon(card,false)
}
function stepTrack(button,step){
 const card=button.closest('.track'),list=card.parentElement
 const next=list.children[([...list.children].indexOf(card)+step+list.children.length)%list.children.length]
 next.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})
 playTrack(next.querySelector('.listen'))
}
function adjustVolume(){deck.volume=Math.min(1,deck.currentTime/1.5)}
deck.onplaying=()=>{
 if(!activeTrack||deck.paused)return
 focusTrack(activeTrack)
 activeTrack.querySelector('.playStatus').textContent=''
 playIcon(activeTrack,true)
 clearInterval(fadeTimer);adjustVolume()
 fadeTimer=setInterval(()=>{adjustVolume();if(deck.volume===1)clearInterval(fadeTimer)},40)
}
deck.onseeking=adjustVolume
deck.onpause=()=>{
 if(!activeTrack||!deck.paused)return
 clearInterval(fadeTimer);playIcon(activeTrack,false)
}
deck.ontimeupdate=deck.ondurationchange=paintDeck
deck.onended=()=>{
 const next=activeTrack?.nextElementSibling
 stopDeck()
 if(next){next.scrollIntoView({block:'nearest',inline:'center'});playTrack(next.querySelector('.listen'))}
}
async function trackAudio(item){
 const local=item.audioId&&await readCache(audioKey(item.audioId))
 if(local)return local
 const path=item.sharedAudio,user=uid
 if(!user||!sb||!/^[a-f0-9]{64}\.mp3$/.test(path))return null
 const key=audioKey(path)
 const cached=await readCache(key)
 if(cached)return cached
 try{
  const blob=result(await sb.storage.from('rk-audio').download(path))
  const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
  const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  if(uid!==user||hex+'.mp3'!==path)return null
  persist(key,blob).catch(()=>{})
  return blob
 }catch{return null}
}
async function playTrack(button){
 const card=button.closest('.track'),item=data.items[card.dataset.index]
 if(card===activeTrack&&!deck.paused){deck.pause();return}
 if(card===activeTrack&&card.classList.contains('embedded')){stopDeck();return}
 const status=card.querySelector('.playStatus')
 try{
  if(activeTrack!==card||!deck.hasAttribute('src')){
   stopDeck();activeTrack=card
   status.textContent='Carregando…'
   const file=await trackAudio(item)
   if(card!==activeTrack)return
   const embed=trackEmbed(item.url)
   if(!file&&embed){
    const frame=document.createElement('iframe')
    frame.title=item.title;frame.src=embed+(embed.includes('?')?'&':'?')+'autoplay=1&enablejsapi=1&playsinline=1';frame.allow='autoplay; encrypted-media; fullscreen'
    frame.height=embed.includes('spotify.com')?152:210
    card.querySelector('.provider').append(frame)
    card.classList.add('embedded','spinning');focusTrack(card)
    button.textContent='×';button.setAttribute('aria-label','Fechar player')
    status.textContent=item.sharedAudio?'Áudio indisponível agora. Usando o link original.':'Player externo • Para usar o fade-in, adicione um arquivo de áudio pelo lápis.'
    frame.onload=()=>{if(frame.isConnected&&embed.includes('youtube'))frame.contentWindow.postMessage(JSON.stringify({event:'listening',id:1}),'https://www.youtube-nocookie.com')}
    return
   }
   if(!file&&!music(item.url))throw Error()
   if(file)localSource=URL.createObjectURL(file)
   deck.src=localSource||item.url
   card.querySelector('input').oninput=e=>{if(activeTrack===card)deck.currentTime=+e.target.value}
   deck.volume=0
  }
  await deck.play()
 }catch(err){
  if(card!==activeTrack||err.name==='AbortError')return
  stopDeck()
  status.textContent='Não foi possível tocar. Use um link direto de áudio ou adicione um arquivo pelo lápis.'
 }
}

window.addEventListener('message',event=>{
 const frame=activeTrack?.querySelector('.provider iframe')
 if(!frame||event.source!==frame.contentWindow||event.origin!==new URL(frame.src).origin)return
 let msg=event.data
 if(typeof msg==='string'){try{msg=JSON.parse(msg)}catch{return}}
 if(msg?.type==='playback_update'&&typeof msg.data?.isPaused==='boolean')
  activeTrack.classList.toggle('spinning',!msg.data.isPaused)
 const state=msg?.event==='onStateChange'?msg.info:msg?.info?.playerState
 if([0,1,2].includes(state))activeTrack.classList.toggle('spinning',state===1)
})
