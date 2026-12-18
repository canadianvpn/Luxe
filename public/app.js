const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

const S={
  products:[],settings:{},cart:[],wish:[],recent:[],
  user:null,token:localStorage.getItem('token')||'',
  cat:'All',cats:[],q:'',
  page:1,perPage:8,sort:'featured',
  current:null,gIdx:0,pQty:1,reviewRating:5,
  checkout:null,coForm:null,coMethod:'bkash',
  afterLogin:null,authMode:'login',
  coTimer:null,otpUntil:0,otpInterval:null
};

const C={open:false,messages:[],chatId:null,unread:0,lastId:'',pollTimer:null,sending:false};

function money(n){const c=S.settings.currency_symbol||'৳';const v=Math.round(Number(n||0)*100)/100;return c+v.toLocaleString('en-US');}
function stars(r){const n=Math.max(0,Math.min(5,Math.round(Number(r)||0)));return '★'.repeat(n)+'☆'.repeat(5-n);}
function isFree(){return String(S.settings.delivery_mode||'paid')==='free';}

function toast(msg,type='ok'){
  let box=document.getElementById('toastBox');
  if(!box){box=document.createElement('div');box.id='toastBox';box.className='toast-box';document.body.appendChild(box);}
  const el=document.createElement('div');
  el.className='toast'+(type==='err'?' err':'');
  el.textContent=String(msg||'');
  box.appendChild(el);
  requestAnimationFrame(()=>el.classList.add('show'));
  setTimeout(()=>{el.classList.remove('show');setTimeout(()=>el.remove(),320);},2800);
}

async function api(url,method='GET',body=null,auth=true){
  const h={};
  if(body)h['Content-Type']='application/json';
  if(auth&&S.token)h['Authorization']='Bearer '+S.token;
  const r=await fetch(url,{method,cache:'no-store',headers:h,body:body?JSON.stringify(body):null});
  const d=await r.json().catch(()=>({}));
  if(r.status===401&&auth&&S.token){S.token='';S.user=null;localStorage.removeItem('token');renderAccount();}
  if(!r.ok)throw new Error(d.error||'Request failed');
  return d;
}

function lockBody(){document.body.classList.toggle('modal-open',!!document.querySelector('.overlay.show'));}
function showOverlay(sel){const el=$(sel);if(!el)return;el.classList.add('show');lockBody();}
function hideOverlay(sel){const el=$(sel);if(el)el.classList.remove('show');lockBody();}
function renderAccount(){const b=$('#accountBtn');if(b)b.classList.toggle('logged',!!S.user);}

function setTheme(t='dark',save=true){
  document.documentElement.dataset.theme='dark';
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content','#000000');
  try{localStorage.setItem('luxe_theme','dark');}catch{}
}
function initTheme(){setTheme('dark',false);}
function toggleTheme(){setTheme('dark');}

async function init(){
  initTheme();
  loadCart();loadWish();loadRecent();
  bindGlobal();
  setupReveal();
  renderSkeletons();
  updateScrollProgress();
  const y=$('#year');if(y)y.textContent=new Date().getFullYear();

  try{S.settings=await api('/api/settings','GET',null,false);}catch{}
  applySettings();

  try{S.products=await api('/api/products','GET',null,false);}catch{S.products=[];}
  renderChips();renderGrid();renderRecent();renderFootCats();updateWishCount();

  if(S.token){try{S.user=await api('/api/auth/me');}catch{S.token='';S.user=null;localStorage.removeItem('token');}}
  renderAccount();updateBagBadge(false);

  updateChatWho();
  chatFetch(false);
  startChatPolling();

  try{
    const pid=Number(new URLSearchParams(location.search).get('p'));
    if(pid&&S.products.some(x=>x.id===pid))openProduct(pid);
  }catch{}
}

function renderFootDelivery(){
  const el=$('#footDelivery');if(!el)return;
  const s=S.settings||{};
  const th=Number(s.free_delivery_threshold||100000);
  if(isFree()){
    el.innerHTML=`<i class="fa-solid fa-truck-fast"></i><span>Free delivery on all orders</span>`;
  }else{
    el.innerHTML=`<i class="fa-solid fa-truck-fast"></i>
      <span>Inside Dhaka <b>${money(s.dhaka_charge||60)}</b></span><span class="dotsep">·</span>
      <span>Outside Dhaka <b>${money(s.outside_charge||120)}</b></span><span class="dotsep">·</span>
      <span>Free delivery over <b>${money(th)}</b></span>`;
  }
}
function renderFootCats(){
  const el=$('#footCats');if(!el)return;
  const cats=(S.cats||[]).filter(c=>c!=='All').slice(0,6);
  el.innerHTML=cats.map(c=>`<button data-cat="${esc(c)}" onclick="setCat(this.dataset.cat);scrollToShop()">${esc(c)}</button>`).join('')||'<span>All products</span>';
}

function applySettings(){
  const s=S.settings||{};
  const bn=$('#brandName');if(bn)bn.textContent=s.site_name||'LuxeStore';
  const fb=$('#footBrand');if(fb)fb.textContent=s.site_name||'LuxeStore';
  const fb2=$('#footBrand2');if(fb2)fb2.textContent=s.site_name||'LuxeStore';
  const hb=$('#heroBrand');if(hb)hb.textContent=s.site_name||'LuxeStore';
  const ft=$('#footTagline');if(ft)ft.textContent='Premium products. Delivered with care.';
  document.title=`${s.site_name||'LuxeStore'} | Premium Online Store in Bangladesh`;
  const hk=$('#heroKicker');if(hk)hk.textContent=s.hero_kicker||'New';
  const ht=$('#heroTitle');if(ht)ht.textContent=s.hero_title||(s.site_name||'LuxeStore');
  const hs=$('#heroSub');if(hs)hs.textContent=s.hero_subtitle||'Premium products. Thoughtfully designed.';
  const pt=$('#promoText');
  if(pt){
    const th=Number(s.free_delivery_threshold||100000);
    pt.textContent=isFree()?'Free delivery on all orders.':`Free delivery on orders over ${money(th)}.`;
  }
  renderFootDelivery();
}

function bindGlobal(){
  window.addEventListener('scroll',()=>{
    const n=$('#nav');if(n)n.classList.toggle('scrolled',window.scrollY>8);
    updateScrollProgress();
  },{passive:true});

  const gm=$('#galleryMain');
  if(gm){
    let sx=0,sy=0;
    gm.addEventListener('touchstart',e=>{const t=e.changedTouches[0];sx=t.clientX;sy=t.clientY;},{passive:true});
    gm.addEventListener('touchend',e=>{const t=e.changedTouches[0];const dx=t.clientX-sx,dy=t.clientY-sy;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))galleryStep(dx<0?1:-1);},{passive:true});
  }

  document.addEventListener('click',e=>{
    const nav=$('#nav');
    if(nav&&nav.classList.contains('search-open')&&!nav.contains(e.target))toggleSearch(false);
  });

  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if($('#chatModal')&&$('#chatModal').classList.contains('show'))return closeChat();
      if($('#nav')&&$('#nav').classList.contains('search-open'))return toggleSearch(false);
      if($('#productModal').classList.contains('show'))return closeProduct();
      if($('#cartOverlay').classList.contains('show'))return closeCart();
      if($('#wishModal').classList.contains('show'))return closeWishlist();
      if($('#checkoutModal').classList.contains('show'))return closeCheckout();
      if($('#authModal').classList.contains('show'))return closeAuth();
      if($('#ordersModal').classList.contains('show'))return closeOrders();
      if($('#trackModal').classList.contains('show'))return closeTrack();
    }
    if(S.current&&$('#productModal').classList.contains('show')){
      if(e.key==='ArrowLeft')galleryStep(-1);
      if(e.key==='ArrowRight')galleryStep(1);
    }
  });

  try{
    const bc=new BroadcastChannel('luxe_store_sync');
    bc.onmessage=async()=>{
      try{
        S.settings=await api('/api/settings','GET',null,false);
        applySettings();
        S.products=await api('/api/products','GET',null,false);
        renderChips();renderGrid();renderFootCats();renderRecent();
        if(S.current){
          const np=S.products.find(x=>x.id===S.current.id);
          if(np){S.current=np;renderProductModal();}
        }
        renderCart();
        if($('#wishModal')&&$('#wishModal').classList.contains('show'))renderWishlist();
      }catch{}
    };
  }catch{}
}

function updateScrollProgress(){
  const bar=$('#scrollBar');if(!bar)return;
  const h=document.documentElement.scrollHeight-window.innerHeight;
  const p=h>0?Math.min(100,Math.max(0,window.scrollY/h*100)):0;
  bar.style.width=p+'%';
}
function setupReveal(){
  const els=$$('.reveal');
  if(!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('in'));return;}
  const io=new IntersectionObserver(entries=>{
    entries.forEach(en=>{if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target);}});
  },{threshold:.12,rootMargin:'0px 0px -8% 0px'});
  els.forEach(e=>io.observe(e));
  setTimeout(()=>els.forEach(e=>e.classList.add('in')),1400);
}

function goTop(e){
  if(e&&e.preventDefault)e.preventDefault();
  const html=document.documentElement;
  const start=window.pageYOffset||html.scrollTop||0;
  if(start<=0)return;
  const prevSB=html.style.scrollBehavior;
  html.style.scrollBehavior='auto';
  const dur=Math.min(650,Math.max(280,start*0.4));
  const t0=performance.now();
  const ease=t=>1-Math.pow(1-t,3);
  function step(now){
    const p=Math.min(1,(now-t0)/dur);
    window.scrollTo(0,Math.round(start*(1-ease(p))));
    if(p<1)requestAnimationFrame(step);
    else{window.scrollTo(0,0);html.style.scrollBehavior=prevSB;}
  }
  requestAnimationFrame(step);
}
function scrollToShop(){
  const el=$('#shop');if(!el)return;
  const y=el.getBoundingClientRect().top+window.scrollY-64;
  window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
}

function toggleSearch(force){
  const nav=$('#nav');if(!nav)return;
  const open=typeof force==='boolean'?force:!nav.classList.contains('search-open');
  nav.classList.toggle('search-open',open);
  if(open){
    setTimeout(()=>{const i=$('#searchInput');if(i)i.focus();},260);
    if(S.q)renderSuggest();
  }else{
    const el=$('#searchSuggest');if(el)el.style.display='none';
  }
}
function clearSearch(){
  const i=$('#searchInput');if(i)i.value='';
  S.q='';S.page=1;renderGrid();
  const el=$('#searchSuggest');if(el){el.style.display='none';el.innerHTML='';}
  if(i)i.focus();
}
function onSearch(v){S.q=String(v||'');S.page=1;renderGrid();renderSuggest();}
function renderSuggest(){
  const el=$('#searchSuggest');if(!el)return;
  const q=S.q.trim();
  if(!q){el.style.display='none';el.innerHTML='';return;}
  const list=filtered(),top=list.slice(0,6);
  let html='';
  if(!top.length){
    html=`<div class="sug-empty">No results for “${esc(q)}”</div>`;
  }else{
    html=top.map(p=>{
      const img=(Array.isArray(p.images)&&p.images[0])||p.image||'';
      return `<button class="sug-row" onclick="openFromSearch(${p.id})">
        <span class="sug-img">${img?`<img src="${esc(img)}" alt="" decoding="async">`:`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`}</span>
        <span class="sug-text"><span class="sug-name">${esc(p.name)}</span><span class="sug-meta">${esc(p.category||'Store')}</span></span>
        <span class="sug-price">${money(p.price)}</span>
      </button>`;
    }).join('');
    if(list.length>top.length)html+=`<button class="sug-all" onclick="closeSearchAndShop()">View all ${list.length} results</button>`;
  }
  el.style.display='block';el.innerHTML=html;
}
function openFromSearch(id){
  const i=$('#searchInput');if(i)i.value='';
  S.q='';S.page=1;renderGrid();
  const el=$('#searchSuggest');if(el){el.style.display='none';el.innerHTML='';}
  toggleSearch(false);
  openProduct(id);
}
function closeSearchAndShop(){toggleSearch(false);scrollToShop();}

function renderSkeletons(){
  const g=$('#grid');if(!g)return;
  g.innerHTML=Array.from({length:8}).map(()=>(
    `<div class="card skel-card"><div class="skel skel-img"></div><div class="skel-body">`+
    `<div class="skel skel-line" style="width:38%"></div>`+
    `<div class="skel skel-line" style="width:82%;height:16px"></div>`+
    `<div class="skel skel-line" style="width:56%"></div>`+
    `<div class="skel skel-line" style="width:36%;height:18px;margin-top:16px"></div>`+
    `</div></div>`
  )).join('');
}
function renderChips(){
  S.cats=['All',...new Set(S.products.map(p=>p.category).filter(Boolean))];
  const el=$('#chips');if(!el)return;
  el.innerHTML=S.cats.map((c,i)=>`<button class="chip ${c===S.cat?'on':''}" onclick="setCat(${i})">${esc(c)}</button>`).join('');
}
function setCat(v){
  if(typeof v==='number')S.cat=S.cats[v]||'All';else S.cat=String(v||'All');
  if(S.cats.length&&!S.cats.includes(S.cat))S.cat='All';
  S.page=1;
  renderChips();renderGrid();
}
function resetFilters(){
  S.cat='All';S.q='';S.page=1;
  const i=$('#searchInput');if(i)i.value='';
  renderChips();renderGrid();
}
function onSort(v){S.sort=String(v||'featured');S.page=1;renderGrid();}

function filtered(){
  const q=S.q.toLowerCase().trim();
  return S.products.filter(p=>(S.cat==='All'||p.category===S.cat)&&(!q||((p.name||'')+' '+(p.description||'')+' '+(p.category||'')).toLowerCase().includes(q)));
}
function sortList(list){
  const arr=[...list];
  const s=S.sort;
  if(s==='price-asc')arr.sort((a,b)=>Number(a.price)-Number(b.price));
  else if(s==='price-desc')arr.sort((a,b)=>Number(b.price)-Number(a.price));
  else if(s==='rating')arr.sort((a,b)=>(Number(b.avg_rating)||0)-(Number(a.avg_rating)||0)||(Number(b.review_count)||0)-(Number(a.review_count)||0));
  else if(s==='name')arr.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  else if(s==='new')arr.sort((a,b)=>((b.isNew?1:0)-(a.isNew?1:0))||(Number(b.id)-Number(a.id)));
  return arr;
}
function currentPages(){
  return Math.max(1,Math.ceil(sortList(filtered()).length/S.perPage));
}
function renderGrid(){
  const g=$('#grid');if(!g)return;
  const all=sortList(filtered());
  const total=all.length;
  const per=S.perPage;
  const pages=Math.max(1,Math.ceil(total/per));
  if(S.page>pages)S.page=pages;
  if(S.page<1)S.page=1;

  const count=$('#shopCount');
  if(!total){
    const hasFilter=(S.cat!=='All')||!!S.q.trim();
    g.innerHTML=`<div class="empty" style="grid-column:1/-1"><i class="fa-solid fa-magnifying-glass"></i><br><br>No products found.${hasFilter?'<br><br><button class="btn btn-ghost btn-sm" onclick="resetFilters()">Clear filters</button>':''}</div>`;
    if(count)count.textContent='';
    renderPager(1);
    return;
  }
  const start=(S.page-1)*per;
  const slice=all.slice(start,start+per);
  g.innerHTML=slice.map((p,i)=>productCard(p,i)).join('');
  if(count)count.textContent=`Showing ${start+1}–${Math.min(start+per,total)} of ${total} product${total>1?'s':''}`;
  renderPager(pages);
}
function renderPager(pages){
  const el=$('#pager');if(!el)return;
  if(pages<=1){el.innerHTML='';return;}
  const cur=S.page;
  const num=n=>`<button class="pg-btn ${n===cur?'on':''}" ${n===cur?'aria-current="page"':''} onclick="goPage(${n})">${n}</button>`;
  const nums=[];
  const add=n=>{if(n>=1&&n<=pages&&!nums.includes(n))nums.push(n);};
  add(1);
  for(let i=cur-1;i<=cur+1;i++)add(i);
  add(pages);
  nums.sort((a,b)=>a-b);

  let html='';
  html+=`<button class="pg-btn" onclick="goPage(${cur-1})" ${cur<=1?'disabled':''} aria-label="Previous page"><i class="fa-solid fa-chevron-left"></i></button>`;
  let prev=0;
  for(const n of nums){
    if(prev&&n-prev>1)html+='<span class="pg-dots">…</span>';
    html+=num(n);
    prev=n;
  }
  html+=`<button class="pg-btn" onclick="goPage(${cur+1})" ${cur>=pages?'disabled':''} aria-label="Next page"><i class="fa-solid fa-chevron-right"></i></button>`;
  el.innerHTML=html;
}
function goPage(n){
  const pages=currentPages();
  const target=Math.min(Math.max(1,Number(n)||1),pages);
  if(target===S.page)return;
  S.page=target;
  renderGrid();
  const shop=$('#shop');
  if(shop){
    const y=shop.getBoundingClientRect().top+window.scrollY-64;
    window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
  }
}

function productCard(p,i){
  const img=(Array.isArray(p.images)&&p.images[0])||p.image||'';
  const w=isWished(p.id);
  return `<article class="card" style="--i:${Math.min(i,10)}" onclick="openProduct(${p.id})">
    <div class="card-img">
      ${img?`<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" decoding="async">`:`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`}
      ${p.isNew?'<span class="tag-new">New</span>':''}
      <button class="wish-btn ${w?'on':''}" onclick="event.stopPropagation();toggleWish(${p.id})" aria-label="Wishlist"><i class="fa-${w?'solid':'regular'} fa-heart"></i></button>
    </div>
    <div class="card-body">
      <div class="card-cat">${esc(p.category||'Store')}</div>
      <h3 class="card-name">${esc(p.name)}</h3>
      <div class="card-rating">${p.review_count?`<span class="stars">${stars(p.avg_rating)}</span><span>${Number(p.avg_rating).toFixed(1)} (${p.review_count})</span>`:'<span>No reviews</span>'}</div>
      <div class="card-row">
        <div class="card-price">${money(p.price)}</div>
        ${p.stock>0?`<button class="card-add" onclick="event.stopPropagation();addToCart(${p.id},1)" aria-label="Add to bag"><i class="fa-solid fa-plus"></i></button>`:'<span class="out">Sold out</span>'}
      </div>
    </div>
  </article>`;
}

function loadWish(){try{const a=JSON.parse(localStorage.getItem('luxe_wish')||'[]');S.wish=Array.isArray(a)?a.map(Number):[];}catch{S.wish=[];}}
function saveWish(){try{localStorage.setItem('luxe_wish',JSON.stringify(S.wish));}catch{}updateWishCount();}
function updateWishCount(){const el=$('#wishCount');if(!el)return;const n=S.wish.length;el.textContent=n;el.classList.toggle('show',n>0);}
function isWished(id){return S.wish.includes(Number(id));}
function toggleWish(id){
  id=Number(id);
  if(isWished(id))S.wish=S.wish.filter(x=>x!==id);else S.wish.unshift(id);
  saveWish();updateWishUI();
  toast(isWished(id)?'Added to wishlist':'Removed from wishlist');
}
function toggleWishCurrent(){if(S.current)toggleWish(S.current.id);}
function updateWishUI(){
  renderGrid();
  updateProductWish();
  if($('#wishModal')&&$('#wishModal').classList.contains('show'))renderWishlist();
}
function updateProductWish(){
  const b=$('#pWish');if(!b||!S.current)return;
  const on=isWished(S.current.id);
  b.classList.toggle('on',on);
  b.innerHTML=`<i class="fa-${on?'solid':'regular'} fa-heart"></i>`;
}
function openWishlist(){renderWishlist();showOverlay('#wishModal');}
function closeWishlist(){hideOverlay('#wishModal');}
function renderWishlist(){
  const body=$('#wishBody');if(!body)return;
  const items=S.wish.map(id=>S.products.find(p=>p.id===id)).filter(Boolean);
  if(!items.length){
    body.innerHTML='<div class="empty"><i class="fa-regular fa-heart"></i><br><br>Your wishlist is empty.</div>';
    return;
  }
  body.innerHTML=items.map(p=>{
    const img=(Array.isArray(p.images)&&p.images[0])||p.image||'';
    return `<div class="wish-item">
      <button class="wish-img" onclick="closeWishlist();openProduct(${p.id})">${img?`<img src="${esc(img)}" alt="" decoding="async">`:`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`}</button>
      <div class="wish-info"><div class="wish-name">${esc(p.name)}</div><div class="wish-price">${money(p.price)}</div></div>
      <div class="wish-actions">
        <button class="btn btn-primary btn-sm" onclick="addToCart(${p.id},1)">Add</button>
        <button class="icon-del" onclick="toggleWish(${p.id})" aria-label="Remove"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`;
  }).join('');
}

function loadRecent(){try{const a=JSON.parse(localStorage.getItem('luxe_recent')||'[]');S.recent=Array.isArray(a)?a.map(Number):[];}catch{S.recent=[];}}
function addRecent(id){
  id=Number(id);
  S.recent=[id,...S.recent.filter(x=>x!==id)].slice(0,8);
  try{localStorage.setItem('luxe_recent',JSON.stringify(S.recent));}catch{}
  renderRecent();
}
function renderRecent(){
  const sec=$('#recentSec'),row=$('#recentRow');if(!sec||!row)return;
  const items=S.recent.map(id=>S.products.find(p=>p.id===id)).filter(Boolean);
  if(!items.length){sec.style.display='none';return;}
  sec.style.display='block';
  row.innerHTML=items.map(p=>{
    const img=(Array.isArray(p.images)&&p.images[0])||p.image||'';
    return `<button class="recent-card" onclick="openProduct(${p.id})">
      <div class="recent-img">${img?`<img src="${img}" alt="" loading="lazy" decoding="async">`:`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`}</div>
      <div class="recent-name">${esc(p.name)}</div>
      <div class="recent-price">${money(p.price)}</div>
    </button>`;
  }).join('');
}

function currentImages(p){
  const arr=Array.isArray(p.images)&&p.images.length?p.images:(p.image?[p.image]:[]);
  return arr.filter(x=>typeof x==='string'&&x);
}
function openProduct(id){
  const p=S.products.find(x=>x.id===id);if(!p)return;
  S.current=p;S.gIdx=0;S.pQty=1;S.reviewRating=5;
  addRecent(p.id);
  const main=$('#galleryMain');if(main){main._src=null;main.innerHTML='';}
  renderProductModal();updateProductWish();
  const rv=$('#reviewsBox');if(rv)rv.innerHTML='<div class="rv-loading"><i class="fa-solid fa-circle-notch fa-spin"></i></div>';
  showOverlay('#productModal');
  const sh=$('#productSheet');if(sh)sh.scrollTop=0;
  loadReviews(p.id);
}
function closeProduct(){hideOverlay('#productModal');S.current=null;}

function renderGallery(){
  const p=S.current;if(!p)return;
  const imgs=currentImages(p);
  const main=$('#galleryMain');if(!main)return;
  const src=imgs[S.gIdx]||'';
  if(main._src!==src){
    const first=!main._src;
    main._src=src;
    const apply=()=>{
      if(src){
        main.innerHTML=`<img src="${esc(src)}" alt="${esc(p.name)}" decoding="async">`;
        const im=main.querySelector('img');
        if(im&&!first){
          im.style.opacity='0';im.style.transform='scale(.97)';
          im.style.transition='opacity .35s var(--ease), transform .55s var(--ease)';
          requestAnimationFrame(()=>{im.style.opacity='1';im.style.transform='none';});
        }
      }else{
        main.innerHTML=`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`;
      }
    };
    if(first)apply();
    else if(src){
      const pre=new Image();
      pre.onload=()=>{if(S.current===p&&main._src===src)apply();};
      pre.onerror=()=>{main.innerHTML=`<i class="fa-solid ${esc(p.icon||'fa-box-open')}"></i>`;};
      pre.src=src;
    }else apply();
  }
  const multi=imgs.length>1;
  const prev=$('#galPrev'),next=$('#galNext');
  if(prev)prev.style.display=multi?'grid':'none';
  if(next)next.style.display=multi?'grid':'none';
  const dots=$('#galDots');
  if(dots)dots.innerHTML=multi?imgs.map((_,i)=>`<span class="dot ${i===S.gIdx?'on':''}"></span>`).join(''):'';
  const th=$('#galleryThumbs');
  if(th){
    th.style.display=multi?'flex':'none';
    th.innerHTML=multi?imgs.map((s,i)=>`<button class="thumb ${i===S.gIdx?'on':''}" onclick="setGallery(${i})"><img src="${esc(s)}" alt="" decoding="async"></button>`).join(''):'';
  }
}
function galleryStep(d){
  const p=S.current;if(!p)return;
  const imgs=currentImages(p);
  if(imgs.length<2)return;
  S.gIdx=(S.gIdx+d+imgs.length)%imgs.length;
  renderGallery();
}
function setGallery(i){S.gIdx=i;renderGallery();}

function renderProductModal(){
  const p=S.current;if(!p)return;
  const max=Math.max(1,Number(p.stock)||1);
  if(S.pQty>max)S.pQty=max;
  renderGallery();
  const info=$('#productInfo');if(!info)return;
  const th=Number(S.settings.free_delivery_threshold||100000);
  const ship=isFree()?'Free delivery on all orders':`Free delivery over ${money(th)}`;
  info.innerHTML=`
    <div class="pi-cat">${esc(p.category||'Store')}${p.isNew?'<span class="pill-new">New</span>':''}</div>
    <h2 class="pi-name">${esc(p.name)}</h2>
    <div class="pi-rating">${p.review_count?`<span class="stars">${stars(p.avg_rating)}</span><span>${Number(p.avg_rating).toFixed(1)} · ${p.review_count} review${p.review_count>1?'s':''}</span>`:'<span>No reviews yet</span>'}</div>
    <div class="pi-price">${money(p.price)}</div>
    ${p.description?`<p class="pi-desc">${esc(p.description)}</p>`:''}
    <div class="pi-perks"><span><i class="fa-solid fa-truck-fast"></i> ${esc(ship)}</span><span><i class="fa-solid fa-shield-halved"></i> Secure checkout</span></div>
    <div class="pi-stock ${p.stock>0?'ok':'no'}">${p.stock>0?`In stock — ${p.stock} available`:'Currently unavailable'}</div>
    <div class="pi-buy">
      <div class="qty">
        <button onclick="changeQty(-1)" aria-label="Decrease"><i class="fa-solid fa-minus"></i></button>
        <span id="pQty">${S.pQty}</span>
        <button onclick="changeQty(1)" aria-label="Increase"><i class="fa-solid fa-plus"></i></button>
      </div>
      <button class="btn btn-primary" onclick="addCurrentToCart()" ${p.stock<=0?'disabled':''}><i class="fa-solid fa-bag-shopping"></i> Add to Bag</button>
    </div>`;
}
function changeQty(d){
  const p=S.current;if(!p)return;
  const max=Math.max(1,Number(p.stock)||1);
  S.pQty=Math.min(Math.max(1,S.pQty+d),max);
  const el=$('#pQty');if(el)el.textContent=S.pQty;
}
function addCurrentToCart(){if(S.current)addToCart(S.current.id,S.pQty);}

function shareProduct(){
  const p=S.current;if(!p)return;
  const text=`${p.name} — ${money(p.price)}`;
  if(navigator.share){
    navigator.share({title:p.name,text,url:location.href}).catch(()=>{});
  }else if(navigator.clipboard){
    navigator.clipboard.writeText(text+' — '+location.href).then(()=>toast('Link copied'),()=>toast('Copy failed','err'));
  }else toast('Sharing not supported','err');
}

async function loadReviews(pid){
  try{
    const rs=await api('/api/products/'+pid+'/reviews','GET',null,false);
    if(!S.current||S.current.id!==pid)return;
    renderReviews(rs);
  }catch{
    if(!S.current||S.current.id!==pid)return;
    renderReviews([]);
  }
}
function renderReviews(rs){
  const box=$('#reviewsBox');if(!box)return;
  box.innerHTML=`
    <h3 class="rv-title">Customer reviews${rs.length?' ('+rs.length+')':''}</h3>
    <div class="rv-list">${rs.length?rs.map((r,i)=>(
      `<div class="rv-item" style="animation-delay:${Math.min(i,8)*45}ms">
        <div class="rv-top"><b>${esc(r.customer_name)}</b><span class="stars">${stars(r.rating)}</span></div>
        ${r.comment?`<p>${esc(r.comment)}</p>`:''}
        <div class="rv-date">${new Date(r.created_at).toLocaleDateString()}</div>
      </div>`
    )).join(''):'<p class="rv-empty">No reviews yet. Be the first to review.</p>'}</div>
    <div class="rv-form">
      <h4>Write a review</h4>
      <input id="rv-name" class="inp" placeholder="Your name" value="${esc(S.user&&S.user.name?S.user.name:'')}">
      <div class="rv-stars">${[1,2,3,4,5].map(n=>`<button type="button" class="rstar ${n<=S.reviewRating?'on':''}" onclick="setReviewRating(${n})" aria-label="${n} star">★</button>`).join('')}</div>
      <textarea id="rv-comment" class="inp" placeholder="Your comment (optional)"></textarea>
      <button class="btn btn-primary btn-block" onclick="submitReview(this)">Submit Review</button>
    </div>`;
}
function setReviewRating(n){
  S.reviewRating=n;
  $$('.rstar').forEach((el,i)=>{
    el.classList.toggle('on',i<n);
    if(i===n-1){el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop');}
  });
}
async function submitReview(btn){
  const p=S.current;if(!p)return;
  const name=(($('#rv-name')&&$('#rv-name').value)||'').trim();
  const comment=(($('#rv-comment')&&$('#rv-comment').value)||'').trim();
  if(name.length<2)return toast('Please enter your name','err');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Submitting';
  try{
    await api('/api/products/'+p.id+'/reviews','POST',{customer_name:name,rating:S.reviewRating,comment},false);
    toast('Thanks for your review');
    S.reviewRating=5;
    S.products=await api('/api/products','GET',null,false);
    const np=S.products.find(x=>x.id===p.id);
    if(np)S.current=np;
    renderChips();renderGrid();renderFootCats();renderProductModal();loadReviews(p.id);
  }catch(e){
    toast(e.message,'err');
    btn.disabled=false;btn.textContent='Submit Review';
  }
}

function loadCart(){try{S.cart=JSON.parse(localStorage.getItem('luxe_cart')||'[]');if(!Array.isArray(S.cart))S.cart=[];}catch{S.cart=[];}}
function saveCart(bump=false){localStorage.setItem('luxe_cart',JSON.stringify(S.cart));updateBagBadge(bump);}
function updateBagBadge(bump){
  const el=$('#cartCount');if(!el)return;
  const n=S.cart.reduce((s,c)=>s+Number(c.qty||0),0);
  const prev=Number(el.textContent)||0;
  el.textContent=n;el.classList.toggle('show',n>0);
  if(bump&&n!==prev){el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump');}
}
function addToCart(id,qty=1){
  const p=S.products.find(x=>x.id===id);if(!p)return;
  if(p.stock<=0)return toast('Out of stock','err');
  const it=S.cart.find(c=>c.id===id);
  const cur=it?Number(it.qty):0;
  if(cur+qty>p.stock)return toast('Not enough stock available','err');
  if(it)it.qty=cur+qty;else S.cart.push({id,qty});
  saveCart(true);renderCart();
  toast((p.name||'Item')+' added to bag');
}
function changeCartQty(id,d){
  const it=S.cart.find(c=>c.id===id);if(!it)return;
  const p=S.products.find(x=>x.id===id);
  it.qty=Number(it.qty)+d;
  if(it.qty<=0)S.cart=S.cart.filter(c=>c.id!==id);
  else if(p&&it.qty>p.stock){it.qty=p.stock;toast('Max stock reached','err');}
  saveCart(false);renderCart();
}
function removeFromCart(id){S.cart=S.cart.filter(c=>c.id!==id);saveCart(true);renderCart();}
function cartDetailed(){return S.cart.map(c=>({...c,p:S.products.find(x=>x.id===c.id)})).filter(x=>x.p);}
function cartSubtotal(){return cartDetailed().reduce((s,x)=>s+x.p.price*Number(x.qty),0);}

function openCart(){renderCart();showOverlay('#cartOverlay');}
function closeCart(){hideOverlay('#cartOverlay');}

function renderCart(){
  const body=$('#cartBody'),foot=$('#cartFoot');if(!body||!foot)return;
  const items=cartDetailed();
  if(!items.length){
    body.innerHTML='<div class="empty"><i class="fa-solid fa-bag-shopping"></i><br><br>Your bag is empty.</div>';
    foot.innerHTML='';
    return;
  }
  body.innerHTML=items.map(x=>{
    const img=(Array.isArray(x.p.images)&&x.p.images[0])||x.p.image||'';
    return `<div class="c-item">
      <div class="c-img">${img?`<img src="${esc(img)}" alt="" decoding="async">`:`<i class="fa-solid ${esc(x.p.icon||'fa-box-open')}"></i>`}</div>
      <div class="c-info">
        <div class="c-name">${esc(x.p.name)}</div>
        <div class="c-price">${money(x.p.price)}</div>
        <div class="qty qty-sm">
          <button onclick="changeCartQty(${x.id},-1)"><i class="fa-solid fa-minus"></i></button>
          <span>${x.qty}</span>
          <button onclick="changeCartQty(${x.id},1)"><i class="fa-solid fa-plus"></i></button>
        </div>
      </div>
      <div class="c-right">
        <div class="c-total">${money(x.p.price*Number(x.qty))}</div>
        <button class="c-del" onclick="removeFromCart(${x.id})" aria-label="Remove"><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>`;
  }).join('');

  const sub=cartSubtotal();
  const th=Number(S.settings.free_delivery_threshold||100000);
  let shipHtml='';
  if(isFree()){
    shipHtml=`<div class="ship-progress"><div class="ship-ok"><i class="fa-solid fa-truck-fast"></i> Free delivery included</div></div>`;
  }else if(sub>=th){
    shipHtml=`<div class="ship-progress"><div class="ship-ok"><i class="fa-solid fa-circle-check"></i> You qualify for free delivery</div></div>`;
  }else{
    const rem=Math.max(0,th-sub);
    const pct=Math.min(100,Math.round(sub/th*100));
    shipHtml=`<div class="ship-progress">
      <div class="ship-msg"><span>Add <b>${money(rem)}</b> more for free delivery</span><span>${pct}%</span></div>
      <div class="ship-bar"><span style="width:${pct}%"></span></div>
    </div>`;
  }
  foot.innerHTML=shipHtml+`
    <div class="s-row"><span>Subtotal</span><b>${money(sub)}</b></div>
    <button class="btn btn-primary btn-block" onclick="closeCart();openCheckout()">Checkout</button>`;
}

function clearCoTimer(){if(S.coTimer){clearInterval(S.coTimer);S.coTimer=null;}}
function startCoTimer(until){
  clearCoTimer();
  const el=$('#coTimer');
  if(!el||!until)return;
  const tick=()=>{
    const rem=until-Date.now();
    if(rem<=0){
      el.classList.add('expired');
      el.innerHTML='<i class="fa-regular fa-clock"></i> Session expired — please start again';
      const b=$('#coVerifyBtn')||$('#coPlaceBtn');
      if(b){b.disabled=true;b.textContent='Session expired';}
      clearCoTimer();
      return;
    }
    const m=Math.floor(rem/60000),s=Math.floor((rem%60000)/1000);
    el.classList.remove('expired');
    el.innerHTML=`<i class="fa-regular fa-clock"></i> Session expires in <b>${m}:${String(s).padStart(2,'0')}</b>`;
  };
  tick();
  S.coTimer=setInterval(tick,1000);
}
function openCheckout(){
  if(!S.cart.length)return toast('Your bag is empty','err');
  if(!S.user){S.afterLogin=openCheckout;openAuth('login');return;}
  S.checkout=null;
  renderStep1();
  showOverlay('#checkoutModal');
  const sh=$('#checkoutSheet');if(sh)sh.scrollTop=0;
}
function closeCheckout(){clearCoTimer();hideOverlay('#checkoutModal');S.checkout=null;}

function renderStep(n){
  const titles={1:'Shipping address',2:'Payment',3:'Confirm order',4:'Order confirmed'};
  const t=$('#coTitle');if(t)t.textContent=titles[n]||'Checkout';
  const bar=$('#coBar');if(bar)bar.style.width=(n===1?'33%':n===2?'66%':'100%');
  $$('#checkoutSteps .step').forEach((el,i)=>el.classList.toggle('on',i<n));
}
function animateStep(html){
  const body=$('#checkoutBody');if(!body)return;
  body.innerHTML=`<div class="co-step">${html}</div>`;
  const sh=$('#checkoutSheet');if(sh)sh.scrollTop=0;
}
function payOpt(id,label,sub){
  const on=S.coMethod===id;
  return `<label class="pay-opt ${on?'on':''}" data-m="${id}" onclick="selectPay('${id}')">
    <input type="radio" name="pm" ${on?'checked':''}>
    <span class="pm-name">${esc(label)}</span>
    <span class="pm-sub">${esc(sub||'')}</span>
  </label>`;
}
function selectPay(id){
  S.coMethod=id;
  $$('.pay-opt').forEach(el=>{
    const on=el.dataset.m===id;
    el.classList.toggle('on',on);
    const r=el.querySelector('input');if(r)r.checked=on;
  });
}
function updateSummary(){
  const box=$('#co-summary');if(!box)return;
  const sub=cartSubtotal();
  const area=($('#co-area')&&$('#co-area').value)||'dhaka';
  const code=(($('#co-coupon')&&$('#co-coupon').value)||'').trim().toUpperCase();
  let del=0;
  if(!isFree()){
    const th=Number(S.settings.free_delivery_threshold||100000);
    del=sub>=th?0:(area==='outside'?Number(S.settings.outside_charge||120):Number(S.settings.dhaka_charge||60));
  }
  const cc=String(S.settings.coupon_code||'').toUpperCase();
  const cp=Number(S.settings.coupon_percent||0);
  const disc=(code&&cp>0&&code===cc)?Math.round(sub*cp)/100:0;
  const total=Math.max(1,Math.round((sub-disc+del)*100)/100);
  box.innerHTML=`
    <div class="s-row"><span>Subtotal</span><b>${money(sub)}</b></div>
    ${disc>0?`<div class="s-row disc"><span>Discount (${esc(code)})</span><b>-${money(disc)}</b></div>`:''}
    <div class="s-row"><span>Delivery${isFree()?' (Free mode)':''}</span><b>${del===0?'Free':money(del)}</b></div>
    <div class="s-row total"><span>Total</span><b>${money(total)}</b></div>`;
}
function renderStep1(){
  clearCoTimer();
  renderStep(1);
  const f=S.coForm||{};
  const area=f.area||'dhaka';
  const dh=Number(S.settings.dhaka_charge||60);
  const out=Number(S.settings.outside_charge||120);
  const opt=(v,label,charge)=>`<option value="${v}" ${area===v?'selected':''}>${esc(label)} — ${isFree()?'Free':money(charge)}</option>`;
  animateStep(`
    <label class="field"><span>Full name</span><input id="co-name" class="inp" autocomplete="name" placeholder="Your name" value="${esc(f.name||(S.user&&S.user.name)||'')}"></label>
    <div class="field-row">
      <label class="field"><span>Phone</span><input id="co-phone" class="inp" inputmode="numeric" autocomplete="tel" placeholder="01XXXXXXXXX" value="${esc(f.phone||'')}"></label>
      <label class="field"><span>City / District</span><input id="co-city" class="inp" autocomplete="address-level2" placeholder="Dhaka" value="${esc(f.city||'')}"></label>
    </div>
    <label class="field"><span>Full address</span><input id="co-address" class="inp" autocomplete="street-address" placeholder="House, road, area" value="${esc(f.address||'')}"></label>
    <div class="field-row">
      <label class="field"><span>Delivery area</span><select id="co-area" class="inp" onchange="updateSummary()">${opt('dhaka','Inside Dhaka',dh)}${opt('outside','Outside Dhaka',out)}</select></label>
      <label class="field"><span>Coupon code</span><input id="co-coupon" class="inp" placeholder="Optional" value="${esc(f.coupon||'')}" oninput="updateSummary()"></label>
    </div>
    <h3 class="co-title">Payment</h3>
    <div class="pay-grid">
      ${payOpt('bkash','bKash','Send money')}
      ${payOpt('nagad','Nagad','Send money')}
      ${payOpt('rocket','Rocket','Send money')}
      ${payOpt('cod','Cash on Delivery','Pay when it arrives')}
    </div>
    <div class="sum" id="co-summary"></div>
    <button class="btn btn-primary btn-block" id="coNext" onclick="coStep1(this)">Continue</button>
  `);
  updateSummary();
}
async function coStep1(btn){
  const name=(($('#co-name')&&$('#co-name').value)||'').trim();
  const phone=(($('#co-phone')&&$('#co-phone').value)||'').trim();
  const address=(($('#co-address')&&$('#co-address').value)||'').trim();
  const city=(($('#co-city')&&$('#co-city').value)||'').trim();
  const area=($('#co-area')&&$('#co-area').value)||'dhaka';
  const coupon=(($('#co-coupon')&&$('#co-coupon').value)||'').trim();
  if(name.length<2)return toast('Please enter your name','err');
  if(!/^01[3-9]\d{8}$/.test(phone))return toast('Enter a valid 11-digit phone number','err');
  if(address.length<5)return toast('Please enter your full address','err');
  if(city.length<2)return toast('Please enter your city','err');
  S.coForm={name,phone,address,city,area,coupon};
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Please wait';
  try{
    const r=await api('/api/payment/initiate','POST',{
      cart:S.cart.map(c=>({id:c.id,qty:Number(c.qty)})),
      customer:{name,phone,address,city},
      payment_method:S.coMethod||'bkash',
      delivery_area:area,
      coupon_code:coupon
    });
    S.checkout={intent:r,method:S.coMethod||'bkash'};
    renderStep2();
  }catch(e){
    toast(e.message,'err');
    btn.disabled=false;btn.textContent='Continue';
  }
}
function sumHtml(o){
  const disc=Number(o.discount||0);
  const del=Number(o.delivery_charge||0);
  return `
    <div class="s-row"><span>Subtotal</span><b>${money(o.subtotal)}</b></div>
    ${disc>0?`<div class="s-row disc"><span>Discount${o.coupon_code?` (${esc(o.coupon_code)})`:''}</span><b>-${money(disc)}</b></div>`:''}
    <div class="s-row"><span>Delivery${isFree()?' (Free mode)':''}</span><b>${del===0?'Free':money(del)}</b></div>
    <div class="s-row total"><span>Total</span><b>${money(o.total)}</b></div>`;
}
function renderStep2(){
  renderStep(2);
  const c=S.checkout;if(!c)return;
  const intent=c.intent,method=c.method;
  const num=({bkash:S.settings.bkash_number,nagad:S.settings.nagad_number,rocket:S.settings.rocket_number})[method]||'';
  const label=({bkash:'bKash',nagad:'Nagad',rocket:'Rocket',cod:'Cash on Delivery'})[method]||method;
  let html=`<div class="co-timer" id="coTimer"></div><div class="sum">${sumHtml(intent)}</div>`;
  if(method==='cod'){
    html+=`
      <div class="pay-note"><b>${esc(label)}</b><p>Please keep <b>${money(intent.total)}</b> ready. You will pay when your order arrives.</p></div>
      <button class="btn btn-primary btn-block" id="coVerifyBtn" onclick="coVerify(this)">Confirm order</button>
      <button class="btn btn-ghost btn-block" style="margin-top:10px" onclick="renderStep1()">Back</button>`;
  }else{
    const numClean=String(num||'').replace(/[^0-9+]/g,'');
    html+=`
      <div class="pay-note">
        <b>Send ${money(intent.total)} to ${esc(label)}</b>
        <div class="pay-num-row">
          <span class="pay-num">${esc(num||'Not configured')}</span>
          ${num?`<button class="copy-btn" onclick="copyText(this.dataset.v)" data-v="${esc(numClean)}"><i class="fa-regular fa-copy"></i> Copy</button>`:''}
        </div>
        <p>Use <b>Send Money</b> (Personal). Then enter the Transaction ID and the phone number you sent from.</p>
      </div>
      <div class="field-row">
        <label class="field"><span>Transaction ID</span><input id="co-txn" class="inp" placeholder="e.g. 9AB12CD34E" autocapitalize="characters" autocomplete="off"></label>
        <label class="field"><span>Sender phone</span><input id="co-sender" class="inp" inputmode="numeric" placeholder="01XXXXXXXXX" autocomplete="off"></label>
      </div>
      <button class="btn btn-primary btn-block" id="coVerifyBtn" onclick="coVerify(this)">Verify payment</button>
      <button class="btn btn-ghost btn-block" style="margin-top:10px" onclick="renderStep1()">Back</button>`;
  }
  animateStep(html);
  startCoTimer(intent.expires_at);
}
function copyText(t){
  const text=String(t||'');if(!text)return;
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(()=>toast('Number copied'),()=>toast('Copy failed','err'));
  }else{
    try{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('Number copied');}catch{toast('Copy failed','err');}
  }
}
async function coVerify(btn){
  const c=S.checkout;if(!c)return;
  const {intent,method}=c;
  const payload={intent_id:intent.intent_id,signature:intent.signature};
  if(method==='cod'){
    payload.cod_confirm=true;
  }else{
    const txn=(($('#co-txn')&&$('#co-txn').value)||'').trim().toUpperCase();
    const sp=(($('#co-sender')&&$('#co-sender').value)||'').trim();
    if(!/^[A-Z0-9]{6,20}$/.test(txn))return toast('Enter a valid 6–20 character TrxID','err');
    if(!/^01[3-9]\d{8}$/.test(sp))return toast('Enter a valid sender phone','err');
    payload.txn_id=txn;payload.sender_phone=sp;
  }
  const old=btn.textContent;
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Verifying';
  try{
    const r=await api('/api/payment/verify','POST',payload);
    c.verify=r;
    renderStep3();
  }catch(e){
    toast(e.message,'err');
    btn.disabled=false;btn.textContent=old||'Verify payment';
  }
}
function renderStep3(){
  renderStep(3);
  const c=S.checkout;if(!c||!c.verify)return;
  const label=({bkash:'bKash',nagad:'Nagad',rocket:'Rocket',cod:'Cash on Delivery'})[c.method]||c.method;
  animateStep(`
    <div class="co-timer" id="coTimer"></div>
    <div class="pay-note">
      <b>${esc(label)}</b>
      <p>${esc(c.verify.payment_label||'')}</p>
      <p class="muted-line">Status: ${esc(c.verify.payment_status||'')}</p>
    </div>
    <div class="sum">${sumHtml(c.intent)}</div>
    <button class="btn btn-primary btn-block" id="coPlaceBtn" onclick="coComplete(this)">Place order</button>
    <button class="btn btn-ghost btn-block" style="margin-top:10px" onclick="renderStep1()">Back</button>
  `);
  startCoTimer(c.verify.expires_at);
}
function confetti(){
  const colors=['#0071e3','#34c759','#ff9f0a','#ff3b30','#af52de','#5ac8fa'];
  const wrap=document.createElement('div');wrap.className='confetti-wrap';document.body.appendChild(wrap);
  for(let i=0;i<70;i++){
    const d=document.createElement('i');d.className='confetti';
    d.style.left=(Math.random()*100)+'vw';
    d.style.background=colors[i%colors.length];
    d.style.animationDelay=(Math.random()*.25)+'s';
    d.style.animationDuration=(1.1+Math.random()*.9)+'s';
    wrap.appendChild(d);
  }
  setTimeout(()=>wrap.remove(),2500);
}
async function coComplete(btn){
  const c=S.checkout;if(!c||!c.verify)return;
  if(!c.idem)c.idem='idem_'+Date.now()+'_'+Math.random().toString(36).slice(2,10);
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Placing order';
  try{
    const r=await api('/api/payment/complete','POST',{
      intent_id:c.intent.intent_id,
      confirm_token:c.verify.confirm_token,
      idempotency_key:c.idem
    });
    S.checkout=null;clearCoTimer();
    S.cart=[];saveCart(true);renderCart();
    renderStep(4);
    const statusText=r.receipt&&r.receipt.status==='paid'
      ? 'Payment received.'
      : (r.receipt&&r.receipt.status==='pending_verification'?'We will verify your payment shortly.':'Pay on delivery.');
    animateStep(`
      <div class="success">
        <div class="success-ic"><i class="fa-solid fa-check"></i></div>
        <h3>Order confirmed</h3>
        <p>Thank you${S.user&&S.user.name?', '+esc(S.user.name):''}. Your order <b>#${r.orderId}</b> is placed.</p>
        <p class="ref">Ref: ${esc(r.receipt&&r.receipt.ref||'')}</p>
        <p class="muted-line">${esc(statusText)}</p>
        <div class="success-actions">
          <button class="btn btn-primary btn-block" onclick="closeCheckout();openAccount()">View my orders</button>
          <button class="btn btn-ghost btn-block" onclick="closeCheckout()">Continue shopping</button>
        </div>
      </div>`);
    confetti();
    loadProductsSilent();
  }catch(e){
    toast(e.message,'err');
    btn.disabled=false;btn.textContent='Place order';
  }
}
async function loadProductsSilent(){
  try{S.products=await api('/api/products','GET',null,false);renderChips();renderGrid();renderFootCats();renderRecent();}catch{}
}

function openAuth(mode='login'){
  S.authMode=mode;
  const seg=$('#authSeg');if(seg)seg.classList.toggle('reg',mode==='register');
  const l=$('#segLogin'),r=$('#segReg');
  if(l)l.classList.toggle('on',mode==='login');
  if(r)r.classList.toggle('on',mode==='register');
  const t=$('#authTitle'),sub=$('#authSub');
  if(t)t.textContent=mode==='login'?'Sign in':'Create your account';
  if(sub)sub.textContent=mode==='login'?'Welcome back to LuxeStore.':'Verify your email to get started.';
  renderAuthBody();
  showOverlay('#authModal');
}
function closeAuth(){
  if(S.otpInterval){clearInterval(S.otpInterval);S.otpInterval=null;}
  hideOverlay('#authModal');S.afterLogin=null;
}
function renderAuthBody(){
  const b=$('#authBody');if(!b)return;
  if(S.authMode==='login'){
    b.innerHTML=`
      <label class="field"><span>Email</span><input id="au-email" class="inp" type="email" autocomplete="email" placeholder="you@example.com"></label>
      <label class="field"><span>Password</span><div class="pw-wrap"><input id="au-pass" class="inp" type="password" autocomplete="current-password" placeholder="Password"><button type="button" class="pw-eye" onclick="togglePw('au-pass',this)"><i class="fa-regular fa-eye"></i></button></div></label>
      <button class="btn btn-primary btn-block" onclick="doLogin(this)">Sign in</button>`;
  }else{
    b.innerHTML=`
      <label class="field"><span>Full name</span><input id="au-name" class="inp" autocomplete="name" placeholder="Your name"></label>
      <label class="field"><span>Email</span><input id="au-email" class="inp" type="email" autocomplete="email" placeholder="you@example.com"></label>
      <label class="field"><span>Password</span><div class="pw-wrap"><input id="au-pass" class="inp" type="password" autocomplete="new-password" placeholder="At least 6 characters"><button type="button" class="pw-eye" onclick="togglePw('au-pass',this)"><i class="fa-regular fa-eye"></i></button></div></label>
      <button class="btn btn-primary btn-block" id="auSend" onclick="sendOtp(this)">Send verification code</button>
      <div class="otp-box" id="otpBox">
        <label class="field" style="margin-top:14px"><span>Verification code</span><input id="au-otp" class="inp" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6-digit code"></label>
        <button class="btn btn-primary btn-block" id="auReg" onclick="doRegister(this)">Verify &amp; create account</button>
      </div>`;
    applyOtpCooldown();
  }
}
function togglePw(id,btn){
  const el=$('#'+id);if(!el)return;
  const show=el.type==='password';
  el.type=show?'text':'password';
  btn.innerHTML=show?'<i class="fa-regular fa-eye-slash"></i>':'<i class="fa-regular fa-eye"></i>';
}
function startOtpCooldown(sec){
  S.otpUntil=Date.now()+sec*1000;
  applyOtpCooldown();
}
function applyOtpCooldown(){
  if(S.otpInterval){clearInterval(S.otpInterval);S.otpInterval=null;}
  const btn=$('#auSend');if(!btn)return;
  const tick=()=>{
    const rem=S.otpUntil-Date.now();
    if(rem<=0){
      if(S.otpInterval){clearInterval(S.otpInterval);S.otpInterval=null;}
      btn.disabled=false;btn.textContent='Resend code';
      return;
    }
    btn.disabled=true;btn.textContent='Resend in '+Math.ceil(rem/1000)+'s';
  };
  tick();
  if(S.otpUntil>Date.now())S.otpInterval=setInterval(tick,500);
}
function finishAuth(r){
  S.token=r.token;S.user=r.user;localStorage.setItem('token',r.token);
  renderAccount();
  const cb=S.afterLogin;S.afterLogin=null;
  if(S.otpInterval){clearInterval(S.otpInterval);S.otpInterval=null;}
  hideOverlay('#authModal');
  toast('Welcome, '+(r.user&&r.user.name?r.user.name:''));
  updateChatWho();
  chatFetch(false);
  if(cb)setTimeout(cb,220);
}
async function doLogin(btn){
  const email=(($('#au-email')&&$('#au-email').value)||'').trim();
  const password=($('#au-pass')&&$('#au-pass').value)||'';
  if(!email||!password)return toast('Enter your email and password','err');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Signing in';
  try{
    const r=await api('/api/auth/login','POST',{email,password},false);
    finishAuth(r);
  }catch(e){
    toast(e.message,'err');btn.disabled=false;btn.textContent='Sign in';
  }
}
async function sendOtp(btn){
  const name=(($('#au-name')&&$('#au-name').value)||'').trim();
  const email=(($('#au-email')&&$('#au-email').value)||'').trim();
  const pass=($('#au-pass')&&$('#au-pass').value)||'';
  if(name.length<2)return toast('Please enter your name','err');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return toast('Enter a valid email','err');
  if(pass.length<6)return toast('Password must be 6+ characters','err');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Sending';
  try{
    await api('/api/auth/send-otp','POST',{email},false);
    toast('Code sent to '+email);
    const box=$('#otpBox');if(box)box.classList.add('show');
    ['au-name','au-email','au-pass'].forEach(id=>{const el=$('#'+id);if(el)el.disabled=true;});
    startOtpCooldown(30);
    setTimeout(()=>{const o=$('#au-otp');if(o)o.focus();},420);
  }catch(e){
    toast(e.message,'err');btn.disabled=false;btn.textContent='Send verification code';
  }
}
async function doRegister(btn){
  const name=(($('#au-name')&&$('#au-name').value)||'').trim();
  const email=(($('#au-email')&&$('#au-email').value)||'').trim();
  const pass=($('#au-pass')&&$('#au-pass').value)||'';
  const otp=(($('#au-otp')&&$('#au-otp').value)||'').trim();
  if(!/^\d{6}$/.test(otp))return toast('Enter the 6-digit code','err');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Verifying';
  try{
    const v=await api('/api/auth/verify-otp','POST',{email,otp},false);
    const r=await api('/api/auth/register','POST',{name,email,password:pass,verifyToken:v.verifyToken},false);
    finishAuth(r);
  }catch(e){
    toast(e.message,'err');btn.disabled=false;btn.innerHTML='Verify &amp; create account';
  }
}

function openAccount(){
  if(!S.user){S.afterLogin=openAccount;openAuth('login');return;}
  openOrders();
}
function openOrders(){
  showOverlay('#ordersModal');
  const body=$('#ordersBody');if(!body)return;
  body.innerHTML='<div class="empty"><i class="fa-solid fa-circle-notch fa-spin"></i></div>';
  api('/api/my-orders').then(list=>{
    body.innerHTML=list.length?list.map((o,i)=>orderCard(o,i)).join(''):'<div class="empty"><i class="fa-solid fa-box-open"></i><br><br>No orders yet.</div>';
  }).catch(e=>{body.innerHTML=`<div class="empty">${esc(e.message)}</div>`;});
}
function closeOrders(){hideOverlay('#ordersModal');}
function logout(){
  S.token='';S.user=null;localStorage.removeItem('token');
  renderAccount();closeOrders();toast('Signed out');
  updateChatWho();
  chatFetch(false);
}
function orderCard(o,i){
  return `<div class="o-card" style="--i:${Math.min(i,8)}">
    <div class="o-top"><b>Order #${o.id}</b><span class="o-status ${esc(o.status)}">${esc(o.status)}</span></div>
    <div class="o-meta">${new Date(o.created_at).toLocaleString()} · ${esc(o.payment_label||o.payment_method||'')}</div>
    <div class="o-items">${(o.items||[]).map(it=>`<div class="o-item"><span>${esc(it.name)} × ${it.qty}</span><b>${money(it.price*it.qty)}</b></div>`).join('')}</div>
    <div class="o-total"><span>Total</span><b>${money(o.total)}</b></div>
    ${o.payment_ref?`<div class="o-ref">Ref: ${esc(o.payment_ref)}</div>`:''}
  </div>`;
}

function openTrack(){showOverlay('#trackModal');const tb=$('#trackBody');if(tb)tb.innerHTML='';}
function closeTrack(){hideOverlay('#trackModal');}
async function doTrack(btn){
  const id=(($('#tr-id')&&$('#tr-id').value)||'').trim();
  const phone=(($('#tr-phone')&&$('#tr-phone').value)||'').trim();
  if(!/^\d+$/.test(id))return toast('Enter a valid order number','err');
  if(phone.length<4)return toast('Enter the last 4 digits of your phone','err');
  btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-circle-notch fa-spin"></i> Searching';
  try{
    const o=await api('/api/orders/track/'+encodeURIComponent(id)+'?phone='+encodeURIComponent(phone),'GET',null,false);
    renderTrackResult(o);
  }catch(e){
    const tb=$('#trackBody');if(tb)tb.innerHTML=`<div class="empty">${esc(e.message)}</div>`;
  }
  btn.disabled=false;btn.textContent='Track order';
}
function renderTrackResult(o){
  const tb=$('#trackBody');if(!tb)return;
  tb.innerHTML=`<div class="tr-card">
    <div class="o-top"><b>Order #${o.id}</b><span class="o-status ${esc(o.status)}">${esc(o.status)}</span></div>
    <div class="o-meta">${new Date(o.created_at).toLocaleString()} · ${esc(o.payment_label||o.payment_method||'')}</div>
    <div class="o-items">${(o.items||[]).map(it=>`<div class="o-item"><span>${esc(it.name)} × ${it.qty}</span><b>${money(it.price*it.qty)}</b></div>`).join('')}</div>
    <div class="o-total"><span>Total</span><b>${money(o.total)}</b></div>
    ${(o.timeline&&o.timeline.length)?`<div class="tl">${o.timeline.map((t,i)=>`<div class="tl-row" style="--i:${i}"><span class="tl-dot"></span><div><b>${esc(t.label||t.status)}</b><div class="tl-date">${new Date(t.at).toLocaleString()}</div></div></div>`).join('')}</div>`:''}
  </div>`;
}

function getGuestId(){
  let g='';try{g=localStorage.getItem('luxe_guest')||'';}catch{}
  if(!/^[A-Za-z0-9_-]{8,64}$/.test(g)){
    g='g_'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);
    try{localStorage.setItem('luxe_guest',g);}catch{}
  }
  return g;
}
function timeLabel(d){
  try{return d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});}catch{return '';}
}
function dayLabel(d){
  const now=new Date();
  if(d.toDateString()===now.toDateString())return 'Today';
  const y=new Date(now.getTime()-86400000);
  if(d.toDateString()===y.toDateString())return 'Yesterday';
  try{return d.toLocaleDateString();}catch{return '';}
}
function updateChatBadge(){
  const b=$('#chatBadge');if(!b)return;
  const n=Number(C.unread||0);
  b.textContent=n>9?'9+':String(n);
  b.classList.toggle('show',n>0&&!C.open);
}
function updateChatWho(){
  const w=$('#chatWho');if(!w)return;
  w.style.display=S.user?'none':'flex';
}
async function chatFetch(mark){
  try{
    const gid=getGuestId();
    const r=await api('/api/chat/mine?guest_id='+encodeURIComponent(gid)+(mark?'&mark=1':''),'GET',null,true);
    const msgs=Array.isArray(r.messages)?r.messages:[];
    const last=msgs.length?msgs[msgs.length-1].id:'';
    const changed=(msgs.length!==C.messages.length)||(last!==C.lastId);
    C.messages=msgs;C.lastId=last;
    C.chatId=(r.chat&&r.chat.id)||null;
    C.unread=Number(r.unread_user||0);
    updateChatBadge();
    if(C.open&&changed)renderChat();
    return changed;
  }catch{return false;}
}
function startChatPolling(){
  if(C.pollTimer){clearInterval(C.pollTimer);C.pollTimer=null;}
  C.pollTimer=setInterval(()=>{chatFetch(C.open);},C.open?4000:15000);
}
function openChat(){
  C.open=true;
  showOverlay('#chatModal');
  updateChatBadge();
  updateChatWho();
  renderChat();
  chatFetch(true).then(()=>renderChat());
  const inp=$('#chatInput');if(inp)setTimeout(()=>inp.focus(),320);
  startChatPolling();
}
function closeChat(){
  C.open=false;
  hideOverlay('#chatModal');
  updateChatBadge();
  startChatPolling();
}
function renderChat(){
  const body=$('#chatBody');if(!body)return;
  const msgs=C.messages||[];
  if(!msgs.length){
    body.innerHTML=`<div class="chat-empty"><i class="fa-solid fa-comments"></i>Ask us anything — delivery time, order status, anything.<br>We usually reply within minutes.</div>`;
    return;
  }
  let html='';let lastDay='';
  msgs.forEach(m=>{
    const d=new Date(m.at||Date.now());
    const day=d.toDateString();
    if(day!==lastDay){lastDay=day;html+=`<div class="chat-day">${esc(dayLabel(d))}</div>`;}
    const me=(m.from==='user');
    html+=`<div class="chat-msg ${me?'me':'other'}"><div><div class="chat-bubble">${esc(m.text)}</div><div class="chat-time">${esc(timeLabel(d))}</div></div></div>`;
  });
  body.innerHTML=html;
  body.scrollTop=body.scrollHeight;
}
async function sendChat(e){
  if(e)e.preventDefault();
  if(C.sending)return;
  const inp=$('#chatInput');if(!inp)return;
  const text=inp.value.trim();
  if(!text)return;
  const nameEl=$('#chatName');
  const body={text,guest_id:getGuestId()};
  if(nameEl&&nameEl.offsetParent!==null&&nameEl.value.trim())body.name=nameEl.value.trim();
  inp.value='';
  const temp={id:'tmp_'+Date.now(),from:'user',text,at:new Date().toISOString()};
  C.messages=[...C.messages,temp];
  C.lastId=temp.id;
  renderChat();
  C.sending=true;
  try{
    await api('/api/chat/send','POST',body,true);
    await chatFetch(true);
    renderChat();
  }catch(err){
    toast(err.message||'Message failed','err');
    C.messages=C.messages.filter(m=>m.id!==temp.id);
    renderChat();
    inp.value=text;
  }
  C.sending=false;
}

init();
