const {DatabaseSync}=require('node:sqlite'), http=require('node:http'), fs=require('node:fs'), crypto=require('node:crypto')
process.chdir(__dirname)
const db=new DatabaseSync(process.env.TEST_DB==='yes'?':memory:':'studio.sqlite')
db.exec(fs.readFileSync('schema.sql','utf8'))
const sql=q=>db.prepare(q), token=()=>crypto.randomBytes(24).toString('hex')
const digest=(p,s)=>crypto.scryptSync(p,s,32).toString('hex')
const sessions=new Map()
function add(login,password,role){
 const salt=token()
 sql('INSERT INTO users(login,salt,hash,role) VALUES(?,?,?,?)').run(login,salt,digest(password,salt),role)
}
if(!sql("SELECT id FROM users WHERE role='admin'").get()){
 const password=token().slice(0,14)
 add('admin',password,'admin')
 console.log('admin / '+password)
}
function check(ok,status,message){if(!ok)throw {status,message}}
function transaction(work){
 db.exec('BEGIN IMMEDIATE')
 try{const result=work();db.exec('COMMIT');return result}
 catch(e){db.exec('ROLLBACK');throw e}
}
const catalog=()=>sql('SELECT slots.id,course,title,tech,minutes,price,stamp,free FROM slots JOIN courses ON courses.id=course ORDER BY slots.id').all()
function reserve(user,b){
 check(typeof b.name==='string' && /^[а-яёa-z -]{2,50}$/iu.test(b.name.trim()) && /[а-яёa-z]/iu.test(b.name),400,'Проверьте имя')
 check(typeof b.phone==='string' && /^\+7\d{10}$/.test(b.phone),400,'Телефон в формате +79001234567')
 check(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=5,400,'Проверьте корзину')
 const seen=new Set()
 let total=0
 const oid=sql("INSERT INTO orders(owner,name,phone,total,status) VALUES(?,?,?,0,'pending')").run(user.id,b.name.trim(),b.phone).lastInsertRowid
 for(const item of b.items){
  const {slot,qty}=item||{}
  check(Number.isSafeInteger(slot)&&Number.isSafeInteger(qty)&&qty>0&&qty<=20&&!seen.has(slot),400,'Ошибка позиции')
  seen.add(slot)
  const updated=sql('UPDATE slots SET free=free-? WHERE id=? AND free>=?').run(qty,slot,qty)
  check(updated.changes,409,'Мест недостаточно. Обновите корзину')
  const {price}=sql('SELECT price FROM courses JOIN slots ON course=courses.id WHERE slots.id=?').get(slot)
  sql('INSERT INTO items VALUES(?,?,?,?)').run(oid,slot,qty,price)
  total+=qty*price
 }
 sql('UPDATE orders SET total=? WHERE id=?').run(total,oid)
 return {id:oid,total,status:'pending'}
}
function change(user,id,action){
 check(Number.isSafeInteger(id),400,'Неверный номер')
 const order=sql('SELECT * FROM orders WHERE id=?').get(id)
 check(order&&(order.owner===user.id||user.role==='admin'),403,'Нет доступа')
 check(order.status==='pending',409,'Заказ уже обработан')
 const status=action==='pay'?'paid':'cancelled'
 if(action==='pay'){
  check(order.owner===user.id,403,'Оплатить может только владелец')
  sql('INSERT INTO payments(oid,amount) VALUES(?,?)').run(id,order.total)
 }else for(const row of sql('SELECT * FROM items WHERE oid=?').all(id))
  sql('UPDATE slots SET free=free+? WHERE id=?').run(row.qty,row.slot)
 sql('UPDATE orders SET status=? WHERE id=?').run(status,id)
 return {id,status,total:order.total}
}
function api(path,b,req,res){
 const sid=(req.headers.cookie||'').match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1]
 const session=sessions.get(sid), user=session?.until>Date.now()?session.user:null
 if(path==='catalog')return {slots:catalog(),user}
 if(path==='logout'){sessions.delete(sid);return {}}
 if(['login','register'].includes(path)){
  const {login,password}=b
  check(typeof login==='string'&&/^[a-z0-9_-]{3,30}$/.test(login)&&typeof password==='string'&&password.length>=8&&password.length<=100,400,'Логин 3–30 символов a–z, цифры, _ или -. Пароль от 8 до 100 знаков')
  if(path==='register'){
   check(!sql('SELECT id FROM users WHERE login=?').get(login),409,'Логин занят')
   add(login,password,'client')
  }
  const row=sql('SELECT * FROM users WHERE login=?').get(login)
  check(row&&digest(password,row.salt)===row.hash,401,'Проверьте логин и пароль')
  const key=token(), profile={id:row.id,login,role:row.role}
  sessions.delete(sid);sessions.set(key,{user:profile,until:Date.now()+7200000})
  res.setHeader('Set-Cookie','sid='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200')
  return profile
 }
 check(user,401,'Войдите в аккаунт')
 if(path==='orders'||path==='admin'){
  const all=path==='admin'
  check(!all||user.role==='admin',403,'Нет доступа')
  const rows=sql('SELECT * FROM orders '+(all?'':'WHERE owner=?')+' ORDER BY id DESC').all(...(all?[]:[user.id]))
  for(const r of rows)r.items=sql('SELECT title,stamp,qty,items.price FROM items JOIN slots ON slot=slots.id JOIN courses ON course=courses.id WHERE oid=?').all(r.id)
  return rows
 }
 if(path==='reserve')return transaction(()=>reserve(user,b))
 if(['pay','cancel'].includes(path))return transaction(()=>change(user,b.id,path))
 check(false,404,'Не найдено')
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json; charset=utf-8')
 try{
  const path=req.url
  check(req.headers.host==='127.0.0.1:'+server.address().port,403,'Откройте адрес из терминала')
  if(['/','/app.js','/style.css'].includes(path)){
   res.setHeader('Content-Type',(path==='/'?'text/html':path.endsWith('js')?'text/javascript':'text/css')+'; charset=utf-8')
   return res.end(fs.readFileSync('public'+(path==='/'?'/index.html':path)))
  }
  check(req.method==='POST'&&path.startsWith('/api/')&&req.headers['content-type']==='application/json',400,'Ожидается POST JSON')
  check(!req.headers.origin||req.headers.origin==='http://'+req.headers.host,403,'Источник отклонён')
  let raw='';req.setEncoding('utf8')
  for await(const part of req){raw+=part;check(raw.length<=8192,413,'Слишком большой запрос')}
  let body
  try{body=JSON.parse(raw)}catch{check(false,400,'Ошибка JSON')}
  check(body&&typeof body==='object'&&!Array.isArray(body),400,'Нужен объект')
  res.end(JSON.stringify(api(path.slice(5),body,req,res)))
 }catch(e){res.statusCode=e.status||500;res.end(JSON.stringify({error:e.status?e.message:'Ошибка сервера'}))}
})
server.listen(Number(process.env.PORT||3020),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
module.exports={server,db}