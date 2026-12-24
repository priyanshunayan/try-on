const IMG='../assets/002.png';let uid=0
const T={
 A:{n:'Cobalt',ground:'#204bcc',on:'#fffbef',swoosh:'#fff4d8',cta:'#101011',ctaT:'#fff',btn:'#121324',btnT:'#fff',ink:'#121324',mute:'#565a72',tint:'#e6ecff',accent:'#204bcc',pop:'#ffc52e',dot:'#e83322',shadow:'#121324',
  pal:[['Cobalt','#204BCC'],['Cream','#FFF4D8'],['Sunflower','#FFC52E'],['Tomato','#E83322'],['Ink','#121324']]},
 B:{n:'Bottle green',ground:'#0b5a42',on:'#fff6ea',swoosh:'#ffb9cf',cta:'#ffb9cf',ctaT:'#10241c',btn:'#0b5a42',btnT:'#fff',ink:'#10241c',mute:'#4d6159',tint:'#e1f0e9',accent:'#0b5a42',pop:'#ffb9cf',dot:'#ffb9cf',shadow:'#06291e',
  pal:[['Bottle green','#0B5A42'],['Ballet pink','#FFB9CF'],['Cream','#FFF6EA'],['Mint','#E1F0E9'],['Pine ink','#10241C']]},
 C:{n:'Pink',ground:'#f79dbf',on:'#5a0b22',swoosh:'#fff6e6',cta:'#5a0b22',ctaT:'#fff1f5',btn:'#5a0b22',btnT:'#fff1f5',ink:'#2c0b14',mute:'#75505b',tint:'#ffe6ef',accent:'#a3123a',pop:'#ffd84a',dot:'#e5341f',shadow:'#5a0b22',
  pal:[['Pink','#F79DBF'],['Wine','#5A0B22'],['Cream','#FFF6E6'],['Tomato','#E5341F'],['Blush','#FFE6EF']]}
}
const conv=(s,ox,oy)=>s.trim().split(/\s+/).map(p=>{let[a,b]=p.split(',').map(Number);return[a/2+ox,b/2+oy]})
const sh=(p,dx,dy)=>p.map(([a,b])=>[a+dx,b+dy])
const P={}
P.jacketL=conv('475,42 530,88 560,116 594,119 598,170 591,250 566,340 542,385 531,442 480,437 473,468 398,454 398,438 388,440 388,455 350,503 330,496 268,455 280,418 263,395 275,376 312,355 312,290 345,230 370,140 405,96 443,68',1160,120)
P.jacketR=conv('562,76 600,112 660,148 656,195 682,240 713,385 665,414 655,390 672,300 655,220 598,128',1160,120)
P.cream=[...conv('478,437 530,445 548,413 660,416 676,450 680,500 717,548 697,620 762,860',1160,120),[1570,640],[1600,740],[1617,838],[1556,861],[1502,876],...conv('672,1490 640,1270 613,1040 547,838 480,1030 400,1190 262,1499 36,1350 200,1110 293,985 300,930 343,880 358,770 408,700 397,665 404,590 460,495',1160,120)]
P.black=conv('720,455 785,455 805,650 880,860 920,985 960,1120 1066,1342 960,1402 828,1443 820,1300 800,1060 690,842 600,1090 520,1240 433,1434 335,1387 270,1317 400,1120 500,1010 540,850 620,720 690,560',0,120)
P.dress=conv('585,18 680,110 745,195 680,63 760,98 775,150 805,195 800,240 782,270 778,322 820,322 887,378 850,394 882,440 917,585 885,602 890,530 792,385 806,490 830,590 870,740 896,900 922,970 1042,1040 1020,1078 982,1085 982,1115 925,1170 920,1197 875,1217 868,1160 780,1160 775,1237 700,1267 615,1267 610,1294 540,1287 420,1247 435,1160 370,1098 325,1187 260,1187 110,1112 66,1045 95,990 28,895 60,830 26,770 60,690 180,630 300,640 465,585 595,385 597,345 580,345 575,318 525,315 540,245 490,235 462,267 416,225 470,170 520,85',550,140)
P.dressHole=conv('255,630 360,625 352,720 330,760 336,1060 270,1060 112,995 175,850 250,740',550,140)
P.bagR=conv('78,898 98,893 103,876 148,790 167,783 167,803 117,900 197,922 201,790 219,798 219,925 233,950 223,1087 180,1089 21,1012',1160,120)
P.bagC=conv('181,862 200,852 205,833 260,749 270,762 219,850 219,864 296,888 303,872 306,764 320,768 320,895 333,912 323,1047 275,1052 121,985',550,140)
P.flatL=conv('205,1400 250,1480 300,1530 316,1512 352,1514 352,1540 380,1560 376,1574 270,1570 200,1504 158,1467 170,1428',550,140)
P.flatR=conv('850,1501 960,1525 1003,1520 1000,1488 1048,1478 1053,1503 1077,1510 1072,1532 920,1573 848,1577',550,140)
const pts=p=>p.map(a=>a.join()).join(' ')
const poly=p=>`<polygon points="${pts(p)}"/>`
function cut(ps,extra='',filter='',pre=''){let id='c'+uid++,a=ps.flat(),xs=a.map(p=>p[0]),ys=a.map(p=>p[1]),m=4,up=extra.includes('q14')?16:m,x=Math.min(...xs)-m,y=Math.min(...ys)-up,w=Math.max(...xs)-x+m,h=Math.max(...ys)-y+m
 return `<svg class="cut" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true"><defs><clipPath id="${id}">${ps.map(poly).join('')}</clipPath></defs>${pre}<g clip-path="url(#${id})"><image href="${IMG}" width="1659" height="948" ${filter?`style="filter:${filter}"`:''}/></g>${extra}</svg>`}
const handle=(x,y,c)=>`<path d="M${x} ${y}q14 -16 26 2" fill="none" stroke="#17110f" stroke-width="10"/><path d="M${x} ${y}q14 -16 26 2" fill="none" stroke="${c}" stroke-width="5.5"/>`
const tee=()=>{let id='t'+uid++,d='M62 22Q100 46 138 22L176 40 196 92 160 106 152 88Q148 140 156 196Q100 206 44 196Q52 140 48 88L40 106 4 92 24 40Z';return `<svg class="cut" viewBox="0 10 200 200"><clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><path d="${d}" fill="#fbe8cd"/>${Array.from({length:10},(_,i)=>`<path d="M-5 ${44+i*17}Q100 ${54+i*17} 205 ${42+i*17}" stroke="#1d2550" stroke-width="7.5" fill="none"/>`).join('')}<path d="M48 88Q56 60 50 46M152 88Q144 60 150 46M150 120Q140 160 146 196" stroke="#17110f" stroke-width="3" fill="none" opacity=".8"/></g><path d="${d}" fill="none" stroke="#17110f" stroke-width="4.5" stroke-linejoin="round"/><path d="M62 22Q100 58 138 22" fill="none" stroke="#17110f" stroke-width="4"/></svg>`}
const G={
 jacket:()=>cut([P.jacketL,P.jacketR]),
 jacketRed:()=>cut([P.jacketL,P.jacketR],'','hue-rotate(-38deg) saturate(1.15) brightness(.86)'),
 jacketGreen:()=>cut([P.jacketL,P.jacketR],'','hue-rotate(62deg) saturate(.6) brightness(.8)'),
 jacketRose:()=>cut([P.jacketL,P.jacketR],'','hue-rotate(-75deg) saturate(.9) brightness(.95)'),
 cream:()=>cut([P.cream]),black:()=>cut([P.black]),
 dress:()=>{let id='h'+uid++;return cut([P.dress],`<clipPath id="${id}">${poly(P.dressHole)}</clipPath><g clip-path="url(#${id})"><image href="${IMG}" x="-112" y="-20" width="1659" height="948"/></g>`)},
 bagR:()=>cut([P.bagR],handle(1239,515,'#8d1a18')),bagC:()=>cut([P.bagC],handle(683,512,'#f7e3c6')),
 flatsC:()=>cut([P.flatL,P.flatR.map(([a,b])=>[a-190,b-6])].slice(0,1)),
 flatsR:()=>cut([sh(P.flatL,551,0)].slice(0,1)),
 tee
}
// red flats live in look 3 at the same offset
function fig(n,jf='',st=''){let x=[0,553,1105][n],id='f'+uid++;return `<svg class="fig" style="${st}" viewBox="${x} 0 553 948" role="img" aria-label="Illustrated model"><image href="${IMG}" width="1659" height="948"/>${jf?`<clipPath id="${id}">${poly(P.jacketL)}${poly(P.jacketR)}</clipPath><g clip-path="url(#${id})"><image href="${IMG}" width="1659" height="948" style="filter:${jf}"/></g>`:''}</svg>`}
function wipe(a,b){let i=uid++,x=[0,553,1105],p='M-80 560C120 530 330 420 640 380';return `<svg class="fig" style="overflow:visible" viewBox="0 0 553 948"><clipPath id="wa${i}"><path d="${p}V-100H-80Z"/><rect/></clipPath><clipPath id="wb${i}"><path d="${p}V1000H-80Z"/></clipPath>
 <g clip-path="url(#wa${i})"><svg width="553" height="948" viewBox="${x[a]} 0 553 948"><image href="${IMG}" width="1659" height="948"/></svg></g><g clip-path="url(#wb${i})"><svg width="553" height="948" viewBox="${x[b]} 0 553 948"><image href="${IMG}" width="1659" height="948"/></svg></g></svg>`}
const flower=(p,d)=>`<svg viewBox="0 0 100 100" class="fl">${[0,60,120,180,240,300].map(a=>`<ellipse cx="50" cy="25" rx="15" ry="24" fill="${p}" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="13" fill="${d}"/></svg>`
const I={arrow:'M5 12h14m-6-6 6 6-6 6',heart:'M12 20S4 15 4 9a4.2 4.2 0 0 1 8-2 4.2 4.2 0 0 1 8 2c0 6-8 11-8 11Z',shuffle:'M3 7h3c5 0 6 10 12 10h3m-3-3 3 3-3 3M3 17h3c2 0 3-1.500 4-3m4-4c1-1.500 2-3 4-3h3m-3-3 3 3-3 3',plus:'M12 5v14M5 12h14',down:'m6 9 6 6 6-6',x:'M6 6l12 12M18 6 6 18',check:'m5 12 5 5 9-11',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c1-4 4-5 7-5s6 1 7 5',cam:'M4 8h4l2-3h4l2 3h4v11H4Zm8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'}
const ic=(n,s=22)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`
const brush=(w,h,kind)=>`<canvas class="br ${kind}" data-k="${kind}" width="${w*2}" height="${h*2}" style="width:${w}px;height:${h}px"></canvas>`
const brand=t=>`<div class="brand">${flower('var(--on)','var(--dot)')}Swish</div>`
const nav=(on)=>`<nav><button class="${on==0?'on':''}">Today</button><button class="add" aria-label="Add a piece">${ic('plus',26)}</button><button class="${on==1?'on':''}">Closet</button></nav>`
const piece=(g,name,c='',note='')=>`<div class="pc ${c}"><div class="art">${G[g]()}</div>${c.includes('sel')?brush(84,14,'under'):''}<b>${name}</b>${note?`<small>${note}</small>`:''}</div>`
const S={
 landing:()=>`<div class="g full">${brand()}<h1 class="hero">One closet.<br>More looks.</h1><div class="stage" style="top:206px;height:540px">${brush(390,540,'swoosh')}${fig(1)}</div><button class="cta">Try it on me ${ic('arrow')}</button></div>`,
 photo:()=>`<div class="g full"><h2 class="top">First, a photo<br>of you</h2><div class="stage" style="top:150px;height:408px"><div class="frame"><i></i><i></i><i></i><i></i></div>${fig(0,'','height:372px;margin-top:18px')}</div>
  <div class="sheet" style="height:266px"><p class="lead">Face the camera, feet in the frame.</p><button class="main">Choose a photo</button><div class="two"><button class="alt">${ic('cam',20)} Take one</button><button class="alt">Skip for now</button></div><p class="fine">OpenAI processes your photo to dress you in your clothes. You can delete it any time.</p></div></div>`,
 pieces:()=>`<div class="w full"><h2 class="top ink">Now, a few<br>of your clothes</h2><p class="sub">Pick several photos, one piece in each.</p><div class="grid tall">${piece('jacket','Yellow jacket')}${piece('tee','Striped tee')}${piece('cream','Cream jeans')}${piece('black','Black flares')}${piece('bagR','Red bag')}<div class="pc more"><div class="art">${ic('plus',34)}</div><b>Add more</b></div></div><div class="foot"><button class="main">See my first look</button></div></div>`,
 reveal:()=>`<div class="g full"><div class="bar"><button class="pill">For work ${ic('down',18)}</button><button class="rnd" aria-label="Your profile">${ic('user')}</button></div><div class="stage" style="top:84px;height:548px">${wipe(0,2)}${brush(430,170,'wipe')}</div><div class="cap"><h2>Your first look</h2><p>Made from 5 pieces you own</p></div></div>`,
 today:()=>`<div class="g full"><div class="bar"><button class="pill">For work ${ic('down',18)}</button><button class="rnd" aria-label="Save look">${ic('heart')}</button></div><div class="stage" style="top:62px;height:404px">${brush(390,404,'swoosh')}${fig(2)}</div>
  <div class="sheet" style="height:372px"><p class="lead">The yellow jacket lifts the cream jeans. Red flats finish it.</p><div class="rail four">${piece('jacket','Jacket')}${piece('tee','Top')}${piece('cream','Bottom')}${piece('bagR','Bag')}</div><div class="act"><button class="main">Wear this today</button><button class="sq" aria-label="Shuffle">${ic('shuffle',24)}</button></div></div>${nav(0)}</div>`,
 swap:()=>`<div class="g full"><div class="bar"><button class="rnd" aria-label="Close">${ic('x')}</button><button class="pill">Undo</button></div><div class="stage" style="top:58px;height:462px">${brush(390,462,'swoosh')}${fig(2,'hue-rotate(-38deg) saturate(1.15) brightness(.86)')}</div>
  <div class="sheet" style="height:312px"><div class="tabs"><b>Jacket</b><span>Top</span><span>Bottom</span><span>Shoes</span><span>Bag</span></div><div class="rail three">${piece('jacket','Yellow')}${piece('jacketRed','Rust','sel','Best match')}${piece('jacketRose','Rose','wait','Getting ready')}</div><button class="main">Keep this look</button></div></div>`,
 addsheet:()=>`<div class="g full">${S.today().replace('<div class="g full">','<div class="g full dimmed">')}<div class="dim"></div><div class="sheet up"><h3>What are you adding?</h3><button class="big"><span class="art">${G.cream()}</span><span><b>Something I own</b><small>Goes in your closet</small></span></button><button class="big hot"><span class="art">${G.jacketGreen()}</span><span><b>Something I might buy</b><small>See what it goes with first</small></span></button><p class="fine">Use a photo or a screenshot from any shop.</p></div></div>`,
 match:()=>`<div class="g full"><div class="bar"><button class="rnd" aria-label="Close">${ic('x')}</button><span class="flag">Not yours yet</span></div><div class="stage" style="top:72px;height:430px">${brush(390,430,'swoosh')}${fig(2,'hue-rotate(62deg) saturate(.6) brightness(.8)')}</div>
  <div class="sheet" style="height:324px"><h3>4 looks with your closet</h3><p class="lead2">Try this jacket with these first.</p><div class="rail four">${piece('tee','Striped tee')}${piece('cream','Cream jeans')}${piece('black','Black flares')}${piece('bagR','Red bag')}</div><div class="act"><button class="main">Save to wishlist</button><button class="alt">I bought it</button></div></div></div>`,
 closet:()=>`<div class="w full cl"><div class="chead"><h2 class="ink">Closet</h2><button class="rnd t" aria-label="Your profile">${ic('user')}</button></div><div class="seg"><b>Pieces</b><span>Looks</span><span>Wishlist</span></div><div class="grid">${piece('jacket','Yellow jacket')}${piece('dress','Wrap dress')}${piece('cream','Cream jeans')}${piece('tee','Striped tee')}${piece('flatsR','Red flats')}${piece('black','Black flares')}${piece('bagR','Red bag')}${piece('flatsC','Cream flats','wash','In the wash')}${piece('jacketRose','Rose jacket','wait','Getting ready')}</div>${nav(1)}</div>`
}
const phone=(s)=>`<div class="phone">${S[s]()}</div>`
const vars=t=>Object.entries(t).filter(([k,v])=>typeof v=='string'&&k!='n').map(([k,v])=>`--${k}:${v}`).join(';')
const desk=()=>`<div class="desk g"><div class="brand">${flower('var(--on)','var(--dot)')}Swish</div><h1><span>One closet.</span><span>More looks.</span></h1><div class="dstage">${brush(1240,707,'dswoosh')}${fig(0)}</div><button class="cta">Try it on me ${ic('arrow')}</button></div>`
function paint(){document.querySelectorAll('canvas').forEach(c=>{const k=c.dataset.k,cs=getComputedStyle(c),col=cs.getPropertyValue('--swoosh').trim(),shd=cs.getPropertyValue('--shadow').trim(),acc=cs.getPropertyValue('--accent').trim(),x=c.getContext('2d');let s=113;const L=()=>(s=Math.imul(1664525,s)+1013904223>>>0)/4294967296;x.lineCap='round'
 const W=c.width,H=c.height
 if(k=='swoosh'||k=='dswoosh'){const sc=H/948,w=k=='swoosh'?Math.min(318,W/2/sc*.86):516,dy=k=='swoosh'?0:150;x.translate(W/2,0);x.scale(sc,sc);x.save();x.translate(0,dy);x.strokeStyle=col
  for(let i=0;i<191;i++){let P=(L()-.5)*2,U=L()*9,z=L()*5;x.globalAlpha=L()*.48+.3;x.lineWidth=.6+1.9*L();x.beginPath();x.moveTo(-w-58+U*6,682+P*15+z);x.bezierCurveTo(-w-20+U,566+P*57,-30,513+P*31,w*.64,326+P*14);x.bezierCurveTo(w*1.12+U,204+P*5,w*.96,137+P*22,w*.23+U*7+L()*34,245+P*19+z);x.stroke()}
  x.restore();x.strokeStyle=shd;for(let i=0;i<58;i++){let P=930+L()*11;x.globalAlpha=L()*.48+.1;x.lineWidth=L()*1.75;x.beginPath();x.moveTo(-274+L()*154,P);x.quadraticCurveTo(-20,P-5*L(),193+L()*107,926+L()*11);x.stroke()}}
 else if(k=='wipe'){x.strokeStyle=col;x.scale(W/860,H/230);for(let i=0;i<220;i++){let P=(L()-.5)*2,U=L()*39,z=L()*5;x.globalAlpha=L()*.58+.34;x.lineWidth=.8+3*L();x.beginPath();x.moveTo(U*2,196+16*P);x.bezierCurveTo(270,170+P*42+z,460,73+P*34+z,850-U*2,33+8*P);x.stroke()}}
 else{x.strokeStyle=acc;for(let i=0;i<46;i++){let P=(L()-.5)*2;x.globalAlpha=L()*.6+.3;x.lineWidth=.8+2*L();x.beginPath();x.moveTo(6+L()*20,H*.6+P*6);x.quadraticCurveTo(W/2,H*.35+P*6,W-6-L()*26,H*.5+P*5);x.stroke()}}})}
