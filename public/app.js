const $=q=>document.querySelector(q), main=$('main'), alertBox=$('[role=alert]')
let slots,user,filter='Все',cart=JSON.parse(sessionStorage.cart||'{}'),page='home',timer
const rub=n=>n.toLocaleString('ru-RU')+' ₽', btn=(g,t,c='')=>`<button type="button" class="${c}" data-go="${g}">${t}</button>`
const lines=()=>slots.filter(s=>cart[s.id]), total=()=>lines().reduce((n,s)=>n+s.price*cart[s.id],0)
function warn(msg){alertBox.textContent=msg;alertBox.hidden=false;clearTimeout(timer);timer=setTimeout(()=>alertBox.hidden=true,4500)}
async function api(path,body={}){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await res.json()
 if(!res.ok)throw Error(data.error)
 return data
}
function art(i){
 const [bg,clay,edge]=[['#e3b795','#bb653e','#7c3b25'],['#bfc9b7','#6a8172','#304d44'],['#e7d199','#e6ce9f','#90592f']][i-1]
 const shape=i===1?'M94 61 Q98 155 108 164 Q150 183 192 164 Q203 152 206 61Z':i===2?'M56 84 Q68 151 123 161 L124 168 Q150 172 176 168 L177 161 Q232 151 244 84Z':'M33 115 Q56 156 150 161 Q244 156 267 115Z'
 const y=[61,84,115][i-1],r=[56,94,117][i-1]
 return `<svg viewBox="0 0 300 202" aria-hidden="true"><defs><linearGradient id="g${i}"><stop stop-color="${edge}"/><stop offset=".42" stop-color="${clay}"/><stop offset="1" stop-color="#fff3" /></linearGradient><filter id="n${i}"><feTurbulence baseFrequency=".66" numOctaves="3"/></filter></defs><rect width="300" height="202" fill="${bg}"/><circle cx="150" cy="111" r="95" fill="#fff3"/><ellipse cx="141" cy="171" rx="88" ry="10" fill="#30160425"/>${i===1?'<ellipse cx="207" cy="110" rx="28" ry="30" fill="none" stroke="#984927" stroke-width="14"/>':''}<path d="${shape}" fill="${edge}"/><path d="${shape}" fill="url(#g${i})"/><ellipse cx="150" cy="${y}" rx="${r}" ry="${r*.29}" fill="${i===3?clay:edge}" stroke="#fff1d2" stroke-width="3"/>${i===3?'<ellipse cx="150" cy="115" rx="88" ry="24" fill="none" stroke="#955124" stroke-width="4" stroke-dasharray="2 5"/>':i===1?'<path d="M142 155q22-51 8-66m0 22q-24-9-18-20q15 4 18 20m1 18q3-24 19-25q0 17-19 25" fill="#f3d9b7" stroke="#f3d9b7"/>':'<path d="M72 117Q150 156 228 117" stroke="#eed9ba" stroke-width="4" stroke-dasharray="3 5" fill="none"/>'}<rect width="300" height="202" filter="url(#n${i})" opacity=".17"/></svg>`
}
function card(s){
 const options=slots.filter(x=>x.course===s.course).map(x=>`<option value="${x.id}" ${x.free?'':'disabled'}>${x.stamp} · ${x.free?'мест: '+x.free:'мест нет'}</option>`).join('')
 return `<article>${art(s.course)}<section><small>${s.tech} &nbsp; / &nbsp; ${s.minutes} минут</small><h2>${s.title}</h2><select aria-label="Сеанс — ${s.title}" id="c${s.course}">${options}</select><div class="row"><strong>${rub(s.price)}</strong>${btn('add:'+s.course,'В корзину +','primary')}</div></section></article>`
}
function auth(reg){return `<form id="${reg?'register':'login'}"><h2>${reg?'Новый аккаунт':'Вход в мастерскую'}</h2><label>Логин<input name="login" required placeholder="Латиница и цифры"></label><label>Пароль<input type="password" name="password" minlength="8" required placeholder="Минимум 8 символов"></label><button class="primary">${reg?'Создать аккаунт':'Войти'}</button> ${btn(reg?'login':'register',reg?'Уже есть аккаунт':'Регистрация')}</form>`}
async function render(next){
 page=next;sessionStorage.cart=JSON.stringify(cart)
 ;({slots,user}=await api('catalog'))
 $('nav').innerHTML=btn('home','Занятия')+(user?btn('orders','Мои заказы')+(user.role==='admin'?btn('admin','Панель студии'):'')+btn('logout','Выйти') :btn('login','Войти'))+btn('cart','Корзина · '+Object.values(cart).reduce((a,b)=>a+b,0),'active')
 if(page==='home')main.innerHTML='<h1>Мастер-классы</h1><p>Слепите свою первую вещь из глины. Материалы и обжиг включены в стоимость.</p><div class="bar"><div>'+['Все','Ручная лепка','Гончарный круг'].map(f=>btn('filter:'+f,f,f===filter?'active':'')).join('')+'</div><small>Декабрь 2026 · Новосибирск</small></div><div class="grid">'+slots.filter((s,i)=>slots.findIndex(x=>x.course===s.course)===i&&(filter==='Все'||s.tech===filter)).map(card).join('')+'</div>'
 else if(page==='cart')main.innerHTML='<h1>Корзина</h1>'+(lines().length?`<div class="grid"><div>${lines().map(s=>`<article><section><h2>${s.title}</h2>${s.stamp} · свободно мест: ${s.free}<div class="row"><div>${btn('less:'+s.id,'−')} &nbsp; ${cart[s.id]} &nbsp; ${btn('more:'+s.id,'+')}</div><strong>${rub(cart[s.id]*s.price)}</strong></div>${btn('remove:'+s.id,'Удалить')}</section></article>`).join('')}<aside>Итого &emsp; <strong>${rub(total())}</strong></aside></div><div>${user?'<form id="reserve"><h2>Оформление заявки</h2><label>Имя<input name="name" required minlength="2" maxlength="50"></label><label>Телефон<input type="tel" required name="phone" placeholder="+79001234567"></label><p>Используйте вымышленные данные.</p><button class="primary">Забронировать</button></form>':auth(false)}</div></div>`:'<p>Пока нет занятий.</p>'+btn('home','Выбрать занятие'))
 else if(['login','register'].includes(page))main.innerHTML=auth(page==='register')
 else{
 const rows=await api(page)
 main.innerHTML='<h1>'+(page==='admin'?'Панель студии':'Мои заказы')+'</h1><p>Учебная оплата · Деньги не списываются</p>'+(rows.map(o=>`<article><section><div class="row"><h2>Заказ № ${o.id} · ${o.name}</h2><b class="${o.status}">${({pending:'Ожидает оплаты',paid:'Оплачен',cancelled:'Отменён'})[o.status]}</b></div>${o.phone}<aside>${o.items.map(x=>x.title+' · '+x.stamp+' · '+x.qty+' × '+rub(x.price)).join('<br>')}</aside><div class="row"><strong>${rub(o.total)}</strong>${o.status==='pending'?btn('cancel:'+o.id,'Отменить заказ')+(user.id===o.owner?btn('pay:'+o.id,'Оплатить (демо)','primary'):''):''}</div></section></article>`).join('')||'Заказов пока нет')
 }
}
document.onclick=async e=>{
 const go=e.target.dataset.go;if(!go)return
 const [a,k]=go.split(':');alertBox.hidden=true
 try{
 if(a==='filter'){filter=k;return await render('home')}
 if(['add','more','less','remove'].includes(a)){
 const id=a==='add'?$('#c'+k).value:k,s=slots.find(x=>x.id==id)
 if(!s)return warn('Нет свободных мест')
 const n=a==='remove'?0:(cart[id]||0)+(a==='less'?-1:1)
 if(n>s.free&&a!=='less')return warn('Недостаточно мест')
 const draft=document.querySelector('#reserve')?Object.fromEntries(new FormData(document.querySelector('#reserve'))):null
 if(n)cart[id]=n;else delete cart[id]
 await render('cart')
 if(draft&&document.querySelector('#reserve'))for(const key of ['name','phone'])document.querySelector('#reserve').elements[key].value=draft[key]
 return
 }
 if(a==='logout'){await api(a);cart={};return await render('home')}
 if(a==='pay'||a==='cancel'){await api(a,{id:Number(k)});return await render(page)}
 await render(a)
 }catch(e){warn(e.message)}
}
document.onsubmit=async e=>{
 e.preventDefault();const f=e.target,b=Object.fromEntries(new FormData(f)),submit=f.querySelector('button')
 submit.disabled=true
 try{
 if(f.id==='reserve'){
 b.items=lines().map(s=>({slot:s.id,qty:cart[s.id]}))
 await api('reserve',b);cart={};await render('orders')
 }else{const profile=await api(f.id,b);await render(lines().length?'cart':profile.role==='admin'?'admin':'home')}
 }catch(e){warn(e.message);submit.disabled=false}
}
render('home').catch(e=>warn(e.message))
