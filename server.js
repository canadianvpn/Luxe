const fs=require('fs'),path=require('path');
if(typeof process.loadEnvFile==='function'){try{process.loadEnvFile(path.join(__dirname,'.env'));}catch(e){}}
const express=require('express'),cors=require('cors'),jwt=require('jsonwebtoken'),bcrypt=require('bcryptjs');
const multer=require('multer'),nodemailer=require('nodemailer'),crypto=require('crypto');
const MailCheckerPkg=require('mailchecker'),MailChecker=MailCheckerPkg.default||MailCheckerPkg.MailChecker||MailCheckerPkg;
const rlPkg=require('express-rate-limit'),rateLimit=rlPkg.rateLimit||rlPkg,ipKeyGenerator=rlPkg.ipKeyGenerator||(ip=>String(ip||'0.0.0.0'));

const app=express();
app.set('trust proxy',1);
app.use(cors());
app.use(express.json({limit:'2mb'}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store, no-cache, must-revalidate, private');next();});

// Baseline security and crawler-friendly response headers.
app.use((req,res,next)=>{
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('X-Frame-Options','SAMEORIGIN');
 res.setHeader('X-XSS-Protection','0');
 res.setHeader('Cross-Origin-Opener-Policy','same-origin');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 next();
});

const SECRET=process.env.JWT_SECRET||'luxe_store_secret_2024';
const OTP_SECRET=process.env.OTP_SECRET||SECRET;
const PAYMENT_SECRET=process.env.PAYMENT_SECRET||crypto.createHash('sha256').update(SECRET+':pay_v24').digest('hex');
const DB_FILE=path.join(__dirname,'db.json');
const UPLOADS_DIR=path.join(__dirname,'public','uploads');

app.use(express.static(path.join(__dirname,'public'),{setHeaders:(res,f)=>{
 const ext=path.extname(f).toLowerCase();
 if(ext==='.html')res.setHeader('Cache-Control','no-store');
 else if(['.css','.js'].includes(ext))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
 else if(['.svg','.webmanifest'].includes(ext))res.setHeader('Cache-Control','public, max-age=86400');
 else if(['.png','.jpg','.jpeg','.webp','.gif'].includes(ext))res.setHeader('Cache-Control','public, max-age=604800, stale-while-revalidate=86400');
}}));
app.use('/admin',(req,res,next)=>{res.set('Cache-Control','no-store');next();},express.static(path.join(__dirname,'admin')));
app.use('/uploads',express.static(UPLOADS_DIR));
if(!fs.existsSync(UPLOADS_DIR))fs.mkdirSync(UPLOADS_DIR,{recursive:true});

const otpStore=new Map();
const otpLimiter=rateLimit({windowMs:60000,max:10,keyGenerator:req=>{const e=req.body&&req.body.email?String(req.body.email).trim().toLowerCase():'';return e?'otp:'+e:'otp:'+ipKeyGenerator(req.ip);},message:{error:'Too many OTP requests.'}});
const payLimiter=rateLimit({windowMs:60000,max:50,keyGenerator:req=>'pay:'+ipKeyGenerator(req.ip),message:{error:'Too many requests.'}});
const chatLimiter=rateLimit({windowMs:60000,max:30,keyGenerator:req=>'chat:'+ipKeyGenerator(req.ip),message:{error:'Too many messages. Please slow down.'}});

const genOtp=()=>crypto.randomInt(100000,999999).toString();
const hashOtp=o=>crypto.createHmac('sha256',OTP_SECRET).update(o).digest('hex');
const validEmail=e=>{try{return MailChecker&&MailChecker.isValid?MailChecker.isValid(e):true;}catch{return true;}};
const rid=(p,b=12)=>p+'_'+crypto.randomBytes(b).toString('hex');
const hmac=d=>crypto.createHmac('sha256',PAYMENT_SECRET).update(d).digest('hex');
const safeEq=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
const escH=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const stripH=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();

const defaultProducts=[
 {id:1,name:'iPhone 15 Pro',category:'iPhone',price:154900,stock:20,image:'',icon:'fa-mobile-screen-button',color:'linear-gradient(145deg,#fff,#eef2f7)',description:'Titanium design, A17 Pro chip, customizable Action button.',isNew:true},
 {id:2,name:'MacBook Air M3',category:'Mac',price:149900,stock:15,image:'',icon:'fa-laptop',color:'linear-gradient(145deg,#fbfcfe,#e8edf5)',description:'Thin and light with M3 chip and 18 hours battery.',isNew:true},
 {id:3,name:'Apple Watch Ultra 2',category:'Watch',price:89900,stock:12,image:'',icon:'fa-clock',color:'linear-gradient(145deg,#fffdf7,#f3ece0)',description:'Rugged titanium watch with bright display & precision GPS.',isNew:true},
 {id:4,name:'AirPods Pro 2',category:'Audio',price:24900,stock:40,image:'',icon:'fa-ear-listen',color:'linear-gradient(145deg,#f7fcfa,#e5f2ed)',description:'Active Noise Cancellation, Adaptive Audio & Spatial Audio.',isNew:false},
 {id:5,name:'iPad Pro M4',category:'iPad',price:129900,stock:12,image:'',icon:'fa-tablet-screen-button',color:'linear-gradient(145deg,#faf8ff,#eae5fa)',description:'Ultra Retina XDR display with M4 chip.',isNew:true},
 {id:6,name:'Sony WH-1000XM5',category:'Audio',price:35000,stock:30,image:'',icon:'fa-headphones',color:'linear-gradient(145deg,#f8f8fa,#e7e7ec)',description:'Noise cancelling wireless headphones.',isNew:false},
 {id:7,name:'Nike Air Max',category:'Accessories',price:12000,stock:50,image:'',icon:'fa-shoe-prints',color:'linear-gradient(145deg,#fff7f7,#f2e6ea)',description:'Everyday sneaker with Air cushioning.',isNew:false},
 {id:8,name:'Classic Leather Jacket',category:'Accessories',price:8500,stock:25,image:'',icon:'fa-vest',color:'linear-gradient(145deg,#f7f9fc,#e6ecf5)',description:'Full-grain leather jacket, timeless cut.',isNew:false}
];
defaultProducts.forEach(p=>{p.images=[];});

const defaultSettings={
 site_name:'LuxeStore',hero_kicker:'New',hero_title:'iPhone 15 Pro',hero_subtitle:'Titanium. So strong. So light. So Pro.',
 bkash_number:'01712345678',nagad_number:'01812345678',rocket_number:'01912345678',
 dhaka_charge:'60',outside_charge:'120',free_delivery_threshold:'100000',currency_symbol:'৳',
 delivery_mode:'paid',
 coupon_code:'LUXE10',coupon_percent:'10',email_user:'',email_pass:'',smtp_host:'smtp.gmail.com',smtp_port:'587',
 brevo_api_key:'',brevo_sender_email:'',brevo_sender_name:''
};

function initDB(){
 const db={users:[{id:1,name:'Admin',email:'admin@shop.com',password:bcrypt.hashSync('admin123',10),role:'admin',email_verified:true,created_at:new Date().toISOString()}],
 products:defaultProducts.map(p=>({...p,images:Array.isArray(p.images)?[...p.images]:[]})),orders:[],reviews:[],settings:defaultSettings,payment_intents:[],payment_logs:[],idempotency:{},chats:[]};
 fs.writeFileSync(DB_FILE,JSON.stringify(db,null,2));return db;
}
function getDB(){
 if(!fs.existsSync(DB_FILE))return initDB();
 try{
  const db=JSON.parse(fs.readFileSync(DB_FILE,'utf8'));
  if(!db.users||!db.products||!db.settings)return initDB();
  if(!Array.isArray(db.reviews))db.reviews=[];
  if(!Array.isArray(db.orders))db.orders=[];
  if(!Array.isArray(db.payment_intents))db.payment_intents=[];
  if(!Array.isArray(db.payment_logs))db.payment_logs=[];
  if(!Array.isArray(db.chats))db.chats=[];
  if(!db.idempotency||typeof db.idempotency!=='object')db.idempotency={};
  let ch=false;
  for(const [k,v] of Object.entries(defaultSettings)){if(db.settings[k]===undefined){db.settings[k]=v;ch=true;}}
  if(!db.products.length){db.products=defaultProducts.map(p=>({...p,images:Array.isArray(p.images)?[...p.images]:[]}));ch=true;}
  if(!db.users.length){db.users=[{id:1,name:'Admin',email:'admin@shop.com',password:bcrypt.hashSync('admin123',10),role:'admin',email_verified:true,created_at:new Date().toISOString()}];ch=true;}
  for(const p of db.products){if(!Array.isArray(p.images)){p.images=p.image?[p.image]:[];ch=true;}if(!p.image&&p.images[0]){p.image=p.images[0];ch=true;}}
  for(const o of db.orders){if(o.seen===undefined){o.seen=true;ch=true;}}
  if(ch)saveDB(db);return db;
 }catch{return initDB();}
}
const saveDB=d=>fs.writeFileSync(DB_FILE,JSON.stringify(d,null,2));
const logPay=(db,l)=>{db.payment_logs.unshift({id:rid('log',6),created_at:new Date().toISOString(),...l});if(db.payment_logs.length>500)db.payment_logs.length=500;};
const pubSettings=s=>{const c={...s};delete c.email_user;delete c.email_pass;delete c.smtp_host;delete c.smtp_port;delete c.brevo_api_key;delete c.brevo_sender_email;delete c.brevo_sender_name;return c;};

function mailCfg(db){
 const s=(db&&db.settings)||{};
 const bKey=String(s.brevo_api_key||process.env.BREVO_API_KEY||'').trim();
 const bFrom=String(s.brevo_sender_email||process.env.BREVO_SENDER_EMAIL||'gamingtuchvpn@gmail.com').trim();
 const bName=String(s.brevo_sender_name||process.env.BREVO_SENDER_NAME||s.site_name||'LuxeStore').trim();
 const u=String(s.email_user||process.env.EMAIL_USER||'').trim();
 const p=String(s.email_pass||process.env.EMAIL_PASS||'').trim().replace(/\s+/g,'');
 return {brevoKey:bKey,brevoFrom:bFrom,brevoName:bName,smtpUser:u,smtpPass:p,host:String(s.smtp_host||'smtp.gmail.com'),port:Number(s.smtp_port||587),
  configured:!!(bKey||(u&&p)),provider:bKey?'brevo':((u&&p)?'smtp':null)};
}

async function sendMail(db,{to,subject,html,text}){
 const cfg=mailCfg(db);
 const plain=(text&&String(text).trim())?String(text).trim():(stripH(html)||subject||'LuxeStore notification');
 if(cfg.provider==='brevo'){
  const res=await fetch('https://api.brevo.com/v3/smtp/email',{
   method:'POST',headers:{'accept':'application/json','api-key':cfg.brevoKey,'content-type':'application/json'},
   body:JSON.stringify({sender:{name:cfg.brevoName,email:cfg.brevoFrom},to:[{email:to}],subject,htmlContent:html||`<p>${escH(plain)}</p>`,textContent:plain})
  });
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.message||`Brevo error ${res.status}`);
  return {provider:'brevo',id:data.messageId};
 }
 if(cfg.provider==='smtp'){
  const tr=nodemailer.createTransport({host:cfg.host,port:cfg.port,secure:cfg.port===465,family:4,auth:{user:cfg.smtpUser,pass:cfg.smtpPass},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:15000});
  await tr.verify();
  const info=await tr.sendMail({from:`"${db.settings.site_name||'LuxeStore'}" <${cfg.smtpUser}>`,to,subject,html,text:plain});
  return {provider:'smtp',id:info.messageId};
 }
 throw new Error('No email provider configured');
}

function sendOrderEmail(order,user){
 const db=getDB(),cfg=mailCfg(db);
 if(!cfg.configured||!user||!user.email)return;
 const items=(order.items||[]).map(i=>`<tr><td style="padding:6px;border-bottom:1px solid #eee">${escH(i.name)}</td><td style="padding:6px;text-align:center;border-bottom:1px solid #eee">${i.qty}</td><td style="padding:6px;text-align:right;border-bottom:1px solid #eee">৳${i.price*i.qty}</td></tr>`).join('');
 const html=`<div style="font-family:-apple-system,sans-serif;max-width:540px;margin:0 auto;background:#f5f5f7;padding:24px;border-radius:20px"><div style="background:#fff;border-radius:16px;padding:22px"><h2 style="margin:0 0 8px;color:#1d1d1f">Thanks, ${escH(order.customer_name)}</h2><p style="color:#6e6e73;font-size:14px">Order <b>#${order.id}</b> received. Ref: <b>${escH(order.payment_ref||'')}</b></p><div style="background:#f5f5f7;border-radius:10px;padding:12px;font-size:13px;margin:12px 0"><b>Payment:</b> ${escH(order.payment_label||order.payment_method)}<br><b>Ship to:</b> ${escH(order.customer_address)}, ${escH(order.city)}<br><b>Phone:</b> ${escH(order.customer_phone)}</div><table style="width:100%;font-size:13px;border-collapse:collapse">${items}</table><div style="text-align:right;font-size:13px;margin-top:12px">Subtotal: ৳${order.subtotal}<br>Discount: -৳${order.discount||0}<br>Delivery: ৳${order.delivery_charge}<br><b style="font-size:16px">Total: ৳${order.total}</b></div></div></div>`;
 sendMail(db,{to:user.email,subject:`Order #${order.id} confirmed — ${db.settings.site_name||'LuxeStore'}`,html}).catch(e=>console.error('Order mail:',e.message));
}

const storage=multer.diskStorage({destination:(req,file,cb)=>cb(null,UPLOADS_DIR),filename:(req,file,cb)=>cb(null,Date.now()+'-'+crypto.randomBytes(3).toString('hex')+path.extname(file.originalname||'.jpg').toLowerCase())});
const upload=multer({storage,limits:{fileSize:4*1024*1024},fileFilter:(req,file,cb)=>{/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)?cb(null,true):cb(new Error('Images only'));}});
function getUser(req){const t=req.headers.authorization?.split(' ')[1];if(!t)return null;try{const d=jwt.verify(t,SECRET);return getDB().users.find(u=>u.id===d.id)||null;}catch{return null;}}

app.get('/api/health',(req,res)=>{const c=mailCfg(getDB());res.json({ok:true,version:'24.3.0',email_configured:c.configured,email_provider:c.provider,ts:Date.now()});});
app.get('/api/settings',(req,res)=>res.json(pubSettings(getDB().settings)));
app.get('/api/auth/smtp-status',(req,res)=>{const c=mailCfg(getDB());res.json({configured:c.configured,provider:c.provider});});
app.get('/api/products',(req,res)=>{const db=getDB();res.json(db.products.map(p=>{const rv=db.reviews.filter(r=>r.product_id===p.id);const avg=rv.length?rv.reduce((s,r)=>s+Number(r.rating),0)/rv.length:0;const images=Array.isArray(p.images)?p.images:(p.image?[p.image]:[]);return {...p,images,image:images[0]||p.image||'',avg_rating:Number(avg.toFixed(1)),review_count:rv.length};}));});
app.get('/api/categories',(req,res)=>res.json([...new Set(getDB().products.map(p=>p.category).filter(Boolean))]));
app.get('/api/products/:id/reviews',(req,res)=>res.json(getDB().reviews.filter(r=>r.product_id===Number(req.params.id)).reverse()));
app.post('/api/products/:id/reviews',(req,res)=>{
 const db=getDB(),p=db.products.find(x=>x.id===Number(req.params.id));
 if(!p)return res.status(404).json({error:'Product not found'});
 const n=String(req.body.customer_name||'').trim(),c=String(req.body.comment||'').trim().slice(0,500),r=Number(req.body.rating);
 if(n.length<2)return res.status(400).json({error:'Enter your name'});
 if(!Number.isInteger(r)||r<1||r>5)return res.status(400).json({error:'Rating 1-5'});
 const rev={id:Date.now(),product_id:p.id,customer_name:n,rating:r,comment:c,created_at:new Date().toISOString()};
 db.reviews.push(rev);saveDB(db);res.json({success:true,review:rev});
});
app.get('/api/orders/track/:id',(req,res)=>{
 const db=getDB(),o=db.orders.find(x=>x.id===Number(req.params.id));
 if(!o)return res.status(404).json({error:'Order not found'});
 const ph=String(req.query.phone||'').trim();
 if(ph.length<4||!String(o.customer_phone).endsWith(ph.slice(-4)))return res.status(403).json({error:'Phone mismatch'});
 res.json({id:o.id,status:o.status,total:o.total,customer_name:o.customer_name,created_at:o.created_at,payment_method:o.payment_method,payment_status:o.payment_status,payment_ref:o.payment_ref,payment_label:o.payment_label,items:o.items,timeline:o.timeline||[]});
});

/* ===== CHAT (customer <-> admin) ===== */
function chatOwner(req){
 const u=getUser(req);
 if(u)return{type:'user',id:String(u.id),user:u};
 const gid=String((req.body&&req.body.guest_id)||(req.query&&req.query.guest_id)||'').trim();
 if(/^[A-Za-z0-9_-]{8,64}$/.test(gid))return{type:'guest',id:gid,user:null};
 return null;
}
app.get('/api/chat/mine',(req,res)=>{
 const db=getDB(),owner=chatOwner(req);
 if(!owner)return res.json({chat:null,messages:[],unread_user:0});
 let chat=db.chats.find(c=>c.owner_type===owner.type&&c.owner_id===owner.id);
 const mark=String(req.query.mark||'')==='1';
 if(!chat)return res.json({chat:null,messages:[],unread_user:0});
 let changed=false;
 if(mark){
  if((chat.unread_user||0)>0){chat.unread_user=0;changed=true;}
  for(const m of chat.messages){if(m.from==='admin'&&!m.read){m.read=true;changed=true;}}
  if(changed)saveDB(db);
 }
 res.json({chat:{id:chat.id,created_at:chat.created_at,updated_at:chat.updated_at},messages:chat.messages.map(m=>({id:m.id,from:m.from,text:m.text,at:m.at})),unread_user:chat.unread_user||0});
});
app.post('/api/chat/send',chatLimiter,(req,res)=>{
 const db=getDB(),owner=chatOwner(req);
 if(!owner)return res.status(400).json({error:'Unable to identify chat session'});
 const text=String(req.body&&req.body.text||'').trim().slice(0,2000);
 if(!text)return res.status(400).json({error:'Message required'});
 const u=owner.user;
 const now=new Date().toISOString();
 let chat=db.chats.find(c=>c.owner_type===owner.type&&c.owner_id===owner.id);
 if(!chat){
  const nm=(u&&u.name)||String(req.body&&req.body.name||'').trim().slice(0,60)||'Guest';
  chat={id:rid('chat',8),owner_type:owner.type,owner_id:owner.id,user_id:u?u.id:null,
   name:nm,email:(u&&u.email)||'',
   created_at:now,updated_at:now,last_message:'',last_from:'user',unread_admin:0,unread_user:0,messages:[]};
  db.chats.push(chat);
 }
 if(u){chat.name=u.name||chat.name;chat.email=u.email||chat.email;}
 chat.messages.push({id:rid('m',6),from:'user',text,at:now,read:false});
 chat.updated_at=now;chat.last_message=text.slice(0,140);chat.last_from='user';
 chat.unread_admin=(chat.unread_admin||0)+1;
 saveDB(db);
 res.json({success:true,chat_id:chat.id,message:{id:chat.messages[chat.messages.length-1].id}});
});

app.post('/api/payment/initiate',payLimiter,(req,res)=>{
 const user=getUser(req);if(!user)return res.status(401).json({error:'Please sign in'});
 const db=getDB(),{cart,customer,payment_method,delivery_area,coupon_code}=req.body||{};
 if(!Array.isArray(cart)||!cart.length)return res.status(400).json({error:'Bag is empty'});
 if(!customer||!customer.name||!customer.phone||!customer.address||!customer.city)return res.status(400).json({error:'Shipping info incomplete'});
 if(!['bkash','nagad','rocket','cod'].includes(payment_method))return res.status(400).json({error:'Invalid payment method'});
 if(!/^01[3-9]\d{8}$/.test(String(customer.phone).trim()))return res.status(400).json({error:'Invalid 11-digit phone'});
 let sub=0;const items=[];
 for(const ci of cart){
  const q=Number(ci.qty);if(!Number.isInteger(q)||q<=0)return res.status(400).json({error:'Invalid quantity'});
  const p=db.products.find(x=>x.id===Number(ci.id));if(!p)return res.status(400).json({error:'Product unavailable'});
  if(p.stock<q)return res.status(400).json({error:`${p.name} out of stock`});
  sub+=p.price*q;items.push({id:p.id,name:p.name,qty:q,price:p.price,icon:p.icon,color:p.color,image:(Array.isArray(p.images)&&p.images[0])||p.image||''});
 }
 let disc=0,coupon=null;
 const cc=String(db.settings.coupon_code||'').toUpperCase(),cp=Math.min(100,Math.max(0,Number(db.settings.coupon_percent)||0));
 if(coupon_code&&cp>0&&String(coupon_code).trim().toUpperCase()===cc){disc=Math.round(sub*cp)/100;coupon=cc;}
 let del=0;
 if(String(db.settings.delivery_mode||'paid')!=='free'){
  const th=Number(db.settings.free_delivery_threshold||100000);
  del=(sub-disc)>=th?0:(delivery_area==='outside'?Number(db.settings.outside_charge||120):Number(db.settings.dhaka_charge||60));
 }
 const total=Math.max(1,Math.round((sub-disc+del)*100)/100);
 const exp=Date.now()+600000,iid=rid('pi',12),sig=hmac(`${iid}|${user.id}|${total}|${payment_method}|${exp}`);
 db.payment_intents=db.payment_intents.filter(x=>x.expires_at>Date.now()-60000).slice(-80);
 db.payment_intents.push({id:iid,user_id:user.id,items,subtotal:sub,discount:disc,delivery_charge:del,total,coupon_code:coupon,payment_method,delivery_area:delivery_area==='outside'?'outside':'dhaka',customer:{name:String(customer.name).trim(),phone:String(customer.phone).trim(),address:String(customer.address).trim(),city:String(customer.city).trim()},signature:sig,expires_at:exp,used:false,confirm_token:'',confirm_expires:0,pending_payment:null,created_at:new Date().toISOString()});
 logPay(db,{intent_id:iid,user_id:user.id,method:payment_method,amount:total,status:'INTENT_CREATED',step:1,message:'Signed intent created',ip:req.ip});
 saveDB(db);res.json({success:true,intent_id:iid,signature:sig,expires_at:exp,subtotal:sub,discount:disc,delivery_charge:del,total,currency:db.settings.currency_symbol||'৳'});
});

app.post('/api/payment/verify',payLimiter,(req,res)=>{
 const user=getUser(req);if(!user)return res.status(401).json({error:'Unauthorized'});
 const db=getDB(),{intent_id,signature,txn_id,sender_phone,cod_confirm}=req.body||{};
 if(!intent_id||!signature)return res.status(400).json({error:'Missing intent/signature'});
 const it=db.payment_intents.find(x=>x.id===intent_id);
 if(!it)return res.status(400).json({error:'Session expired'});
 if(it.user_id!==user.id)return res.status(403).json({error:'Owner mismatch'});
 if(it.used)return res.status(409).json({error:'Intent already used'});
 if(Date.now()>it.expires_at)return res.status(400).json({error:'Session expired'});
 const exp=hmac(`${it.id}|${user.id}|${it.total}|${it.payment_method}|${it.expires_at}`);
 if(!safeEq(exp,signature)||!safeEq(exp,it.signature))return res.status(400).json({error:'Signature verification failed'});
 const m=it.payment_method;let ps='',label='',gref='',ctxn='',cphone='';
 if(['bkash','nagad','rocket'].includes(m)){
  ctxn=String(txn_id||'').trim().toUpperCase();cphone=String(sender_phone||'').trim();
  if(!/^[A-Z0-9]{6,20}$/.test(ctxn))return res.status(400).json({error:'Enter valid 6-20 char TrxID'});
  if(!/^01[3-9]\d{8}$/.test(cphone))return res.status(400).json({error:'Enter valid sender phone'});
  if(db.orders.find(o=>o.txn_id&&String(o.txn_id).toUpperCase()===ctxn))return res.status(409).json({error:'TrxID already used'});
  ps='pending_verification';label=`${m.toUpperCase()} •••• ${cphone.slice(-4)} • Txn ${ctxn}`;gref='MFS_'+m.toUpperCase()+'_'+ctxn;
 }else if(m==='cod'){
  if(!cod_confirm)return res.status(400).json({error:'Confirm COD'});
  ps='pending_cod';label='Cash on Delivery';gref='COD_'+crypto.randomBytes(3).toString('hex').toUpperCase();
 }else return res.status(400).json({error:'Unsupported method'});
 const ct=crypto.randomBytes(24).toString('hex');
 it.confirm_token=ct;it.confirm_expires=Date.now()+300000;it.pending_payment={status:ps,label,gateway_ref:gref,txn_id:ctxn,sender_phone:cphone};
 logPay(db,{intent_id:it.id,user_id:user.id,method:m,amount:it.total,status:'DETAILS_VERIFIED',step:2,message:label+' verified',ip:req.ip});
 saveDB(db);res.json({success:true,confirm_token:ct,expires_at:it.confirm_expires,payment_status:ps,payment_label:label,gateway_ref:gref});
});

app.post('/api/payment/complete',payLimiter,(req,res)=>{
 const user=getUser(req);if(!user)return res.status(401).json({error:'Unauthorized'});
 const db=getDB(),{intent_id,confirm_token,idempotency_key}=req.body||{},idem=String(idempotency_key||'').trim();
 if(idem&&db.idempotency[idem]){
  const ex=db.orders.find(o=>o.id===db.idempotency[idem]);
  if(ex)return res.json({success:true,duplicate:true,orderId:ex.id,order:ex,receipt:{ref:ex.payment_ref,gateway_ref:ex.gateway_ref,amount:ex.total,method:ex.payment_method,status:ex.payment_status,label:ex.payment_label,txn_id:ex.txn_id,secure_hash:ex.secure_hash,timestamp:ex.created_at}});
 }
 const it=db.payment_intents.find(x=>x.id===intent_id);
 if(!it)return res.status(400).json({error:'Session expired'});
 if(it.user_id!==user.id)return res.status(403).json({error:'Owner mismatch'});
 if(it.used)return res.status(409).json({error:'Already completed'});
 if(!it.confirm_token||!confirm_token||!safeEq(it.confirm_token,confirm_token))return res.status(400).json({error:'Token mismatch'});
 if(Date.now()>(it.confirm_expires||0))return res.status(400).json({error:'Verification expired'});
 if(!it.pending_payment)return res.status(400).json({error:'Not verified'});
 const ups=[];
 for(const x of it.items){const p=db.products.find(pp=>pp.id===x.id);if(!p||p.stock<x.qty)return res.status(409).json({error:`Insufficient stock: ${x.name}`});ups.push({p,q:x.qty});}
 ups.forEach(({p,q})=>{p.stock-=q;});
 const newId=db.orders.length?Math.max(...db.orders.map(o=>o.id))+1:1;
 const now=new Date().toISOString(),ref='PAY-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex').toUpperCase();
 const sh=hmac(`${newId}|${it.total}|${ref}`).slice(0,24).toUpperCase(),pp=it.pending_payment;
 const timeline=[{status:'pending',label:'Order placed',at:now},{status:'pending',label:pp.status==='pending_verification'?'Payment submitted — awaiting verification':'Cash on Delivery confirmed',at:now}];
 const ord={id:newId,user_id:user.id,customer_name:it.customer.name,customer_phone:it.customer.phone,customer_address:it.customer.address,city:it.customer.city,delivery_area:it.delivery_area,delivery_charge:it.delivery_charge,subtotal:it.subtotal,discount:it.discount,total:it.total,coupon_code:it.coupon_code,payment_method:it.payment_method,payment_status:pp.status,payment_ref:ref,payment_label:pp.label,gateway_ref:pp.gateway_ref,txn_id:pp.txn_id||'',sender_phone:pp.sender_phone||'',secure_hash:sh,status:'pending',seen:false,seen_at:null,items:it.items,timeline,idempotency_key:idem,created_at:now,updated_at:now};
 db.orders.push(ord);it.used=true;it.confirm_token='';
 if(idem)db.idempotency[idem]=newId;
 logPay(db,{intent_id:it.id,order_id:newId,user_id:user.id,method:it.payment_method,amount:it.total,status:'ORDER_CONFIRMED',step:3,message:`${pp.label} • Ref ${ref}`,ip:req.ip});
 saveDB(db);sendOrderEmail(ord,user);
 res.json({success:true,orderId:newId,order:ord,receipt:{ref,gateway_ref:pp.gateway_ref,amount:ord.total,method:it.payment_method,status:pp.status,label:pp.label,txn_id:pp.txn_id||'',secure_hash:sh,timestamp:now}});
});

app.post('/api/auth/send-otp',otpLimiter,async(req,res)=>{
 try{
  const db=getDB(),cfg=mailCfg(db),email=String(req.body.email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter valid email'});
  if(!validEmail(email))return res.status(400).json({error:'Disposable emails are not allowed'});
  if(!cfg.configured)return res.status(500).json({error:'Email not configured. Admin → Settings → Brevo API key'});
  if(db.users.find(u=>u.email.toLowerCase()===email))return res.status(400).json({error:'Email already registered. Please login.'});
  const otp=genOtp();otpStore.set(email,{hash:hashOtp(otp),expiresAt:Date.now()+600000,attempts:0});
  const html=`<div style="font-family:-apple-system,sans-serif;max-width:520px;margin:0 auto;background:#f5f5f7;padding:24px;border-radius:22px"><div style="background:#fff;border-radius:18px;padding:30px 22px;text-align:center"><h2 style="margin:0 0 8px;color:#1d1d1f">Verify your email</h2><p style="color:#6e6e73;font-size:14px">Enter this 6-digit code to create your account.</p><div style="background:#f5f5f7;border-radius:14px;padding:20px;margin:20px 0"><div style="font-size:38px;font-weight:800;letter-spacing:12px;color:#0071e3;padding-left:12px">${otp}</div></div><p style="color:#86868b;font-size:12px">Expires in 10 minutes.</p></div></div>`;
  const sent=await sendMail(db,{to:email,subject:`Your ${db.settings.site_name||'LuxeStore'} verification code: ${otp}`,html});
  res.json({success:true,message:'Verification code sent',provider:sent.provider});
 }catch(e){console.error('OTP err:',e.message);res.status(500).json({error:'Failed to send: '+e.message});}
});

app.post('/api/auth/verify-otp',(req,res)=>{
 const email=String(req.body.email||'').trim().toLowerCase(),otp=String(req.body.otp||'').trim(),rec=otpStore.get(email);
 if(!rec)return res.status(400).json({error:'No code found'});
 if(Date.now()>rec.expiresAt){otpStore.delete(email);return res.status(400).json({error:'Code expired'});}
 if(rec.attempts>=5){otpStore.delete(email);return res.status(429).json({error:'Too many attempts'});}
 if(!safeEq(hashOtp(otp),rec.hash)){rec.attempts++;return res.status(400).json({error:'Invalid code'});}
 otpStore.delete(email);
 res.json({success:true,verifyToken:jwt.sign({email,purpose:'signup'},SECRET,{expiresIn:'10m'})});
});

app.post('/api/auth/register',(req,res)=>{
 const db=getDB(),name=String(req.body.name||'').trim(),email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||''),vt=req.body.verifyToken;
 if(name.length<2)return res.status(400).json({error:'Name 2-50 chars'});
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Valid email required'});
 if(password.length<6)return res.status(400).json({error:'Password 6+ chars'});
 if(!vt)return res.status(400).json({error:'Complete email verification'});
 let d;try{d=jwt.verify(vt,SECRET);}catch{return res.status(400).json({error:'Token invalid/expired'});}
 if(d.purpose!=='signup'||d.email!==email)return res.status(400).json({error:'Token mismatch'});
 if(db.users.find(u=>u.email.toLowerCase()===email))return res.status(400).json({error:'Email already in use'});
 const nu={id:Date.now(),name,email,password:bcrypt.hashSync(password,10),role:'customer',email_verified:true,created_at:new Date().toISOString()};
 db.users.push(nu);saveDB(db);
 res.json({token:jwt.sign({id:nu.id,name:nu.name,role:'customer'},SECRET,{expiresIn:'7d'}),user:{id:nu.id,name:nu.name,email:nu.email,role:'customer',email_verified:true}});
});

app.post('/api/auth/login',(req,res)=>{
 const db=getDB(),email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||''),u=db.users.find(x=>x.email.toLowerCase()===email);
 if(u&&bcrypt.compareSync(password,u.password))res.json({token:jwt.sign({id:u.id,name:u.name,role:u.role},SECRET,{expiresIn:'7d'}),user:{id:u.id,name:u.name,email:u.email,role:u.role,email_verified:u.email_verified!==false}});
 else res.status(401).json({error:'Invalid email or password'});
});
app.get('/api/auth/me',(req,res)=>{const u=getUser(req);if(!u)return res.status(401).json({error:'Unauthorized'});res.json({id:u.id,name:u.name,email:u.email,role:u.role,email_verified:u.email_verified!==false});});
app.get('/api/my-orders',(req,res)=>{const u=getUser(req);if(!u)return res.status(401).json({error:'Unauthorized'});res.json(getDB().orders.filter(o=>o.user_id===u.id).slice().reverse());});

const authAdmin=(req,res,next)=>{const u=getUser(req);if(!u||u.role!=='admin')return res.status(401).json({error:'Unauthorized'});next();};
app.post('/api/admin/login',(req,res)=>{
 const db=getDB(),email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||''),u=db.users.find(x=>x.email.toLowerCase()===email&&x.role==='admin');
 if(u&&bcrypt.compareSync(password,u.password))res.json({token:jwt.sign({id:u.id,role:'admin'},SECRET,{expiresIn:'1d'})});
 else res.status(401).json({error:'Invalid email or password'});
});
app.get('/api/admin/stats',authAdmin,(req,res)=>{
 const db=getDB(),vo=db.orders.filter(o=>o.status!=='cancelled'),cfg=mailCfg(db);
 res.json({sales:vo.reduce((s,o)=>s+(Number(o.total)||0),0),paid_sales:vo.filter(o=>o.payment_status==='paid').reduce((s,o)=>s+(Number(o.total)||0),0),orders:db.orders.length,products:db.products.length,customers:db.users.filter(u=>u.role==='customer').length,new_orders:db.orders.filter(o=>o.seen===false).length,pending_payments:db.orders.filter(o=>o.payment_status==='pending_verification').length,payment_logs:db.payment_logs.length,unread_chats:(db.chats||[]).reduce((s,c)=>s+(Number(c.unread_admin)||0),0),email_configured:cfg.configured,email_provider:cfg.provider});
});
app.get('/api/admin/payment-logs',authAdmin,(req,res)=>res.json(getDB().payment_logs.slice(0,200)));
app.get('/api/admin/orders',authAdmin,(req,res)=>res.json(getDB().orders.slice().reverse()));
app.get('/api/admin/orders/:id',authAdmin,(req,res)=>{const o=getDB().orders.find(x=>x.id===Number(req.params.id));return o?res.json(o):res.status(404).json({error:'Not found'});});
app.post('/api/admin/orders/:id/seen',authAdmin,(req,res)=>{const db=getDB(),o=db.orders.find(x=>x.id===Number(req.params.id));if(!o)return res.status(404).json({error:'Not found'});if(o.seen!==true){o.seen=true;o.seen_at=new Date().toISOString();saveDB(db);}res.json({success:true,seen:true});});
app.post('/api/admin/orders/:id/verify-payment',authAdmin,(req,res)=>{
 const db=getDB(),o=db.orders.find(x=>x.id===Number(req.params.id));
 if(!o)return res.status(404).json({error:'Not found'});
 if(o.payment_status!=='pending_verification')return res.status(400).json({error:'Not awaiting verification'});
 o.payment_status='paid';if(o.status==='pending')o.status='confirmed';o.seen=true;o.seen_at=o.seen_at||new Date().toISOString();o.updated_at=new Date().toISOString();
 (o.timeline=o.timeline||[]).push({status:'confirmed',label:'Payment verified by admin',at:o.updated_at});
 logPay(db,{order_id:o.id,user_id:o.user_id,method:o.payment_method,amount:o.total,status:'PAYMENT_VERIFIED',step:4,message:`Verified ${o.payment_ref}`,ip:req.ip});
 saveDB(db);res.json({success:true});
});
app.put('/api/admin/orders/:id',authAdmin,(req,res)=>{
 const db=getDB(),o=db.orders.find(x=>x.id===Number(req.params.id));
 if(!o)return res.status(404).json({error:'Not found'});
 const st=req.body.status,ok=['pending','confirmed','shipped','delivered','cancelled'];
 if(!ok.includes(st))return res.status(400).json({error:'Invalid status'});
 if(st==='cancelled'&&o.status!=='cancelled')(o.items||[]).forEach(it=>{const p=db.products.find(x=>x.id===it.id);if(p)p.stock+=it.qty;});
 if(o.status==='cancelled'&&st!=='cancelled'){
  for(const it of (o.items||[])){const p=db.products.find(x=>x.id===it.id);if(!p||p.stock<it.qty)return res.status(400).json({error:`${it.name} insufficient stock`});}
  (o.items||[]).forEach(it=>{const p=db.products.find(x=>x.id===it.id);if(p)p.stock-=it.qty;});
 }
 if(st==='delivered'&&o.payment_status==='pending_cod')o.payment_status='paid';
 o.seen=true;o.seen_at=o.seen_at||new Date().toISOString();
 o.status=st;o.updated_at=new Date().toISOString();(o.timeline=o.timeline||[]).push({status:st,label:`Status: ${st}`,at:o.updated_at});
 saveDB(db);res.json({success:true});
});
app.delete('/api/admin/orders/:id',authAdmin,(req,res)=>{
 const db=getDB(),id=Number(req.params.id),o=db.orders.find(x=>x.id===id);
 if(!o)return res.status(404).json({error:'Not found'});
 if(o.status!=='cancelled')(o.items||[]).forEach(it=>{const p=db.products.find(x=>x.id===it.id);if(p)p.stock+=it.qty;});
 db.orders=db.orders.filter(x=>x.id!==id);saveDB(db);res.json({success:true});
});
app.get('/api/admin/reviews',authAdmin,(req,res)=>{const db=getDB();res.json(db.reviews.slice().reverse().map(r=>{const p=db.products.find(x=>x.id===r.product_id);return {...r,product_name:p?p.name:'Deleted Product'};}));});
app.delete('/api/admin/reviews/:id',authAdmin,(req,res)=>{const db=getDB();db.reviews=db.reviews.filter(r=>r.id!==Number(req.params.id));saveDB(db);res.json({success:true});});
app.get('/api/admin/users',authAdmin,(req,res)=>{const db=getDB();res.json(db.users.filter(u=>u.role!=='admin').map(u=>{const uo=db.orders.filter(o=>o.user_id===u.id);return {id:u.id,name:u.name,email:u.email,role:u.role,created_at:u.created_at,order_count:uo.length,total_spent:uo.filter(o=>o.status!=='cancelled'&&o.payment_status==='paid').reduce((s,o)=>s+(Number(o.total)||0),0)};}).reverse());});
app.delete('/api/admin/users/:id',authAdmin,(req,res)=>{const db=getDB(),id=Number(req.params.id),u=db.users.find(x=>x.id===id);if(!u)return res.status(404).json({error:'Not found'});if(u.role==='admin')return res.status(400).json({error:'Cannot delete admin'});db.users=db.users.filter(x=>x.id!==id);saveDB(db);res.json({success:true});});
app.get('/api/admin/products',authAdmin,(req,res)=>res.json(getDB().products.map(p=>({...p,images:Array.isArray(p.images)?p.images:(p.image?[p.image]:[])}))));
app.post('/api/admin/products',authAdmin,upload.array('images',8),(req,res)=>{
 const db=getDB(),name=String(req.body.name||'').trim(),price=Number(req.body.price),stock=Number(req.body.stock);
 if(name.length<2)return res.status(400).json({error:'Enter name'});
 if(!Number.isFinite(price)||price<=0)return res.status(400).json({error:'Enter valid price'});
 if(!Number.isInteger(stock)||stock<0)return res.status(400).json({error:'Enter valid stock'});
 const images=(req.files||[]).map(f=>'/uploads/'+f.filename);
 const np={id:Date.now(),name,category:String(req.body.category||'General').trim(),price,stock,image:images[0]||'',images,icon:'fa-box-open',color:'linear-gradient(145deg,#fff,#eef2f7)',description:String(req.body.description||'').trim().slice(0,1000),isNew:req.body.isNew==='true'||req.body.isNew===true};
 db.products.unshift(np);saveDB(db);res.json({success:true,product:np});
});
app.put('/api/admin/products/:id',authAdmin,upload.array('images',8),(req,res)=>{
 const db=getDB(),p=db.products.find(x=>x.id===Number(req.params.id));
 if(!p)return res.status(404).json({error:'Not found'});
 const {name,category,price,stock,description,isNew}=req.body;
 if(name&&String(name).trim().length>=2)p.name=String(name).trim();
 if(category)p.category=String(category).trim();
 if(price!==undefined){const pr=Number(price);if(Number.isFinite(pr)&&pr>0)p.price=pr;}
 if(stock!==undefined){const st=Number(stock);if(Number.isInteger(st)&&st>=0)p.stock=st;}
 if(description!==undefined)p.description=String(description).trim().slice(0,1000);
 if(isNew!==undefined)p.isNew=(isNew==='true'||isNew===true);
 const files=req.files||[];
 if(req.body.existing_images!==undefined||files.length){
  let kept=[];
  if(req.body.existing_images!==undefined){try{const arr=JSON.parse(req.body.existing_images);if(Array.isArray(arr))kept=arr.filter(x=>typeof x==='string'&&x.startsWith('/uploads/'));}catch{}}
  const added=files.map(f=>'/uploads/'+f.filename);
  const combined=[...new Set([...kept,...added])];
  p.images=combined;p.image=combined[0]||'';
 }
 if(!Array.isArray(p.images))p.images=p.image?[p.image]:[];
 saveDB(db);res.json({success:true});
});
app.delete('/api/admin/products/:id',authAdmin,(req,res)=>{
 const db=getDB(),id=Number(req.params.id),p=db.products.find(x=>x.id===id);
 if(p){(Array.isArray(p.images)?p.images:(p.image?[p.image]:[])).forEach(img=>{if(typeof img==='string'&&img.startsWith('/uploads/')){try{fs.unlinkSync(path.join(UPLOADS_DIR,path.basename(img)))}catch{}}});}
 db.products=db.products.filter(x=>x.id!==id);db.reviews=db.reviews.filter(r=>r.product_id!==id);saveDB(db);res.json({success:true});
});
app.get('/api/admin/settings',authAdmin,(req,res)=>{
 const db=getDB(),s=db.settings||{},c=mailCfg(db);
 res.json({...pubSettings(s),email_user:s.email_user||'',email_pass_set:!!c.smtpPass,smtp_host:c.host,smtp_port:String(c.port),email_configured:c.configured,email_provider:c.provider,brevo_api_key_set:!!c.brevoKey,brevo_key_preview:c.brevoKey?(c.brevoKey.slice(0,12)+'…'+c.brevoKey.slice(-4)):'',brevo_sender_email:c.brevoFrom,brevo_sender_name:c.brevoName,env_brevo_present:!!process.env.BREVO_API_KEY});
});
app.post('/api/admin/settings',authAdmin,(req,res)=>{
 const db=getDB(),b=req.body||{};
 ['site_name','currency_symbol','hero_kicker','hero_title','hero_subtitle','bkash_number','nagad_number','rocket_number','free_delivery_threshold','dhaka_charge','outside_charge','delivery_mode','coupon_code','coupon_percent'].forEach(k=>{if(b[k]!==undefined)db.settings[k]=String(b[k]);});
 if(db.settings.delivery_mode!=='free')db.settings.delivery_mode='paid';
 if(b.email_user!==undefined)db.settings.email_user=String(b.email_user||'').trim();
 if(b.smtp_host!==undefined)db.settings.smtp_host=String(b.smtp_host||'smtp.gmail.com').trim();
 if(b.smtp_port!==undefined)db.settings.smtp_port=String(b.smtp_port||'587').trim();
 if(b.email_pass&&String(b.email_pass).trim())db.settings.email_pass=String(b.email_pass).trim().replace(/\s+/g,'');
 if(b.clear_email_pass)db.settings.email_pass='';
 if(b.brevo_api_key&&String(b.brevo_api_key).trim())db.settings.brevo_api_key=String(b.brevo_api_key).trim();
 if(b.clear_brevo_key)db.settings.brevo_api_key='';
 if(b.brevo_sender_email!==undefined)db.settings.brevo_sender_email=String(b.brevo_sender_email||'').trim();
 if(b.brevo_sender_name!==undefined)db.settings.brevo_sender_name=String(b.brevo_sender_name||'').trim();
 saveDB(db);res.json({success:true});
});
app.post('/api/admin/test-email',authAdmin,async(req,res)=>{
 try{
  const db=getDB(),c=mailCfg(db);
  if(!c.configured)return res.status(400).json({error:'Email not configured'});
  const to=String((req.body&&req.body.to)||c.brevoFrom||c.smtpUser||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))return res.status(400).json({error:'Valid recipient required'});
  const sent=await sendMail(db,{to,subject:'SMTP/API test',html:'<p>Your email configuration is working.</p>',text:'Your email configuration is working.'});
  res.json({success:true,message:`Test email sent to ${to} via ${sent.provider}`});
 }catch(e){res.status(500).json({error:'Test failed: '+e.message});}
});

/* ===== Admin chat endpoints ===== */
app.get('/api/admin/chats',authAdmin,(req,res)=>{
 const db=getDB();
 const list=(db.chats||[]).slice().sort((a,b)=>String(b.updated_at||'').localeCompare(String(a.updated_at||''))).map(c=>({
  id:c.id,name:c.name||'Guest',email:c.email||'',owner_type:c.owner_type,user_id:c.user_id||null,
  last_message:c.last_message||'',last_from:c.last_from||'user',updated_at:c.updated_at,created_at:c.created_at,
  unread_admin:c.unread_admin||0
 }));
 res.json(list);
});
app.get('/api/admin/chats/:id',authAdmin,(req,res)=>{
 const db=getDB(),c=db.chats.find(x=>x.id===req.params.id);
 if(!c)return res.status(404).json({error:'Not found'});
 let changed=false;
 if((c.unread_admin||0)>0){c.unread_admin=0;changed=true;}
 for(const m of c.messages){if(m.from==='user'&&!m.read){m.read=true;changed=true;}}
 if(changed)saveDB(db);
 res.json({id:c.id,name:c.name||'Guest',email:c.email||'',owner_type:c.owner_type,user_id:c.user_id||null,created_at:c.created_at,updated_at:c.updated_at,messages:c.messages});
});
app.post('/api/admin/chats/:id/reply',authAdmin,(req,res)=>{
 const db=getDB(),c=db.chats.find(x=>x.id===req.params.id);
 if(!c)return res.status(404).json({error:'Not found'});
 const text=String(req.body&&req.body.text||'').trim().slice(0,2000);
 if(!text)return res.status(400).json({error:'Message required'});
 const now=new Date().toISOString();
 c.messages.push({id:rid('m',6),from:'admin',text,at:now,read:false});
 c.updated_at=now;c.last_message=text.slice(0,140);c.last_from='admin';
 c.unread_user=(c.unread_user||0)+1;
 saveDB(db);
 res.json({success:true,message:c.messages[c.messages.length-1]});
});
app.delete('/api/admin/chats/:id',authAdmin,(req,res)=>{
 const db=getDB();
 db.chats=(db.chats||[]).filter(c=>c.id!==req.params.id);
 saveDB(db);res.json({success:true});
});

app.use((err,req,res,next)=>{if(err instanceof multer.MulterError)return res.status(400).json({error:err.message});if(err&&err.message&&err.message.includes('Images only'))return res.status(400).json({error:err.message});console.error(err);res.status(500).json({error:err.message||'Server error'});});

const PORT=process.env.PORT||3000;
app.listen(PORT,'0.0.0.0',()=>{const c=mailCfg(getDB());console.log(`LuxeStore v24.3 running on port ${PORT} | mail=${c.provider||'none'}`);});
