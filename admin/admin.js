let token=localStorage.getItem('adminToken'),editingId=null,allOrders=[],editingImages=[],deliveryMode='paid';
let chats=[],chatOpenId=null,chatPollTimer=null,chatModalPollTimer=null;
const $e=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const timeAgo=iso=>{const t=new Date(iso).getTime();if(!t)return'';const d=Math.max(0,Date.now()-t),m=Math.floor(d/60000);if(m<1)return'just now';if(m<60)return m+' min ago';const h=Math.floor(m/60);if(h<24)return h+' hr ago';const dd=Math.floor(h/24);return dd<7?dd+' day'+(dd>1?'s':'')+' ago':new Date(iso).toLocaleDateString();};
if(token)showDashboard();

function dlg({title,msg='',icon='fa-circle-info',cls='info',ok='OK',cancel='Cancel',danger=false,showCancel=false}){
 return new Promise(res=>{
  let bd=document.getElementById('luxeDialogBackdrop');
  if(!bd){bd=document.createElement('div');bd.id='luxeDialogBackdrop';bd.className='luxe-dialog-backdrop';document.body.appendChild(bd);}
  bd.innerHTML=`<div class="luxe-dialog"><div class="luxe-dialog-icon ${danger?'danger':cls}"><i class="fa-solid ${icon}"></i></div><h3>${esc(title)}</h3><p style="font-size:13.5px;color:#6e6e73;margin:6px 0 12px">${esc(msg)}</p><div class="luxe-dialog-actions">${showCancel?`<button class="luxe-dialog-btn cancel" data-a="0">${esc(cancel)}</button>`:''}<button class="luxe-dialog-btn ${danger?'danger':'primary'}" data-a="1">${esc(ok)}</button></div></div>`;
  requestAnimationFrame(()=>bd.classList.add('show'));
  const close=v=>{bd.classList.remove('show');setTimeout(()=>{bd.innerHTML='';res(v);},200);};
  bd.querySelectorAll('button').forEach(b=>b.onclick=e=>{e.stopPropagation();close(b.dataset.a==='1');});
  bd.onclick=e=>{if(e.target===bd)close(false);};
 });
}
const alertOk=(t,m)=>dlg({title:t,msg:m,icon:'fa-circle-check',cls:'success'});
const alertErr=(t,m)=>dlg({title:t,msg:m,icon:'fa-circle-exclamation',cls:'danger',danger:true,ok:'Got it'});
const confirmDlg=(t,m,ok='Yes')=>dlg({title:t,msg:m,icon:'fa-triangle-exclamation',cls:'danger',danger:true,ok,cancel:'Cancel',showCancel:true});
const sync=()=>{try{const bc=new BroadcastChannel('luxe_store_sync');bc.postMessage({});bc.close();}catch{}};

async function api(url,m='GET',body=null,form=false){
 const h={'Authorization':'Bearer '+token};
 if(!form)h['Content-Type']='application/json';
 const r=await fetch(url,{method:m,cache:'no-store',headers:h,body:form?body:(body?JSON.stringify(body):null)});
 if(r.status===401){logout();throw new Error('Unauthorized');}
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||'Error');
 return d;
}
async function adminLogin(){
 try{
  const r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:$e('a-email').value.trim(),password:$e('a-pass').value})});
  const d=await r.json();
  if(r.ok&&d.token){localStorage.setItem('adminToken',d.token);location.reload();}
  else await alertErr('Login Failed',d.error||'Invalid');
 }catch{await alertErr('Error','Connection failed');}
}
const logout=()=>{localStorage.removeItem('adminToken');location.reload();};

function updateDeliveryPill(mode){
 deliveryMode = mode==='free' ? 'free' : 'paid';
 const pill=$e('deliveryPill'),txt=$e('deliveryPillText');
 if(pill){
  pill.classList.toggle('free',deliveryMode==='free');
  pill.classList.toggle('paid',deliveryMode!=='free');
  pill.title=deliveryMode==='free'?'Delivery is free for all orders':'Delivery charges apply';
 }
 if(txt)txt.textContent=deliveryMode==='free'?'Free delivery':'Paid delivery';
 const dst=$e('deliveryStatText');if(dst)dst.textContent=deliveryMode==='free'?'Free':'Paid';
}
async function openDeliveryModal(){
 try{
  const s=await api('/api/admin/settings');
  $e('dm-dhaka').value=s.dhaka_charge??60;
  $e('dm-outside').value=s.outside_charge??120;
  $e('dm-threshold').value=s.free_delivery_threshold??100000;
  dmSelect(s.delivery_mode==='free'?'free':'paid');
  $e('deliveryModal').style.display='flex';
 }catch(e){alertErr('Failed',e.message);}
}
function closeDeliveryModal(){const m=$e('deliveryModal');if(m)m.style.display='none';}
function dmSelect(m){
 const mode=m==='free'?'free':'paid';
 document.querySelectorAll('#dmSeg button').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));
 const paid=$e('dmPaidFields'),note=$e('dmFreeNote');
 if(paid)paid.style.display=mode==='free'?'none':'block';
 if(note)note.style.display=mode==='free'?'block':'none';
}
async function saveDelivery(btn){
 const mode=document.querySelector('#dmSeg button.on')?.dataset.m||'paid';
 const dhaka=Number($e('dm-dhaka').value||0);
 const outside=Number($e('dm-outside').value||0);
 const threshold=Number($e('dm-threshold').value||0);
 if(mode!=='free'){
  if(!Number.isFinite(dhaka)||dhaka<0)return alertErr('Validation','Enter valid inside Dhaka charge');
  if(!Number.isFinite(outside)||outside<0)return alertErr('Validation','Enter valid outside Dhaka charge');
  if(!Number.isFinite(threshold)||threshold<0)return alertErr('Validation','Enter valid free delivery threshold');
 }
 btn.disabled=true;btn.textContent='Saving...';
 try{
  await api('/api/admin/settings','POST',{
   delivery_mode:mode,dhaka_charge:String(dhaka),outside_charge:String(outside),free_delivery_threshold:String(threshold)
  });
  updateDeliveryPill(mode);
  await loadSettings();
  closeDeliveryModal();
  sync();
  alertOk('Saved', mode==='free' ? 'Delivery is now free for all orders.' : 'Delivery charges updated.');
 }catch(e){alertErr('Failed',e.message);}
 btn.disabled=false;btn.textContent='Save';
}

async function showDashboard(){
 $e('loginScreen').style.display='none';$e('dashboard').style.display='block';
 updateDeliveryPill('paid');
 await Promise.allSettled([loadStats(),loadOrders(),loadChats(),loadLogs(),loadProducts(),loadReviews(),loadCustomers(),loadSettings()]);
 const m=document.querySelector('.admin-main');
 if(m&&!document.querySelector('.admin-credit')){const c=document.createElement('div');c.className='admin-credit';c.innerHTML='LuxeStore Admin • Designed & Developed by <b>Mahedi Hassan Anik</b>';m.appendChild(c);}
 tickTimes();
 startChatListPolling();
}
function switchTab(tab,el){
 document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
 el.classList.add('active');
 document.querySelectorAll('.tab-content').forEach(c=>c.style.display='none');
 $e('tab-'+tab).style.display='block';
 if(tab==='payments')loadLogs();
 if(tab==='orders')loadOrders();
 if(tab==='chats')loadChats();
 tickTimes();
}
const goToSettings=()=>switchTab('settings',[...document.querySelectorAll('.tab')].find(t=>t.textContent.includes('Settings')));
const goToChats=()=>switchTab('chats',[...document.querySelectorAll('.tab')].find(t=>t.textContent.includes('Chats')));
function tickTimes(){document.querySelectorAll('[data-ts]').forEach(el=>{el.textContent=timeAgo(el.dataset.ts);});}

function renderImagePreview(){
 const wrap=$e('p-images-preview');if(!wrap)return;
 const files=$e('p-image')?.files||[];let html='';
 editingImages.forEach((src,i)=>{html+=`<div class="img-thumb"><img src="${esc(src)}" alt=""><button type="button" class="img-remove" onclick="removeEditingImage(${i})">×</button></div>`;});
 [...files].forEach(f=>{html+=`<div class="img-thumb"><img src="${URL.createObjectURL(f)}" alt=""><span class="img-new">NEW</span></div>`;});
 wrap.innerHTML=html||'<p class="img-empty">No images selected. First image is primary.</p>';
}
function removeEditingImage(i){editingImages.splice(i,1);renderImagePreview();}

async function loadChats(){
 try{
  chats=await api('/api/admin/chats');
  renderChats();
  updateChatTabBadge();
 }catch(e){}
}
function updateChatTabBadge(){
 const total=(chats||[]).reduce((s,c)=>s+Number(c.unread_admin||0),0);
 const el=$e('chatTabBadge');
 if(el){el.textContent=total>99?'99+':String(total);el.style.display=total>0?'inline-grid':'none';}
 const sc=$e('statUnreadChats');if(sc)sc.textContent=String(total);
}
function renderChats(){
 const el=$e('chatsList');if(!el)return;
 if(!chats||!chats.length){el.innerHTML='<p style="color:#6e6e73;font-size:13px">No chats yet. Customers can start a chat from the storefront.</p>';return;}
 el.innerHTML=chats.map(c=>{
  const un=Number(c.unread_admin||0);
  const badge=un>0?`<span class="chat-unread">${un>99?'99+':un}</span>`:'';
  const who=c.name&&c.name!=='Guest'?c.name:(c.owner_type==='user'?'Customer':'Guest');
  const sub=c.email?c.email:(c.owner_type==='user'?'Registered customer':'Guest visitor');
  return `<div class="item-card chat-row ${un>0?'unread':''}" onclick="openAdminChat('${esc(c.id)}')">
   <div class="chat-row-top"><div class="chat-row-name">${esc(who)} ${badge}</div><span class="chat-row-time">${timeAgo(c.updated_at)}</span></div>
   <div class="chat-row-sub">${esc(sub)}</div>
   <div class="chat-row-last">${c.last_from==='admin'?'You: ':''}${esc(c.last_message||'')}</div>
  </div>`;
 }).join('');
}
async function openAdminChat(id){
 chatOpenId=id;
 $e('adminChatModal').style.display='flex';
 $e('adminChatInput').value='';
 await loadAdminChat(id);
 loadChats();
 startAdminChatPolling();
 setTimeout(()=>{const i=$e('adminChatInput');if(i)i.focus();},200);
}
async function loadAdminChat(id){
 try{
  const c=await api('/api/admin/chats/'+id);
  $e('adminChatName').textContent=c.name||'Guest';
  $e('adminChatMeta').textContent=(c.email||(c.owner_type==='user'?'Registered customer':'Guest visitor'))+' · '+new Date(c.created_at).toLocaleString();
  renderAdminMessages(c.messages||[]);
 }catch(e){alertErr('Failed',e.message);closeAdminChat();}
}
function renderAdminMessages(msgs){
 const body=$e('adminChatBody');if(!body)return;
 if(!msgs||!msgs.length){body.innerHTML='<div class="chat-empty">No messages yet.</div>';return;}
 let html='';let lastDay='';
 msgs.forEach(m=>{
  const d=new Date(m.at||Date.now());
  const day=d.toDateString();
  if(day!==lastDay){lastDay=day;html+=`<div class="chat-day">${esc(d.toLocaleDateString())}</div>`;}
  const me=(m.from==='admin');
  html+=`<div class="chat-msg ${me?'me':'other'}"><div><div class="chat-bubble">${esc(m.text)}</div><div class="chat-time">${esc(d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}</div></div></div>`;
 });
 body.innerHTML=html;
 body.scrollTop=body.scrollHeight;
}
function closeAdminChat(){
 chatOpenId=null;
 const m=$e('adminChatModal');if(m)m.style.display='none';
 stopAdminChatPolling();
 loadChats();
}
function startAdminChatPolling(){
 stopAdminChatPolling();
 chatModalPollTimer=setInterval(async()=>{
  if(!chatOpenId)return;
  try{const c=await api('/api/admin/chats/'+chatOpenId);renderAdminMessages(c.messages||[]);}catch{}
 },3500);
}
function stopAdminChatPolling(){if(chatModalPollTimer){clearInterval(chatModalPollTimer);chatModalPollTimer=null;}}
function startChatListPolling(){
 if(chatPollTimer)clearInterval(chatPollTimer);
 chatPollTimer=setInterval(async()=>{
  if(!token)return;
  const dash=$e('dashboard');if(!dash||dash.style.display==='none')return;
  try{chats=await api('/api/admin/chats');renderChats();updateChatTabBadge();}catch{}
 },10000);
}
async function adminChatReply(e){
 if(e)e.preventDefault();
 const id=chatOpenId;if(!id)return;
 const inp=$e('adminChatInput');
 const text=(inp.value||'').trim();
 if(!text)return;
 inp.value='';
 try{
  await api('/api/admin/chats/'+id+'/reply','POST',{text});
  await loadAdminChat(id);
  loadChats();
 }catch(err){alertErr('Failed',err.message);inp.value=text;}
}

async function loadStats(){
 const s=await api('/api/admin/stats');
 $e('statsBox').innerHTML=`
  <div class="stat-box"><div class="stat-icon"><i class="fa-solid fa-coins"></i></div><h4>Total Sales</h4><p>৳${Number(s.sales).toFixed(0)}</p></div>
  <div class="stat-box"><div class="stat-icon"><i class="fa-solid fa-circle-check"></i></div><h4>Paid Sales</h4><p>৳${Number(s.paid_sales||0).toFixed(0)}</p></div>
  <div class="stat-box"><div class="stat-icon"><i class="fa-solid fa-bell"></i></div><h4>New Orders</h4><p>${s.new_orders||0}</p></div>
  <div class="stat-box"><div class="stat-icon"><i class="fa-solid fa-hourglass-half"></i></div><h4>Awaiting Verify</h4><p>${s.pending_payments||0}</p></div>
  <div class="stat-box"><div class="stat-icon"><i class="fa-solid fa-users"></i></div><h4>Customers</h4><p>${s.customers||0}</p></div>
  <div class="stat-box clickable" onclick="goToChats()"><div class="stat-icon" style="background:#f3e8ff;color:#8e44ad"><i class="fa-solid fa-comments"></i></div><h4>Unread chats</h4><p id="statUnreadChats">${s.unread_chats||0}</p></div>
  <div class="stat-box clickable" onclick="openDeliveryModal()"><div class="stat-icon" style="background:#e3f9e5;color:#1b7a34"><i class="fa-solid fa-truck-fast"></i></div><h4>Delivery mode</h4><p id="deliveryStatText">${deliveryMode==='free'?'Free':'Paid'}</p></div>`;
 const b=$e('smtpBanner'),ok=$e('smtpOkBanner');
 if(s.email_configured){b.classList.remove('show');ok.classList.add('show');ok.querySelector('span').textContent=`Email delivery ready (${s.email_provider==='brevo'?'Brevo API':'SMTP'})`;}
 else{b.classList.add('show');ok.classList.remove('show');}
}
async function loadLogs(){
 try{
  const logs=await api('/api/admin/payment-logs');
  $e('paymentLogsList').innerHTML=logs.length?logs.map(l=>`<div class="item-card"><div class="item-title">${esc(l.status)} — ৳${Number(l.amount||0).toFixed(0)}</div><div class="item-meta"><b>Method:</b> ${esc((l.method||'').toUpperCase())} • ${esc(l.message||'')}<br>${new Date(l.created_at).toLocaleString()}</div></div>`).join(''):'<p style="color:#6e6e73;font-size:13px">No logs.</p>';
 }catch{$e('paymentLogsList').innerHTML='<p>Failed.</p>';}
}
async function loadOrders(){allOrders=await api('/api/admin/orders');renderOrders();}
function renderOrders(){
 const f=$e('orderFilter')?.value||'all';
 const q=($e('orderSearch')?.value||'').toLowerCase().trim();
 const onlyNew=!!$e('onlyNew')?.checked;
 const list=allOrders.filter(o=>(f==='all'||o.status===f)&&(!onlyNew||o.seen===false)&&(!q||((o.customer_name||'')+' '+(o.customer_phone||'')+' '+o.id+' '+(o.payment_ref||'')).toLowerCase().includes(q)));
 if(!list.length){$e('ordersList').innerHTML='<p style="color:#6e6e73;font-size:13px">No orders.</p>';return;}
 $e('ordersList').innerHTML=list.map(o=>{
  const paid=o.payment_status==='paid',pend=o.payment_status==='pending_verification';
  const pb=paid?'<span class="pay-badge">PAID</span>':(pend?'<span class="pay-badge pending">VERIFY PAYMENT</span>':'<span class="pay-badge cod">COD</span>');
  const nb=o.seen===false?'<span class="badge-new">NEW</span>':'';
  const steps=['pending','confirmed','shipped','delivered'],ci=steps.indexOf(o.status);
  const mt=o.status==='cancelled'?'<div class="order-mini-timeline"><div class="omt-step cancelled" style="flex:1"><div class="omt-dot"></div>Cancelled</div></div>':`<div class="order-mini-timeline">${steps.map((s,i)=>`<div class="omt-step ${i<ci?'done':(i===ci?'active':'')}"><div class="omt-dot"></div>${s}</div>`).join('')}</div>`;
  return `<div class="item-card"><div class="item-top"><div><div class="item-title">Order #${o.id} ${nb} — ৳${o.total} ${pb}</div><div class="item-meta"><b>${esc(o.customer_name)}</b> (${esc(o.customer_phone)})<br>${esc(o.customer_address)}, ${esc(o.city)}<br><span class="time-ago" data-ts="${esc(o.created_at)}">${timeAgo(o.created_at)}</span> • ${new Date(o.created_at).toLocaleString()}</div></div><span class="badge-status ${esc(o.status)}">${esc(o.status)}</span></div><div class="item-meta"><b>Payment:</b> ${esc(o.payment_label||(o.payment_method||'').toUpperCase())} ${o.payment_ref?'• Ref: '+esc(o.payment_ref):''} ${o.txn_id?'• Txn: '+esc(o.txn_id):''}</div>${mt}<div class="item-actions"><select class="status-select" onchange="updateStatus(${o.id},this.value)">${['pending','confirmed','shipped','delivered','cancelled'].map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${s}</option>`).join('')}</select>${pend?`<button class="btn-sm btn-green" onclick="verifyPay(${o.id})"><i class="fa-solid fa-check"></i> Verify Payment</button>`:''}<button class="btn-sm btn-blue" onclick="viewOrder(${o.id})"><i class="fa-solid fa-eye"></i> Invoice</button><button class="btn-sm btn-red" onclick="delOrder(${o.id})"><i class="fa-solid fa-trash"></i> Delete</button></div></div>`;
 }).join('');
}
async function verifyPay(id){
 if(!await confirmDlg('Verify Payment?','Confirm payment received. Order marks as PAID.'))return;
 try{await api('/api/admin/orders/'+id+'/verify-payment','POST');await Promise.all([loadOrders(),loadStats(),loadLogs()]);sync();alertOk('Verified',`Order #${id} paid.`);}
 catch(e){alertErr('Failed',e.message);}
}
async function viewOrder(id){
 try{await api('/api/admin/orders/'+id+'/seen','POST');}catch{}
 const o=await api('/api/admin/orders/'+id);
 $e('orderModalBody').innerHTML=`<h2 style="font-size:18px;margin-bottom:10px">Invoice #${o.id}</h2><div style="background:#f5f5f7;padding:12px;border-radius:12px;font-size:13px;line-height:1.6;margin-bottom:12px"><b>Name:</b> ${esc(o.customer_name)} (${esc(o.customer_phone)})<br><b>Address:</b> ${esc(o.customer_address)}, ${esc(o.city)}<br><b>Payment:</b> ${esc(o.payment_label||o.payment_method)} — ${o.payment_status}<br>${o.txn_id?'<b>TrxID:</b> '+esc(o.txn_id)+'<br>':''}<b>Date:</b> ${new Date(o.created_at).toLocaleString()} (${timeAgo(o.created_at)})</div><div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr><th style="text-align:left;padding:6px;border-bottom:1px solid #ddd">Item</th><th style="border-bottom:1px solid #ddd">Qty</th><th style="text-align:right;border-bottom:1px solid #ddd">Subtotal</th></tr>${(o.items||[]).map(i=>`<tr><td style="padding:6px;border-bottom:1px solid #eee">${esc(i.name)}</td><td style="text-align:center;border-bottom:1px solid #eee">${i.qty}</td><td style="text-align:right;border-bottom:1px solid #eee">৳${i.price*i.qty}</td></tr>`).join('')}</table></div><div style="margin-top:10px;text-align:right;font-size:13px;line-height:1.7">Subtotal: ৳${o.subtotal}<br>Discount: -৳${o.discount||0}<br>Delivery: ৳${o.delivery_charge}<br><b style="font-size:16px">Total: ৳${o.total}</b></div><button onclick="window.print()" class="btn-primary" style="margin-top:12px">Print Invoice</button>`;
 $e('orderModal').style.display='flex';
 try{await Promise.all([loadOrders(),loadStats()]);}catch{}
}
const closeOrderModal=()=>$e('orderModal').style.display='none';
async function updateStatus(id,st){
 try{await api('/api/admin/orders/'+id,'PUT',{status:st});await Promise.all([loadOrders(),loadStats(),loadProducts()]);sync();alertOk('Updated',`Order #${id}: ${st}`);}
 catch(e){alertErr('Failed',e.message);loadOrders();}
}
async function delOrder(id){
 if(!await confirmDlg('Delete Order?','Stock will be restored.'))return;
 try{await api('/api/admin/orders/'+id,'DELETE');await Promise.all([loadOrders(),loadStats(),loadProducts()]);sync();alertOk('Deleted','Order removed.');}
 catch(e){alertErr('Failed',e.message);}
}

async function loadProducts(){
 const ps=await api('/api/admin/products');
 $e('productList').innerHTML=ps.length?ps.map(p=>{
  const imgs=Array.isArray(p.images)?p.images:(p.image?[p.image]:[]);const primary=imgs[0]||'';
  return `<div class="item-card"><div class="prod-row"><div class="prod-thumb" style="background:${primary?'#fff':esc(p.color||'#f5f5f7')}">${primary?`<img src="${esc(primary)}" alt="">`:`<i class="fa-solid ${esc(p.icon||'fa-box')}"></i>`}</div><div class="prod-info"><div class="prod-name">${esc(p.name)} ${p.isNew?'<span style="font-size:10px;background:#1d1d1f;color:#fff;padding:2px 6px;border-radius:980px">NEW</span>':''}${imgs.length>1?`<span class="photo-count">${imgs.length} photos</span>`:''}</div><div class="prod-sub">${esc(p.category||'General')} • ৳${p.price} • Stock: ${p.stock}</div></div><div class="item-actions" style="margin-top:0"><button class="btn-sm btn-blue" onclick="editProduct(${p.id})"><i class="fa-solid fa-pen"></i></button><button class="btn-sm btn-red" onclick="delProduct(${p.id})"><i class="fa-solid fa-trash"></i></button></div></div></div>`;
 }).join(''):'<p style="color:#6e6e73;font-size:13px">No products.</p>';
}
async function saveProduct(btn){
 const name=$e('p-name').value.trim(),category=$e('p-category').value.trim()||'General',price=$e('p-price').value,stock=$e('p-stock').value,description=$e('p-desc').value.trim(),isNew=$e('p-isNew').checked;
 if(name.length<2)return alertErr('Validation','Enter name');
 if(!price||Number(price)<=0)return alertErr('Validation','Enter price');
 if(stock===''||Number(stock)<0)return alertErr('Validation','Enter stock');
 const fd=new FormData();
 fd.append('name',name);fd.append('category',category);fd.append('price',price);fd.append('stock',stock);fd.append('description',description);fd.append('isNew',isNew?'true':'false');
 fd.append('existing_images',JSON.stringify(editingImages));
 for(const f of ($e('p-image').files||[]))fd.append('images',f);
 btn.disabled=true;btn.textContent='Saving...';
 try{
  if(editingId){await api('/api/admin/products/'+editingId,'PUT',fd,true);await alertOk('Updated','Product updated.');}
  else{await api('/api/admin/products','POST',fd,true);await alertOk('Created','Product added.');}
  cancelEdit();await Promise.all([loadProducts(),loadStats()]);sync();
 }catch(e){alertErr('Failed',e.message);}
 btn.disabled=false;btn.textContent='Save Product';
}
async function editProduct(id){
 const ps=await api('/api/admin/products'),p=ps.find(x=>x.id===id);if(!p)return;
 editingId=id;editingImages=Array.isArray(p.images)?p.images.slice():(p.image?[p.image]:[]);
 $e('productFormTitle').textContent='Edit Product';
 $e('p-name').value=p.name||'';$e('p-category').value=p.category||'';$e('p-price').value=p.price||'';$e('p-stock').value=p.stock??'';$e('p-desc').value=p.description||'';$e('p-isNew').checked=!!p.isNew;$e('p-image').value='';
 $e('cancelEditBtn').style.display='block';renderImagePreview();
 document.querySelector('.form-panel').scrollIntoView({behavior:'smooth'});
}
function cancelEdit(){
 editingId=null;editingImages=[];
 $e('productFormTitle').textContent='Add Product';
 ['p-name','p-category','p-price','p-stock','p-desc','p-image'].forEach(i=>$e(i).value='');
 $e('p-isNew').checked=false;$e('cancelEditBtn').style.display='none';renderImagePreview();
}
async function delProduct(id){
 if(!await confirmDlg('Delete Product?','Product & reviews removed.'))return;
 try{await api('/api/admin/products/'+id,'DELETE');await Promise.all([loadProducts(),loadStats(),loadReviews()]);sync();alertOk('Deleted','Product removed.');}
 catch(e){alertErr('Failed',e.message);}
}

async function loadReviews(){
 const rs=await api('/api/admin/reviews');
 $e('reviewsList').innerHTML=rs.length?rs.map(r=>`<div class="item-card"><div class="item-title">${esc(r.customer_name)} — <span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span></div><div class="item-meta"><b>Product:</b> ${esc(r.product_name)} • ${new Date(r.created_at).toLocaleDateString()}</div>${r.comment?`<div class="item-meta" style="margin-top:4px">${esc(r.comment)}</div>`:''}<div class="item-actions"><button class="btn-sm btn-red" onclick="delReview(${r.id})"><i class="fa-solid fa-trash"></i> Delete</button></div></div>`).join(''):'<p style="color:#6e6e73;font-size:13px">No reviews.</p>';
}
async function delReview(id){
 if(!await confirmDlg('Delete Review?','Removed permanently.'))return;
 try{await api('/api/admin/reviews/'+id,'DELETE');await loadReviews();sync();alertOk('Deleted','Review removed.');}
 catch(e){alertErr('Failed',e.message);}
}

async function loadCustomers(){
 const cs=await api('/api/admin/users');
 $e('customersList').innerHTML=cs.length?cs.map(u=>`<div class="item-card"><div class="item-title">${esc(u.name)}</div><div class="item-meta">${esc(u.email)}<br><b>Orders:</b> ${u.order_count} • <b>Spent:</b> ৳${Number(u.total_spent).toFixed(0)}</div><div class="item-actions"><button class="btn-sm btn-red" onclick="delCustomer(${u.id})"><i class="fa-solid fa-trash"></i> Delete</button></div></div>`).join(''):'<p style="color:#6e6e73;font-size:13px">No customers.</p>';
}
async function delCustomer(id){
 if(!await confirmDlg('Delete Customer?','Account removed; orders kept.'))return;
 try{await api('/api/admin/users/'+id,'DELETE');await Promise.all([loadCustomers(),loadStats()]);sync();alertOk('Deleted','Customer removed.');}
 catch(e){alertErr('Failed',e.message);}
}

async function loadSettings(){
 const s=await api('/api/admin/settings');
 ['site_name','currency_symbol','hero_kicker','hero_title','hero_subtitle','bkash_number','nagad_number','rocket_number','free_delivery_threshold','dhaka_charge','outside_charge','delivery_mode','coupon_code','coupon_percent','brevo_sender_email','brevo_sender_name'].forEach(f=>{const el=$e('s-'+f);if(el)el.value=s[f]??'';});
 const bk=$e('s-brevo_api_key');if(bk){bk.value='';bk.placeholder=s.brevo_api_key_set?('Saved: '+s.brevo_key_preview):'xkeysib-...';}
 $e('brevoStatusBox').innerHTML=s.email_provider==='brevo'?`<span style="color:#1b7a34;font-weight:600">✓ Brevo API active</span>`+(s.env_brevo_present?' · env present':'')+` · From: ${esc(s.brevo_sender_email||'')}`:(s.brevo_api_key_set?'<span style="color:#856404;font-weight:600">Key saved</span>':'<span>Not configured</span>');
 const b=$e('smtpBanner'),ok=$e('smtpOkBanner');
 if(s.email_configured){b.classList.remove('show');ok.classList.add('show');ok.querySelector('span').textContent=`Email delivery ready (${s.email_provider==='brevo'?'Brevo API':'SMTP'})`;}
 else{b.classList.add('show');ok.classList.remove('show');}
 updateDeliveryPill(s.delivery_mode==='free'?'free':'paid');
}
async function saveSettings(btn){
 const body={};
 ['site_name','currency_symbol','hero_kicker','hero_title','hero_subtitle','bkash_number','nagad_number','rocket_number','free_delivery_threshold','dhaka_charge','outside_charge','delivery_mode','coupon_code','coupon_percent','brevo_sender_email','brevo_sender_name'].forEach(f=>{const el=$e('s-'+f);if(el)body[f]=el.value;});
 const bk=$e('s-brevo_api_key');if(bk&&bk.value.trim())body.brevo_api_key=bk.value.trim();
 btn.disabled=true;btn.textContent='Saving...';
 try{await api('/api/admin/settings','POST',body);await Promise.all([loadSettings(),loadStats()]);sync();await alertOk('Saved','Settings updated.');}
 catch(e){alertErr('Failed',e.message);}
 btn.disabled=false;btn.textContent='Save Settings';
}
async function testEmail(btn){
 const to=prompt('Send test email to:','');if(!to)return;
 btn.disabled=true;btn.textContent='Sending...';
 try{const r=await api('/api/admin/test-email','POST',{to});await alertOk('Sent',r.message);}
 catch(e){alertErr('Failed',e.message);}
 btn.disabled=false;btn.textContent='Send Test Email';
}
async function clearBrevoKey(btn){
 if(!await confirmDlg('Clear Brevo Key?','OTP emails will stop.'))return;
 try{await api('/api/admin/settings','POST',{clear_brevo_key:true});await Promise.all([loadSettings(),loadStats()]);await alertOk('Cleared','Brevo key removed.');}
 catch(e){alertErr('Failed',e.message);}
}

renderImagePreview();
setInterval(tickTimes,30000);
setInterval(async()=>{if(!token)return;const dash=$e('dashboard');if(!dash||dash.style.display==='none')return;try{allOrders=await api('/api/admin/orders');renderOrders();loadStats();}catch{}},60000);
