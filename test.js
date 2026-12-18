const assert=require('node:assert/strict'),fs=require('node:fs')
process.env.TEST_DB='yes';process.env.PORT='0'
let pass
const log=console.log
console.log=s=>{if(s.startsWith('admin / '))pass=s.slice(8)}
const {server,db}=require('./server')
console.log=log
const checks=[],examples={}
function ok(s){checks.push(s);log('OK',s)}
function client(){
 let cookie=''
 return async(path,b={},code=200)=>{
 const r=await fetch(url+'/api/'+path,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(b)})
 if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 const data=await r.json()
 if(code)assert.equal(r.status,code,path+JSON.stringify(data))
 return data
 }
}
let url,browser
server.on('listening',async()=>{
try{
 url='http://127.0.0.1:'+server.address().port
 const a=client(),b=client(),admin=client(),auth={login:'demo',password:'abcdefgh'}
 const order={name:'Анна',phone:'+70000000000',items:[{slot:1,qty:2},{slot:3,qty:1}],total:1}
 await a('reserve',order,401);ok('Гость не может оформить заказ')
 await a('register',{...auth,role:'admin'});await a('admin',{},403);ok('Регистрация не даёт прав администратора')
 await b('login',{...auth,password:'wrongpass'},401);ok('Неверный пароль отклонён')
 await b('register',{...auth,login:'other'})
 await a('reserve',{...order,phone:'123'},400);ok('Проверка телефона')
 await a('reserve',{...order,items:[{slot:1,qty:-1}]},400);ok('Отрицательное количество отклонено')
 await a('reserve',{...order,items:[order.items[0],order.items[0]]},400);ok('Отклонение повторной позиции')
 examples.conflict=await a('reserve',{...order,items:[order.items[0],{slot:4,qty:1}]},409)
 assert.equal((await a('catalog')).slots[0].free,4);assert.equal((await a('orders')).length,0);ok('Откат заказа при нехватке мест во второй строке')
 examples.request=order; examples.reserve=await a('reserve',order)
 assert.equal(examples.reserve.total,7600);ok('Пересчёт стоимости по базе вместо цены клиента')
 await b('pay',{id:1},403);assert.equal((await b('orders')).length,0);ok('Чужие заказы недоступны')
 examples.pay=await a('pay',{id:1});await a('pay',{id:1},409);await a('cancel',{id:1},409)
 assert.equal(db.prepare('SELECT count(*) n FROM payments').get().n,1);ok('Одна оплата, защита от повтора и отмены')
 await admin('login',{login:'admin',password:pass})
 const last={...order,items:[{slot:2,qty:1}]}
 const results=await Promise.all([a('reserve',last,0),b('reserve',last,0)])
 assert.equal(results.filter(x=>x.id).length,1);assert.equal(results.filter(x=>x.error).length,1);ok('Два запроса на последнее место дают один резерв')
 await admin('cancel',{id:2});await admin('cancel',{id:2},409)
 assert.equal((await a('catalog')).slots[1].free,1);ok('Администратор возвращает место только один раз')
 await a('logout');await a('orders',{},401);ok('Завершение сессии')
 const times=[]
 for(let i=0;i<50;i++){let t=performance.now();await b('catalog');times.push(performance.now()-t)}
 times.sort((a,b)=>a-b)
 ok('Каталог, 50 запросов, медиана '+times[24].toFixed(2)+' мс, 95-й процентиль '+times[47].toFixed(2)+' мс')
 if(process.argv.includes('--ui')){
 browser=await require('playwright').chromium.launch({channel:'msedge'})
 const p=await browser.newPage({viewport:{width:1360,height:900}})
 p.setDefaultTimeout(4000)
 const click=name=>p.getByRole('button',{name,exact:true}).first().click(),shot=name=>p.screenshot({path:'docs/'+name+'.png',fullPage:true})
 await p.goto(url);await p.locator('article').first().waitFor();await shot('catalog')
 await click('Гончарный круг');assert.equal(await p.locator('article').count(),1);await click('Все');await p.locator('#c1').waitFor();ok('Фильтр техники в Edge')
 await click('В корзину +');await click('Регистрация')
 const login=async(l,pw,n)=>{await p.locator('form button[type=submit],form button:not([type])').filter({hasText:n}).waitFor();await p.fill('[name=login]',l);await p.fill('[name=password]',pw);await p.locator('form button:not([type])').click()}
 await login('testuser','testpass','Создать аккаунт')
 await p.fill('[name=name]','Алиса');await p.fill('[name=phone]','+70000000001');await click('+');await p.getByText('4 800 ₽').first().waitFor()
 await shot('cart');await click('Забронировать');await click('Оплатить (демо)');await p.locator('.paid').waitFor();await shot('paid');ok('Корзина, регистрация, два места и оплата в Edge')
 await click('Выйти');await click('Войти');await login('admin',pass,'Войти');await p.getByRole('heading',{name:'Панель студии'}).waitFor()
 assert.equal(await p.locator('article').count(),3);await shot('admin');ok('Панель с тремя заказами в Edge')
 await p.setViewportSize({width:360,height:800});await click('Занятия');await p.locator('select').first().waitFor()
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=360));await shot('mobile');ok('Каталог без горизонтальной прокрутки при ширине 360 px')
 }
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);ok('Ссылочная целостность SQLite')
 if(process.argv.includes('--ui')){
 fs.writeFileSync('docs/checks.txt',checks.join('\n'))
 fs.writeFileSync('docs/examples.json',JSON.stringify(examples,null,2))
 }
}catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close();db.close()}
})

