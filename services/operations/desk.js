const byId=id=>document.getElementById(id)
function el(name,cls,value){
 const node=document.createElement(name)
 if(cls)node.className=cls
 if(value!==undefined)node.textContent=value
 return node
}
function add(parent,...nodes){parent.append(...nodes);return parent}
const fmt=(val,m=1,s='',d=0)=>val==null?'—':(val*m).toFixed(d)+s
const date=ts=>new Date(ts*1000).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const clock=ts=>new Date(ts*1000).toLocaleTimeString()
function metrics(data){
 const columns=[
 ['Metrics endpoint',data.healthy==null?'Unknown':data.healthy?'Online':'Down',data.healthy?'ok':'bad'],
 ['Active tickets',fmt(data.queue)],['Pickups since restart',fmt(data.collected)],
 ['API p95 · 5 min',fmt(data.p95,1000,' ms')],['Availability · 5 min',fmt(data.availability,100,'%',2)]
 ]
 byId('metrics').replaceChildren(...columns.map(([label,value,style])=>add(el('div','metric'),el('span',null,label),el('strong',style,value))))
}
let previous=''
function journal(list){
 const group=byId('incidents')
 const signature=JSON.stringify(list)
 if(previous===signature)return
 const open=[...group.querySelectorAll('details[open]')].map(d=>d.id)
 byId('count').textContent=list.length===1?'1 entry':list.length+' entries'
 group.replaceChildren()
 if(!list.length)group.append(el('p','blank','No incidents recorded.'))
 list.forEach((r,i)=>{
 const detail=el('details');detail.id='event-'+r.key
 detail.open=previous?open.includes(detail.id):!i
 const resolved=['RESOLVED','CLOSED'].includes(r.state)
 const head=add(el('summary'),el('span','meta',r.severity+'  /  '+date(r.created)+'  /  '+r.owner),
 add(el('div','entry'),el('h3',null,r.title),el('span','pill '+(resolved?'ok':'bad'),r.state)))
 const events=el('div')
 for(const e of r.events)add(events,add(el('div','event'),el('span','time',clock(e.ts)+' · E'+e.seq),add(el('div'),el('b',null,e.state[0]+e.state.slice(1).toLowerCase()),el('p',null,e.note))))
 const a=r.analysis
 add(detail,head,events,add(el('div','analysis'),el('div','label','Rule-based assessment'),el('h3',null,'Likely cause'),el('p',null,a.probable_cause),el('p',null,a.recommended_actions[0]),el('small',null,a.confidence+' confidence · '+a.supporting_evidence.join(', '))))
 group.append(detail)
 })
 previous=signature
}
function stages(list){
 byId('stages').replaceChildren(...list.slice(0,5).map(r=>add(el('div','group'),add(el('div'),el('strong',null,r.share+'% traffic · '+r.samples+' samples'),el('small',null,r.errors+' failed · '+Math.round(r.p95)+' ms p95 · Risk '+r.risk+'/100')),el('span','pill '+(r.verdict==='PASS'?'ok':'bad'),r.verdict))))
 if(!list.length)byId('stages').append(el('p','blank','No release checks recorded.'))
}
async function load(){
 if(byId('reload').disabled)return
 byId('reload').disabled=true
 try{
 const [overview,alerts,history]=await Promise.all(['overview','incidents','history'].map(async path=>{
 const r=await fetch('/'+path,{signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('Unavailable')
 return r.json()
 }))
 metrics(overview);journal(alerts);stages(history)
 byId('updated').textContent='Measured '+new Date(overview.time).toLocaleTimeString()
 }catch{byId('updated').textContent='Refresh failed · showing previous values'}
 finally{byId('reload').disabled=false}
}
byId('reload').onclick=load
load()
setInterval(load,15000)
