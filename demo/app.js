/* A configuração do Supabase fica no arquivo config.js, ao lado deste. */
const CFG = window.FINANCAS_CONFIG || {};
const SUPABASE_URL = String(CFG.url||"").trim().replace(/\/rest\/v1\/?$/,"").replace(/\/+$/,"");
const SUPABASE_KEY = String(CFG.key||"").trim();

(function(){
"use strict";

// ---------- utilidades ----------
function el(tag, props, ...kids){
  const e=document.createElement(tag); props=props||{};
  for(const k in props){ const v=props[k]; if(v==null||v===false) continue;
    if(k==="class") e.className=v;
    else if(k==="text") e.textContent=v;
    else if(k.slice(0,2)==="on") e.addEventListener(k.slice(2),v);
    else if(k==="checked"||k==="value"||k==="open") e[k]=v;
    else e.setAttribute(k, v===true?"":v);
  }
  kids.flat(Infinity).forEach(c=>{ if(c==null||c===false) return; e.append(c instanceof Node?c:document.createTextNode(String(c))); });
  return e;
}
const BRL=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
const num=v=>{ const n=Number(v); return isFinite(n)?n:0; };
const fmt=v=>BRL.format(Math.round(num(v)*100)/100);
const fmtCurto=v=>{ v=num(v); return Math.abs(v)>=1000? "R$ "+(v/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})+" mil" : "R$ "+Math.round(v); };
const str=v=>typeof v==="string"?v:(v==null?"":String(v));
function parseValor(s){ s=str(s).replace(/R\$|\s/g,""); if(!s) return NaN; if(s.indexOf(",")>=0) s=s.replace(/\./g,"").replace(",","."); return Number(s); }
const ym=(y,m)=>y+"-"+String(m).padStart(2,"0");
const isYM=s=>typeof s==="string" && /^\d{4}-\d{2}$/.test(s);
function addM(s,n){ const p=s.split("-").map(Number); const t=p[0]*12+(p[1]-1)+n; return ym(Math.floor(t/12), t%12+1); }
function diffM(a,b){ const x=a.split("-").map(Number), y=b.split("-").map(Number); return (y[0]*12+y[1])-(x[0]*12+x[1]); }
function nomeMes(s,o){ const p=s.split("-").map(Number); return new Intl.DateTimeFormat("pt-BR",o||{month:"long",year:"numeric"}).format(new Date(p[0],p[1]-1,1)); }
const curtoMes=s=>nomeMes(s,{month:"short",year:"2-digit"}).replace(".","").replace(" de ","/");
const hojeD=new Date(); const MES_ATUAL=ym(hojeD.getFullYear(),hojeD.getMonth()+1);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function hojeISO(){ const d=new Date(); return ym(d.getFullYear(),d.getMonth()+1)+"-"+String(d.getDate()).padStart(2,"0"); }
let toastT;
function toast(msg){ const t=document.getElementById("toast"); t.textContent=msg; t.classList.add("on"); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("on"),2800); }
function setStatus(msg){ document.getElementById("status").textContent=msg||""; }
function cssVar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
function mostra(id){ ["telaLogin","telaApp","telaAviso"].forEach(t=>document.getElementById(t).hidden=(t!==id)); }

// ---------- categorias ----------
const CATS=["Moradia","Contas da casa","Mercado","Saúde","Farmácia e higiene","Filhos","Pets","Transporte","Vestuário","Lazer e assinaturas","Casa e utilidades","Outros"];
const CORES={"Moradia":"#3B6FB6","Contas da casa":"#4FA3C7","Mercado":"#5AA469","Saúde":"#D0574E","Farmácia e higiene":"#DB86AE","Filhos":"#E3A33B","Pets":"#8C6BC8","Transporte":"#6B7F92","Vestuário":"#C77D4A","Lazer e assinaturas":"#2F9C95","Casa e utilidades":"#A8A240","Outros":"#9AA5B1","Fatura sem detalhe":"#C4CCD4"};
const EXTRA=["#7E57C2","#26A69A","#EF6C00","#5C6BC0","#AB47BC","#8D6E63","#00897B","#C0CA33","#F06292","#546E7A"];
const SEM_DETALHE="Fatura sem detalhe";
const corValida=c=>/^#[0-9a-fA-F]{6}$/.test(str(c));
function corHash(n){ let h=0; for(const c of n) h=(h*31+c.charCodeAt(0))>>>0; return EXTRA[h%EXTRA.length]; }
// Lista de categorias: a salva no banco (ou a padrão) + qualquer categoria em uso que não esteja nela
function listaCategorias(){
  const cfg=S.config&&S.config.categorias; let base;
  if(cfg&&Array.isArray(cfg.lista)) base=cfg.lista.filter(c=>c&&str(c.nome).trim()).map(c=>({nome:str(c.nome).trim(),cor:corValida(c.cor)?c.cor:null,limite:num(c.limite)>0?num(c.limite):null}));
  else base=CATS.map(n=>({nome:n,cor:CORES[n]}));
  const nomes=new Set(base.map(c=>c.nome));
  ["fixas","compras","gastos"].forEach(col=>Object.values(S[col]).forEach(x=>{ const n=str(x.categoria).trim(); if(n&&!nomes.has(n)){ nomes.add(n); base.push({nome:n,cor:null}); } }));
  todasLinhasDet().forEach(l=>{ const n=str(l.c).trim(); if(n&&!nomes.has(n)){ nomes.add(n); base.push({nome:n,cor:null}); } });
  return base;
}
// Mapa sem protótipo: chaves digitadas pelo usuário ("constructor", "__proto__") não colidem com o JavaScript
const mapaVazio=()=>Object.create(null);
const temChave=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function corCat(n){
  if(n===SEM_DETALHE) return CORES[SEM_DETALHE];
  const c=listaCategorias().find(x=>x.nome===n);
  if(c&&c.cor) return c.cor;
  return temChave(CORES,n)?CORES[n]:corHash(n);
}
function proximaCor(lista){ const usadas=new Set(lista.map(c=>c.cor)); return EXTRA.concat(Object.values(CORES)).find(c=>!usadas.has(c))||EXTRA[0]; }
function usoCategoria(nome){ let n=0; ["fixas","compras","gastos"].forEach(col=>Object.values(S[col]).forEach(x=>{ if(str(x.categoria).trim()===nome) n++; })); todasLinhasDet().forEach(l=>{ if(str(l.c).trim()===nome) n++; }); return n; }
// Categorias mais usadas, para os atalhos da tela de detalhar
function catsMaisUsadas(qtd){
  const cont=mapaVazio();
  const conta=c=>{ c=str(c).trim(); if(c&&c!==SEM_DETALHE) cont[c]=(cont[c]||0)+1; };
  ["fixas","compras","gastos"].forEach(col=>Object.values(S[col]).forEach(x=>conta(x.categoria)));
  todasLinhasDet().forEach(l=>{ cont[str(l.c).trim()]=(cont[str(l.c).trim()]||0)+2; });
  const ordem=listaCategorias().map(c=>c.nome);
  return ordem.slice().sort((a,b)=>(cont[b]||0)-(cont[a]||0)||ordem.indexOf(a)-ordem.indexOf(b)).slice(0,qtd);
}
const nomeCat=c=>str(c).trim()||"Outros";

// ---------- estado ----------
const COLS=["entradas","fixas","cartoes","compras","gastos","meses","config","assinaturas"];
let S={}; COLS.forEach(c=>S[c]=mapaVazio());
// Detalhes das faturas (compras à vista com categoria): um registro por cartão e mês,
// carregado só para os meses em uso, para o app não baixar o histórico inteiro.
let DET={}; const DET_OK=new Set(), DET_BUSCA=new Set();
const detDe=(m,cid)=>(DET[m]&&DET[m][cid])||null;
const linhasDe=(m,cid)=>{ const d=detDe(m,cid); return d&&Array.isArray(d.linhas)?d.linhas.filter(l=>l&&num(l.v)>0):[]; };
function todasLinhasDet(){ const r=[]; Object.values(DET).forEach(pm=>Object.values(pm||{}).forEach(d=>{ if(d&&Array.isArray(d.linhas)) d.linhas.forEach(l=>{ if(l) r.push(l); }); })); return r; }
let mes=MES_ATUAL, aba="mes", abertos={}, graficos=[], sb=null, usuario=null, canal=null, iniciado=false, dadosCarregados=false;
try{ const sa=localStorage.getItem("fin-aba"); if(sa) aba=sa; }catch(e){}

const M=m=>S.meses[m]||{};
function sub(o,k){ const x=o&&o[k]; return (x&&typeof x==="object")?x:{}; }
function override(m,g,id){ const v=sub(M(m),g)[id]; return (v==null||v==="")?null:num(v); }
const pago=(m,id)=>sub(M(m),"pagos")[id]===true;
function ativo(it,m){ const ini=isYM(it.inicio)?it.inicio:"0000-01"; if(m<ini) return false; if(isYM(it.fim)&&m>it.fim) return false; return true; }
const ordena=(a,b)=>(num(a.dia)||99)-(num(b.dia)||99) || str(a.nome).localeCompare(str(b.nome),"pt-BR");
const lista=col=>Object.keys(S[col]).map(id=>Object.assign({},S[col][id],{id}));
// ----- vencimentos -----
function hojeZero(){ const d=new Date(); d.setHours(0,0,0,0); return d; }
function dataVenc(m,dia){ if(!num(dia)) return null; const p=m.split("-").map(Number); const ult=new Date(p[0],p[1],0).getDate(); return new Date(p[0],p[1]-1,Math.min(num(dia),ult)); }
// Primeiro mês com dados de verdade; antes dele o histórico é incompleto e não gera alerta.
function mesInicial(){
  let min=null; const t=m=>{ if(isYM(m)&&(!min||m<min)) min=m; };
  Object.values(S.fixas).forEach(f=>t(f.inicio));
  Object.values(S.entradas).forEach(e=>t(e.recorrente?e.inicio:e.mes));
  Object.values(S.gastos).forEach(g=>t(g.mes));
  return min||MES_ATUAL;
}
function alertaAtivo(m){ return m>=mesInicial() && m>=addM(MES_ATUAL,-1) && m<=addM(MES_ATUAL,1); }
function situacao(m,item){
  if(!alertaAtivo(m)||item.pago||!(item.valorMes>0)) return null;
  const v=dataVenc(m,item.dia); if(!v) return null;
  const d=Math.round((v-hojeZero())/86400000);
  const quando=v.toLocaleDateString("pt-BR",{day:"numeric",month:"short"}).replace(".","");
  if(d<0) return {tipo:"late",dias:d,badge:"vencida",texto:"venceu em "+quando};
  if(d<=3) return {tipo:"soon",dias:d,badge:d===0?"vence hoje":d===1?"vence amanhã":"em "+d+" dias",texto:d===0?"vence hoje":d===1?"vence amanhã":"vence em "+d+" dias ("+quando+")"};
  return null;
}
function renderAlertas(){
  const box=document.getElementById("alertas"); box.replaceChildren();
  const lista={late:[],soon:[]};
  [addM(MES_ATUAL,-1),MES_ATUAL,addM(MES_ATUAL,1)].forEach(m=>{
    if(!alertaAtivo(m)) return; const r=calcula(m);
    [].concat(r.fixas.map(x=>["fixa",x]),r.cartoes.map(x=>["cartao",x])).forEach(([tipo,x])=>{
      const s=situacao(m,x); if(s) lista[s.tipo].push({m,tipo,x,s});
    });
  });
  const bloco=(chave,titulo)=>{
    const l=lista[chave].sort((a,b)=>a.s.dias-b.s.dias); if(!l.length) return;
    box.append(el("div",{class:"alertbox"+(chave==="soon"?" soon":"")},
      el("strong",{text:titulo}),
      l.map(a=>el("button",{type:"button",onclick:()=>{ mes=a.m; aba="mes"; render(); }},
        el("span",{},str(a.x.nome),el("span",{class:"q",text:a.s.texto})),
        el("span",{class:"num",text:fmt(a.x.valorMes)})))));
  };
  bloco("late",lista.late.length===1?"1 conta vencida e não paga":lista.late.length+" contas vencidas e não pagas");
  bloco("soon",lista.soon.length===1?"1 conta vence nos próximos dias":lista.soon.length+" contas vencem nos próximos dias");
  // limites por categoria, só no mês atual
  const lims=porCategoria(MES_ATUAL).map(c=>({c,lim:c.cat===SEM_DETALHE?null:limiteDe(c.cat)})).filter(x=>x.lim&&x.c.total>=x.lim*0.8)
    .sort((a,b)=>b.c.total/b.lim-a.c.total/a.lim);
  if(lims.length){
    const estourou=lims.some(x=>x.c.total>x.lim);
    box.append(el("div",{class:"alertbox"+(estourou?"":" soon")},
      el("strong",{text:lims.length===1?"1 categoria perto ou acima do limite":lims.length+" categorias perto ou acima do limite"}),
      lims.map(x=>el("button",{type:"button",onclick:()=>{ mes=MES_ATUAL; aba="categorias"; render(); }},
        el("span",{},x.c.cat,el("span",{class:"q",text:Math.round(x.c.total/x.lim*100)+"% do limite de "+fmt(x.lim)})),
        el("span",{class:"num",text:fmt(x.c.total)})))));
  }
  avisoBackup(box);
}
// ----- lembrete de backup -----
const DIAS_BACKUP=30;
function avisoBackup(box){
  if(!iniciado||!dadosCarregados) return;
  const temDados=["entradas","fixas","cartoes","compras","gastos"].some(c=>Object.keys(S[c]).length);
  if(!temDados) return;
  const b=S.config&&S.config.backup, em=b&&!isNaN(Date.parse(b.em))?new Date(b.em):null;
  const dias=em?Math.floor((Date.now()-em.getTime())/86400000):null;
  if(em&&dias<DIAS_BACKUP) return;
  try{ const ad=Number(localStorage.getItem("fin-backup-adiado")); if(ad&&Date.now()-ad<7*86400000) return; }catch(e){}
  box.append(el("div",{class:"alertbox soon"},
    el("strong",{text:em?"Último backup baixado há "+dias+" dias":"Nenhum backup baixado ainda"}),
    el("p",{class:"q",style:"margin:2px 0 6px",text:"Baixe uma cópia e guarde fora do app, por exemplo no OneDrive."+(em&&b.por?" O último foi baixado por "+str(b.por)+".":"")}),
    el("div",{style:"display:flex;gap:14px;flex-wrap:wrap"},
      el("button",{type:"button",class:"edit-fatura",style:"width:auto",onclick:()=>document.getElementById("btnBackup").click()},"Baixar agora"),
      el("button",{type:"button",class:"edit-fatura",style:"width:auto;color:var(--muted)",onclick:()=>{ try{ localStorage.setItem("fin-backup-adiado",String(Date.now())); }catch(e){} render(); }},"Lembrar em 7 dias"))));
}
// Em qual fatura (mês do vencimento) cai a 1ª parcela de uma compra feita em dataISO
function mesPrimeiraFatura(cartao,dataISO){
  const m0=dataISO.slice(0,7), dia=Number(dataISO.slice(8,10));
  const fech=num(cartao&&cartao.fechamento), venc=num(cartao&&cartao.dia);
  if(!fech) return m0;
  let m=dia>=fech?addM(m0,1):m0;        // mês em que a fatura fecha
  if(venc&&venc<=fech) m=addM(m,1);     // vencimento cai no mês seguinte ao fechamento
  return m;
}
function parcelaNo(c,m){ if(!isYM(c.inicio)) return 0; const n=diffM(c.inicio,m)+1; return (n>=1&&n<=Math.max(1,num(c.parcelas)))?n:0; }

const ehDinheiro=p=>p&&p.forma==="dinheiro";
// Assinaturas no cartão: guardam o histórico de preço, para um aumento não mudar os meses passados
function precoEm(a,m){
  const ps=(Array.isArray(a.precos)?a.precos:[]).filter(x=>x&&isYM(x.desde)&&x.desde<=m).sort((x,y)=>x.desde<y.desde?-1:1);
  return ps.length?num(ps[ps.length-1].v):0;
}
function assinAtivas(m,cid){
  return lista("assinaturas").filter(a=>a.cartao===cid&&ativo(a,m)).map(a=>Object.assign(a,{valorMes:precoEm(a,m)})).filter(a=>a.valorMes>0)
    .sort((a,b)=>str(a.nome).localeCompare(str(b.nome),"pt-BR"));
}
function calcula(m){
  const entradas=lista("entradas").filter(e=>e.recorrente?ativo(e,m):e.mes===m).map(e=>{ const ov=e.recorrente?override(m,"valores",e.id):null; e.valorMes=ov!=null?ov:num(e.valor); e.temOv=ov!=null; return e; })
    .sort((a,b)=>(b.recorrente?1:0)-(a.recorrente?1:0) || str(a.nome).localeCompare(str(b.nome),"pt-BR"));
  const compras=lista("compras");
  // Parcelas pagas em dinheiro entram nas contas fixas enquanto durarem
  const parcDinheiro=compras.filter(p=>ehDinheiro(p)&&parcelaNo(p,m)>0).map(p=>({id:p.id,nome:p.nome,dia:p.dia,categoria:p.categoria,
    valorMes:num(p.valor),pago:pago(m,p.id),isParcela:true,n:parcelaNo(p,m),compra:p}));
  const fixas=lista("fixas").filter(f=>ativo(f,m)).map(f=>{ const ov=override(m,"valores",f.id); f.valorMes=ov!=null?ov:num(f.valor); f.temOv=ov!=null; f.pago=pago(m,f.id); return f; })
    .concat(parcDinheiro).sort(ordena);
  const cartoes=lista("cartoes").map(c=>{
    const ps=compras.filter(p=>!ehDinheiro(p)&&p.cartao===c.id&&parcelaNo(p,m)>0).map(p=>{p.n=parcelaNo(p,m);return p;}).sort((a,b)=>num(b.valor)-num(a.valor));
    const soma=ps.reduce((s,p)=>s+num(p.valor),0); const ov=override(m,"faturas",c.id);
    const linhas=linhasDe(m,c.id), dv=linhas.reduce((s,l)=>s+num(l.v),0);
    const ass=assinAtivas(m,c.id), da=ass.reduce((s,a)=>s+a.valorMes,0), total=soma+dv+da;
    const valorMes=ov!=null?ov:total;
    Object.assign(c,{parcelasMes:ps,somaParcelas:soma,linhasDet:linhas,detalhado:dv,assinMes:ass,somaAssin:da,somaTotal:total,det:detDe(m,c.id),
      semDetalhe:Math.max(0,Math.round((valorMes-total)*100)/100),temOv:ov!=null,valorMes,pago:pago(m,c.id)}); return c;
  }).sort(ordena);
  const gastos=lista("gastos").filter(g=>g.mes===m).map(g=>{ g.valorMes=num(g.valor); g.pago=true; return g; })
    .sort((a,b)=>str(a.data).localeCompare(str(b.data))||str(a.nome).localeCompare(str(b.nome),"pt-BR"));
  const soma=a=>a.reduce((s,x)=>s+x.valorMes,0);
  const saidas=[].concat(fixas,cartoes,gastos);
  const tIn=soma(entradas), tOut=soma(saidas);
  return {entradas,fixas,cartoes,gastos,tIn,tOut,tPaid:soma(saidas.filter(x=>x.pago)),sobra:tIn-tOut,tFix:soma(fixas),tCar:soma(cartoes),tGas:soma(gastos)};
}

function porCategoria(m){
  const r=calcula(m), mapa=mapaVazio();
  function soma(cat,valor,item){ if(!(valor>0)) return; cat=nomeCat(cat); (mapa[cat]=mapa[cat]||{total:0,itens:[]}); mapa[cat].total+=valor; mapa[cat].itens.push(item); }
  r.fixas.forEach(f=>soma(f.categoria,f.valorMes,f.isParcela
    ?{nome:str(f.nome)+" "+f.n+"/"+num(f.compra.parcelas),valor:f.valorMes,origem:"Parcela em dinheiro",abre:()=>abrirForm("compra",f.compra)}
    :{nome:f.nome,valor:f.valorMes,origem:"Conta fixa",abre:()=>abrirForm("fixa",f)}));
  r.cartoes.forEach(c=>{
    c.parcelasMes.forEach(p=>soma(p.categoria,num(p.valor),{nome:str(p.nome)+(num(p.parcelas)>1?" "+p.n+"/"+num(p.parcelas):""),valor:num(p.valor),origem:str(c.nome),abre:()=>abrirForm("compra",p)}));
    c.assinMes.forEach(a=>soma(a.categoria,a.valorMes,{nome:str(a.nome),valor:a.valorMes,origem:str(c.nome)+", assinatura",abre:()=>abrirForm("assinatura",a)}));
    c.linhasDet.forEach(l=>soma(l.c,num(l.v),{nome:str(l.d)||"(total da categoria)",valor:num(l.v),origem:str(c.nome)+", à vista",abre:()=>abrirDetalhar(c.id,m)}));
    if(c.semDetalhe>0.004) soma(SEM_DETALHE,c.semDetalhe,{nome:str(c.nome),valor:c.semDetalhe,origem:"Toque para detalhar",abre:()=>abrirDetalhar(c.id,m)});
  });
  r.gastos.forEach(g=>soma(g.categoria,g.valorMes,{nome:g.nome,valor:g.valorMes,origem:"Gasto avulso",abre:()=>abrirForm("gasto",g)}));
  return Object.keys(mapa).map(k=>({cat:k,total:mapa[k].total,itens:mapa[k].itens.sort((a,b)=>b.valor-a.valor)})).sort((a,b)=>b.total-a.total);
}

// ---------- dados (Supabase) ----------
async function carregaTudo(){
  const passo=1000; let de=0, todos=[];
  for(;;){
    const {data,error}=await sb.from("registros").select("colecao,id,dados").neq("colecao","detalhes").order("colecao").order("id").range(de,de+passo-1);
    if(error) throw error;
    todos=todos.concat(data||[]); if(!data||data.length<passo) break; de+=passo;
  }
  const novo={}; COLS.forEach(c=>novo[c]=mapaVazio());
  todos.forEach(r=>{ if(novo[r.colecao]&&r.dados&&typeof r.dados==="object") novo[r.colecao][r.id]=r.dados; });
  S=novo; dadosCarregados=true; render();
}
let recargaT=null;
function agendaRecarga(){ clearTimeout(recargaT); recargaT=setTimeout(()=>{
  carregaTudo().then(()=>DET_OK.size?buscaDetalhes([...DET_OK]).then(()=>{ render(); if(detAberto) desenhaDetalhar(); }):null)
    .catch(e=>setStatus("Não foi possível atualizar os dados: "+str(e.message))); },600); }
async function buscaDetalhes(meses){
  meses=[...new Set(meses)].filter(isYM); if(!meses.length) return;
  const {data,error}=await sb.from("registros").select("colecao,id,dados").eq("colecao","detalhes").in("dados->>mes",meses);
  if(error) throw error;
  meses.forEach(m=>{ DET[m]=mapaVazio(); DET_OK.add(m); });
  (data||[]).forEach(r=>{ const d=r.dados; if(d&&isYM(d.mes)&&d.cartao&&meses.includes(d.mes)) DET[d.mes][d.cartao]=d; });
}
async function buscaTodosDetalhes(){
  const {data,error}=await sb.from("registros").select("colecao,id,dados").eq("colecao","detalhes");
  if(error) throw error;
  (data||[]).forEach(r=>{ const d=r.dados; if(d&&isYM(d.mes)&&d.cartao){ (DET[d.mes]=DET[d.mes]||mapaVazio())[d.cartao]=d; } });
  return data||[];
}
function garanteDetalhes(meses){
  const falta=[...new Set(meses)].filter(m=>isYM(m)&&!DET_OK.has(m)&&!DET_BUSCA.has(m));
  if(!falta.length||!sb) return;
  falta.forEach(m=>DET_BUSCA.add(m));
  buscaDetalhes(falta).then(()=>{ falta.forEach(m=>DET_BUSCA.delete(m)); render(); if(detAberto) desenhaDetalhar(); })
    .catch(e=>{ falta.forEach(m=>DET_BUSCA.delete(m)); setStatus("Não foi possível carregar os detalhes das faturas: "+str(e.message)); });
}
async function salvaDet(cid,m,linhas){
  const id=cid+"__"+m;
  const nova=linhas.length?{cartao:cid,mes:m,linhas,atualizado:carimbo()}:null;
  DET[m]=DET[m]||mapaVazio(); if(nova) DET[m][cid]=nova; else delete DET[m][cid];
  render(); if(detAberto) desenhaDetalhar();
  const {error}=nova
    ? await sb.from("registros").upsert({colecao:"detalhes",id,dados:nova,atualizado_em:new Date().toISOString()})
    : await sb.from("registros").delete().eq("colecao","detalhes").eq("id",id);
  if(error){ falhou(error); return false; } return true;
}
function falhou(err){ toast("Não deu para salvar: "+str(err&&err.message||"erro desconhecido")); agendaRecarga(); }
// ----- última atualização -----
const COM_CARIMBO=["entradas","fixas","cartoes","compras","gastos","assinaturas"];
const quem=()=>str(usuario&&usuario.email).split("@")[0];
const carimbo=()=>({em:new Date().toISOString(),por:quem()});
const carimboOk=x=>x&&typeof x==="object"&&!isNaN(Date.parse(x.em));
function maisRecente(lista){ let r=null; lista.forEach(x=>{ if(carimboOk(x.c)&&(!r||x.c.em>r.em)) r=Object.assign({},x.c,{oque:x.oque||""}); }); return r; }
function quando(iso){
  const d=new Date(iso), h=new Date(), ontem=new Date(); ontem.setDate(h.getDate()-1);
  const hora=d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const mesmoDia=(a,b)=>a.toDateString()===b.toDateString();
  if(mesmoDia(d,h)) return "hoje às "+hora;
  if(mesmoDia(d,ontem)) return "ontem às "+hora;
  return d.toLocaleDateString("pt-BR",{day:"numeric",month:"short",year:d.getFullYear()===h.getFullYear()?undefined:"numeric"}).replace(".","")+" às "+hora;
}
function textoAtualizacao(at){
  if(!at) return "Última atualização: sem registro";
  return "Última atualização: "+quando(at.em)+(at.por?", por "+at.por:"")+(at.oque?" ("+at.oque+")":"");
}
const atuMes=(m,id)=>sub(M(m),"atualizados")[id];

async function salva(col,id,dados){
  if(COM_CARIMBO.includes(col)) dados=Object.assign({},dados,{atualizado:carimbo()});
  S[col][id]=dados; render();
  const {error}=await sb.from("registros").upsert({colecao:col,id,dados,atualizado_em:new Date().toISOString()});
  if(error){ falhou(error); return false; } return true;
}
async function apaga(col,id){
  delete S[col][id]; render();
  const {error}=await sb.from("registros").delete().eq("colecao",col).eq("id",id);
  if(error) falhou(error);
}
async function mudaMes(m,patch){
  const novo=JSON.parse(JSON.stringify(S.meses[m]||{}));
  Object.keys(patch).forEach(g=>{ novo[g]=Object.assign({},novo[g]||{}); Object.keys(patch[g]).forEach(k=>{ const v=patch[g][k]; if(v==null) delete novo[g][k]; else novo[g][k]=v; }); });
  ["valores","faturas"].forEach(g=>{ if(patch[g]){ novo.atualizados=Object.assign({},novo.atualizados||{}); Object.keys(patch[g]).forEach(k=>{ novo.atualizados[k]=carimbo(); }); } });
  return salva("meses",m,novo);
}
function marcaPago(id,v){ mudaMes(mes,{pagos:{[id]:v?true:null}}); }

// ---------- render ----------
function render(){
  if(document.getElementById("telaApp").hidden) return;
  { const precisa=[addM(MES_ATUAL,-1),MES_ATUAL,addM(MES_ATUAL,1),mes];
    if(aba==="categorias") for(let i=1;i<=6;i++) precisa.push(addM(mes,-i));
    if(aba==="projecao") for(let i=1;i<12;i++) precisa.push(addM(mes,i));
    garanteDetalhes(precisa); }
  document.getElementById("mesTitulo").textContent=nomeMes(mes);
  document.getElementById("hoje").hidden=(mes===MES_ATUAL);
  const r=calcula(mes);
  const so=document.getElementById("sobra"); so.textContent=fmt(r.sobra); so.className="sobra num "+(r.sobra<0?"neg":"pos");
  document.getElementById("sobraLbl").textContent=r.sobra<0?"Falta no mês":"Sobra do mês";
  document.getElementById("stIn").textContent=fmt(r.tIn);
  document.getElementById("stOut").textContent=fmt(r.tOut);
  document.getElementById("stPaid").textContent=fmt(r.tPaid);
  document.getElementById("stDue").textContent=fmt(r.tOut-r.tPaid);
  document.querySelectorAll(".tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===aba)));
  // sugestões de categoria
  graficos.forEach(g=>{ try{g.destroy()}catch(e){} }); graficos=[];
  const ae=document.activeElement, focoBusca=ae&&ae.id==="buscaP"?[ae.selectionStart,ae.selectionEnd]:null;
  const v=document.getElementById("view"); v.replaceChildren();
  const depois=[];
  if(aba==="parcelas") v.append(viewParcelas());
  else if(aba==="projecao") v.append(viewProjecao());
  else if(aba==="categorias") v.append(viewCategorias(depois));
  else v.append(viewMes(r));
  depois.forEach(f=>f());
  if(focoBusca){ const b=document.getElementById("buscaP"); if(b){ b.focus(); try{ b.setSelectionRange(focoBusca[0],focoBusca[1]); }catch(e){} } }
  renderAlertas();
}

function caixa(titulo,total,tipo,...conteudo){
  return el("section",{class:"box"},
    el("header",{}, el("h2",{text:titulo}), total!=null?el("span",{class:"tot num",text:fmt(total)}):null,
      tipo?el("button",{class:"add",type:"button",onclick:()=>abrirForm(tipo)},"+ Adicionar"):null),
    conteudo);
}
function valBtn(valor,abre,nome,cls){
  return el("button",{class:(cls||"val")+" num",type:"button",onclick:ev=>{ev.preventDefault();ev.stopPropagation();abre();},"aria-label":"Editar "+str(nome)+", "+fmt(valor)},fmt(valor));
}
function infoLinhas(info,at){
  const t=(info||[]).filter(Boolean);
  return [t.length?el("p",{class:"info",text:t.join(", ")}):null, el("p",{class:"info atu",text:textoAtualizacao(at)})];
}
// Linha que abre e fecha: fechada mostra só nome, etiquetas e valor; aberta mostra detalhes e última atualização
function linha(o){
  const d=el("details",{class:"card",open:!!abertos[o.key]});
  d.addEventListener("toggle",()=>{abertos[o.key]=d.open});
  d.append(
    el("summary",{}, el("div",{class:"row"+(o.pago?" paid":"")+(o.alerta?" "+o.alerta.tipo:"")},
      o.check?el("input",{type:"checkbox",class:"check","aria-label":"Marcar "+o.nome+" como pago",checked:!!o.pago,onclick:ev=>ev.stopPropagation(),onchange:ev=>o.check(ev.target.checked)}):null,
      el("span",{class:"main"},
        el("span",{class:"name"},o.nome,o.tag?el("span",{class:"tag",text:o.tag}):null,o.alerta?el("span",{class:"badge "+o.alerta.tipo,text:o.alerta.badge}):null)),
      valBtn(o.valor,o.onclick,o.nome),
      el("span",{class:"chev","aria-hidden":"true",text:"▸"}))),
    el("div",{class:"idet"+(o.check?"":" sem-check")},
      infoLinhas(o.info,o.atualizacao),
      el("button",{class:"edit-fatura",type:"button",onclick:o.onclick},"Editar")));
  return d;
}

function viewMes(r){
  const colA=el("div",{class:"stack"}), colB=el("div",{class:"stack"});
  colA.append(caixa("Entradas",r.tIn,"entrada", r.entradas.length? r.entradas.map(e=>linha({key:"e:"+e.id,nome:str(e.nome)||"Sem nome",valor:e.valorMes,tag:e.recorrente?null:"avulsa",
      info:[str(e.pessoa),e.recorrente?"repete todo mês":"só neste mês",e.temOv?"valor ajustado neste mês":""],
      atualizacao:maisRecente([{c:e.atualizado},{c:atuMes(mes,e.id),oque:"valor deste mês"}]),
      onclick:()=>abrirForm("entrada",e)}))
    : el("p",{class:"empty",text:"Nenhuma entrada neste mês. Cadastre salários e outras entradas."})));
  colA.append(caixa("Contas fixas",r.tFix,"fixa", r.fixas.length? r.fixas.map(f=>linha({key:"f:"+f.id,nome:str(f.nome)||"Sem nome",valor:f.valorMes,pago:f.pago,alerta:situacao(mes,f),check:v=>marcaPago(f.id,v),
      tag:f.isParcela?f.n+"/"+num(f.compra.parcelas):null,
      info:[f.isParcela?"parcela em dinheiro":"",f.dia?"vence dia "+num(f.dia):"",str(f.categoria),f.temOv?"valor deste mês":""],
      atualizacao:f.isParcela?maisRecente([{c:f.compra.atualizado}]):maisRecente([{c:f.atualizado},{c:atuMes(mes,f.id),oque:"valor deste mês"}]),
      onclick:f.isParcela?()=>abrirForm("compra",f.compra):()=>abrirForm("fixa",f)}))
    : el("p",{class:"empty",text:"Cadastre contas que se repetem todo mês, como energia, água e plano de saúde."})));
  colB.append(caixa("Cartões",r.tCar,"cartao", r.cartoes.length? r.cartoes.map(c=>{
    const al=situacao(mes,c);
    const d=el("details",{class:"card",open:!!abertos[c.id]});
    d.addEventListener("toggle",()=>{abertos[c.id]=d.open});
    d.append(
      el("summary",{}, el("div",{class:"row"+(c.pago?" paid":"")+(al?" "+al.tipo:"")},
        el("input",{type:"checkbox",class:"check","aria-label":"Marcar fatura "+c.nome+" como paga",checked:c.pago,onclick:ev=>ev.stopPropagation(),onchange:ev=>marcaPago(c.id,ev.target.checked)}),
        el("span",{class:"main"},
          el("span",{class:"name"},str(c.nome)||"Cartão",al?el("span",{class:"badge "+al.tipo,text:al.badge}):null)),
        valBtn(c.valorMes,()=>abrirForm("cartao",c),"fatura "+str(c.nome)),
        el("span",{class:"chev","aria-hidden":"true",text:"▸"}))),
      el("div",{class:"plist"},
        el("div",{style:"padding-bottom:6px"},infoLinhas([c.fechamento?"fecha dia "+num(c.fechamento):"",c.dia?"vence dia "+num(c.dia):"",c.temOv?"fatura informada":"fatura pela soma dos lançamentos"],
          maisRecente([{c:c.atualizado,oque:"dados do cartão"},{c:atuMes(mes,c.id),oque:"fatura informada"},
            {c:c.det&&c.det.atualizado,oque:"detalhe da fatura"}]
            .concat(c.parcelasMes.map(p=>({c:p.atualizado,oque:str(p.nome)})),c.assinMes.map(a=>({c:a.atualizado,oque:str(a.nome)})))))),
        progressoFatura(c),
        el("button",{class:"btn-det",type:"button",onclick:()=>abrirDetalhar(c.id,mes)},"Detalhar fatura"),
        c.parcelasMes.length?el("p",{class:"mini",text:"Compras cadastradas"}):null,
        c.parcelasMes.map(p=>el("div",{class:"prow"},
          el("button",{type:"button",onclick:()=>abrirForm("compra",p)},str(p.nome),num(p.parcelas)>1?el("span",{class:"x num",text:p.n+"/"+num(p.parcelas)}):null),
          valBtn(p.valor,()=>abrirForm("compra",p),p.nome,"pv"))),
        c.assinMes.length?el("p",{class:"mini",text:"Assinaturas"}):null,
        c.assinMes.map(a=>el("div",{class:"prow"},
          el("button",{type:"button",onclick:()=>abrirForm("assinatura",a)},str(a.nome)),
          valBtn(a.valorMes,()=>abrirForm("assinatura",a),a.nome,"pv"))),
        c.linhasDet.length?el("p",{class:"mini",text:"À vista, detalhado"}):null,
        c.linhasDet.length?el("div",{class:"prow"},
          el("button",{type:"button",onclick:()=>abrirDetalhar(c.id,mes)},c.linhasDet.length+(c.linhasDet.length===1?" lançamento":" lançamentos")),
          valBtn(c.detalhado,()=>abrirDetalhar(c.id,mes),"detalhes de "+str(c.nome),"pv")):null,
        el("div",{style:"display:flex;gap:14px;flex-wrap:wrap"},
          el("button",{class:"edit-fatura",type:"button",onclick:()=>abrirForm("compra",null,{cartao:c.id})},"+ Compra parcelada"),
          el("button",{class:"edit-fatura",type:"button",onclick:()=>abrirForm("assinatura",null,{cartao:c.id})},"+ Assinatura"),
          el("button",{class:"edit-fatura",type:"button",onclick:()=>abrirForm("cartao",c)},"Editar cartão ou fatura"))));
    return d;
  }) : el("p",{class:"empty",text:"Cadastre seus cartões. A fatura soma sozinha as compras e parcelas do mês."})));
  colB.append(caixa("Gastos avulsos",r.tGas,"gasto", r.gastos.length? r.gastos.map(g=>linha({key:"g:"+g.id,nome:str(g.nome)||"Gasto",valor:g.valorMes,
      info:[/^\d{4}-\d{2}-\d{2}$/.test(str(g.data))?new Date(g.data+"T12:00").toLocaleDateString("pt-BR"):"",str(g.categoria)],
      atualizacao:maisRecente([{c:g.atualizado}]),onclick:()=>abrirForm("gasto",g)}))
    : el("p",{class:"empty",text:"Gastos do dia a dia pagos no dinheiro, Pix ou débito."})));
  return el("div",{class:"grid"},colA,colB);
}

function viewCategorias(depois){
  const cats=porCategoria(mes), ant=porCategoria(addM(mes,-1));
  const antMap=mapaVazio(); ant.forEach(c=>antMap[c.cat]=c.total);
  const total=cats.reduce((s,c)=>s+c.total,0);
  const wrap=el("div",{class:"stack"});
  const box=caixa("Gastos por categoria em "+nomeMes(mes,{month:"long"}),total,null);
  box.querySelector("header").append(el("button",{class:"add",type:"button",onclick:abrirCategorias},"Gerenciar"));
  if(!cats.length){ box.append(el("p",{class:"empty",text:"Nenhum gasto neste mês ainda."})); wrap.append(box); }
  else{
    const canvas=el("canvas",{"aria-label":"Gráfico de rosca dos gastos por categoria",role:"img"});
    const donut=el("div",{class:"donut"},canvas,el("div",{class:"center"},el("span",{text:"Total"}),el("strong",{class:"num",text:fmt(total)})));
    const listaEl=el("div",{class:"catlist"});
    cats.forEach(c=>{
      const pct=total?c.total/total*100:0, a=antMap[c.cat]||0, dif=c.total-a;
      const lim=c.cat===SEM_DETALHE?null:limiteDe(c.cat), pl=lim?c.total/lim*100:0, est=lim?(pl>=100?"over":pl>=80?"warn":""):"";
      let comp="";
      if(a>0&&Math.abs(dif)>=0.01) comp=(dif>0?"+":"−")+fmt(Math.abs(dif))+" que "+nomeMes(addM(mes,-1),{month:"short"}).replace(".","");
      else if(!a) comp="novo neste mês";
      const det=el("details",{},
        el("summary",{}, el("div",{class:"crow"},
          el("span",{class:"dot",style:"background:"+corCat(c.cat)}),
          el("span",{class:"n",text:c.cat}),
          el("span",{class:"v num",text:fmt(c.total)}),
          el("span",{class:"chev","aria-hidden":"true",text:"▸"}),
          el("span",{class:"pbar"+(lim?" lim "+est:"")},el("i",{style:"width:"+(lim?Math.min(100,pl):pct).toFixed(1)+"%;background:"+(est==="over"?"var(--neg)":est==="warn"?"var(--warn)":corCat(c.cat))})),
          el("span",{class:"meta"},lim
            ?el("span",{class:"num lim-t "+est,text:Math.round(pl)+"% do limite de "+fmt(lim)})
            :el("span",{class:"num",text:pct.toLocaleString("pt-BR",{maximumFractionDigits:1})+"% do mês"}),
            el("span",{class:"num "+(a>0?(dif>0.004?"up":(dif<-0.004?"down":"")):""),text:comp})))),
        el("div",{class:"citems"}, c.itens.map(i=>el("div",{class:"prow"},
          el("button",{type:"button",onclick:i.abre},str(i.nome),el("span",{class:"o",text:i.origem})),
          valBtn(i.valor,i.abre,i.nome,"pv")))));
      listaEl.append(det);
    });
    box.append(el("div",{class:"catwrap"},donut,listaEl));
    if(cats.some(c=>c.cat===SEM_DETALHE)) box.append(el("p",{class:"note",text:"“Fatura sem detalhe” é a parte da fatura informada que ainda não tem categoria. Abra a linha e toque num cartão para detalhar."}));
    wrap.append(box);
    depois.push(()=>{
      if(!window.Chart){ donut.replaceChildren(el("p",{class:"note",text:"Não foi possível carregar os gráficos. Verifique a internet."})); return; }
      graficos.push(new Chart(canvas,{type:"doughnut",
        data:{labels:cats.map(c=>c.cat),datasets:[{data:cats.map(c=>Math.round(c.total*100)/100),backgroundColor:cats.map(c=>corCat(c.cat)),borderColor:cssVar("--surface"),borderWidth:2}]},
        options:{cutout:"64%",responsive:true,maintainAspectRatio:true,animation:{duration:400},plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>" "+ctx.label+": "+fmt(ctx.parsed)}}}}}));
    });
  }
  // Barras dos últimos 6 meses
  const meses=[]; for(let i=5;i>=0;i--) meses.push(addM(mes,-i));
  const porMes=meses.map(m=>porCategoria(m));
  const totaisCat=mapaVazio(); porMes.forEach(l=>l.forEach(c=>totaisCat[c.cat]=(totaisCat[c.cat]||0)+c.total));
  const ordem=Object.keys(totaisCat).sort((a,b)=>totaisCat[b]-totaisCat[a]);
  const box2=caixa("Últimos 6 meses por categoria",null,null);
  if(!ordem.length){ box2.append(el("p",{class:"empty",text:"Sem gastos nesse período."})); }
  else{
    const cv=el("canvas",{"aria-label":"Gráfico de barras empilhadas dos gastos por categoria nos últimos seis meses",role:"img"});
    box2.append(el("div",{class:"chartbox"},cv));
    box2.append(el("p",{class:"note",text:"Toque numa categoria da legenda para esconder ou mostrar. Meses futuros mostram só o que já está cadastrado."}));
    depois.push(()=>{
      if(!window.Chart) return;
      const txt=cssVar("--muted"), grid=cssVar("--line");
      graficos.push(new Chart(cv,{type:"bar",
        data:{labels:meses.map(curtoMes),datasets:ordem.map(cat=>({label:cat,backgroundColor:corCat(cat),borderRadius:2,
          data:porMes.map(l=>{ const x=l.find(c=>c.cat===cat); return x?Math.round(x.total*100)/100:0; })}))},
        options:{responsive:true,maintainAspectRatio:false,animation:{duration:400},
          scales:{x:{stacked:true,grid:{display:false},ticks:{color:txt}},y:{stacked:true,grid:{color:grid},ticks:{color:txt,callback:v=>fmtCurto(v)}}},
          plugins:{legend:{position:"bottom",labels:{color:txt,boxWidth:10,boxHeight:10,padding:10}},
            tooltip:{mode:"index",intersect:false,filter:i=>i.parsed.y>0,callbacks:{label:ctx=>" "+ctx.dataset.label+": "+fmt(ctx.parsed.y),footer:items=>"Total: "+fmt(items.reduce((s,i)=>s+i.parsed.y,0))}}},
          onClick:(ev,els)=>{ if(els.length){ mes=meses[els[0].index]; render(); } }}}));
    });
  }
  wrap.append(box2);
  return wrap;
}

// ----- aba Parcelas -----
let buscaP="", fechadosP={};
try{ fechadosP=JSON.parse(localStorage.getItem("fin-parc-fechados")||"{}")||{}; }catch(e){ fechadosP={}; }
function salvaFechados(){ try{ localStorage.setItem("fin-parc-fechados",JSON.stringify(fechadosP)); }catch(e){} }
const normal=t=>str(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
function viewParcelas(){
  const ativas=lista("compras").filter(p=>parcelaNo(p,mes)>0&&(num(p.parcelas)>1||ehDinheiro(p)));
  const totalMes=ativas.reduce((s,p)=>s+num(p.valor),0);
  const restante=ativas.reduce((s,p)=>s+num(p.valor)*(num(p.parcelas)-parcelaNo(p,mes)+1),0);
  const box=caixa("Parcelas em "+nomeMes(mes,{month:"long"}),totalMes,"compra");
  box.append(el("p",{class:"note",text:"Ainda faltam "+fmt(restante)+" contando a parcela deste mês. Toque numa compra para editar."}));
  if(!ativas.length){ box.append(el("p",{class:"empty",text:"Nenhuma parcela neste mês."})); return box; }

  // grupos: cada cartão + dinheiro
  const grupos=lista("cartoes").sort(ordena).map(c=>({id:c.id,nome:str(c.nome)||"Cartão",tipo:"Cartão",itens:ativas.filter(p=>!ehDinheiro(p)&&p.cartao===c.id)}))
    .concat([{id:"__dinheiro",nome:"Dinheiro, Pix ou boleto",tipo:"Fora do cartão",itens:ativas.filter(ehDinheiro)}])
    .filter(g=>g.itens.length);
  grupos.forEach(g=>g.itens.sort((a,b)=>(num(a.parcelas)-parcelaNo(a,mes))-(num(b.parcelas)-parcelaNo(b,mes))));

  // barra de ferramentas
  const busca=el("input",{type:"search",id:"buscaP",class:"busca",placeholder:"Buscar por nome, categoria ou cartão",value:buscaP,autocomplete:"off","aria-label":"Buscar parcelas"});
  const contador=el("span",{class:"contador"});
  const todos=aberto=>{ grupos.forEach(g=>{ if(aberto) delete fechadosP[g.id]; else fechadosP[g.id]=1; }); salvaFechados();
    detalhes.forEach(d=>{ d.el.open=aberto; }); };
  box.append(el("div",{class:"ptools"},busca,
    el("div",{class:"ptools-acoes"},contador,
      el("button",{type:"button",class:"linkbtn",onclick:()=>todos(true)},"Expandir todos"),
      el("button",{type:"button",class:"linkbtn",onclick:()=>todos(false)},"Recolher todos"))));

  const detalhes=[];
  const vazio=el("p",{class:"empty",text:"Nenhuma parcela encontrada.",hidden:true});
  grupos.forEach(g=>{
    const total=g.itens.reduce((s,p)=>s+num(p.valor),0);
    const linhas=g.itens.map(p=>{ const n=parcelaNo(p,mes), tot=num(p.parcelas), fim=addM(p.inicio,tot-1);
      const linha=el("div",{class:"row"},
        el("button",{class:"main",type:"button",onclick:()=>abrirForm("compra",p)},
          el("span",{class:"name"},str(p.nome),el("span",{class:"tag num",text:n+"/"+tot})),
          el("span",{class:"sub",text:[n===tot?"última parcela":"termina em "+curtoMes(fim),ehDinheiro(p)&&p.dia?"vence dia "+num(p.dia):"",str(p.categoria)].filter(Boolean).join(", ")}),
          el("span",{class:"bar"},el("i",{style:"width:"+Math.round(n/tot*100)+"%"}))),
        valBtn(p.valor,()=>abrirForm("compra",p),p.nome));
      linha.dataset.busca=normal([p.nome,p.categoria,g.nome,g.tipo].join(" "));
      return linha;
    });
    const qtd=el("span",{class:"pg-qtd",text:g.itens.length+(g.itens.length===1?" parcela":" parcelas")});
    const d=el("details",{class:"pgrp",open:!fechadosP[g.id]},
      el("summary",{},
        el("span",{class:"chev","aria-hidden":"true",text:"▸"}),
        el("span",{class:"pg-tit"},el("span",{class:"pg-nome",text:g.nome}),qtd),
        el("span",{class:"pg-tot num",text:fmt(total)})),
      el("div",{class:"pg-itens"},linhas));
    d.addEventListener("toggle",()=>{ if(filtrando) return; if(d.open) delete fechadosP[g.id]; else fechadosP[g.id]=1; salvaFechados(); });
    detalhes.push({el:d,linhas,qtd,total:g.itens.length,id:g.id});
    box.append(d);
  });
  box.append(vazio);

  let filtrando=false;
  function filtra(){
    buscaP=busca.value; const q=normal(buscaP.trim()); let achou=0;
    filtrando=true;
    detalhes.forEach(d=>{
      let vis=0; d.linhas.forEach(l=>{ const ok=!q||l.dataset.busca.includes(q); l.hidden=!ok; if(ok) vis++; });
      d.el.hidden=q&&!vis;
      d.qtd.textContent=q?(vis+" de "+d.total):(d.total+(d.total===1?" parcela":" parcelas"));
      if(q&&vis) d.el.open=true;
      else if(!q) d.el.open=!fechadosP[d.id];
      achou+=vis;
    });
    setTimeout(()=>{ filtrando=false; },0);
    vazio.hidden=!(q&&!achou);
    contador.textContent=q?(achou===1?"1 encontrada":achou+" encontradas"):"";
  }
  busca.addEventListener("input",filtra);
  if(buscaP) filtra();
  return box;
}

function viewProjecao(){
  const dados=[]; for(let i=0;i<12;i++){ const m=addM(mes,i); dados.push({m,r:calcula(m)}); }
  const max=Math.max(1,...dados.map(d=>Math.max(d.r.tIn,d.r.tOut)));
  const box=caixa("Próximos 12 meses",null,null);
  box.append(el("div",{class:"legend"},el("span",{},el("i",{style:"background:var(--bar-in)"}),"Entradas"),el("span",{},el("i",{style:"background:var(--bar-out)"}),"Saídas")));
  const p=el("div",{class:"proj"});
  dados.forEach(d=>p.append(el("div",{class:"prj"},
    el("button",{class:"m",type:"button",title:"Abrir este mês",onclick:()=>{mes=d.m;aba="mes";render();window.scrollTo(0,0);}},curtoMes(d.m)),
    el("div",{class:"bars"},
      el("div",{class:"b bi",style:"width:"+(d.r.tIn/max*100).toFixed(1)+"%",title:"Entradas "+fmt(d.r.tIn)}),
      el("div",{class:"b bo",style:"width:"+(d.r.tOut/max*100).toFixed(1)+"%",title:"Saídas "+fmt(d.r.tOut)})),
    el("div",{class:"s num "+(d.r.sobra<0?"neg":"pos"),text:fmt(d.r.sobra)}))));
  box.append(p);
  box.append(el("p",{class:"note",text:"A projeção usa só o que está cadastrado: entradas e contas fixas no valor padrão e as parcelas que ainda faltam. Faturas futuras mostram apenas parcelas, então devem subir conforme novas compras forem lançadas."}));
  return box;
}

// ---------- formulários ----------
const dlg=document.getElementById("dlg"), frm=document.getElementById("frm");
// Ignora partes vazias (null/false) ao montar as telas do formulário
{ const rc=frm.replaceChildren.bind(frm); frm.replaceChildren=(...k)=>rc(...k.flat(Infinity).filter(x=>x!=null&&x!==false)); }
const campo=(rot,attrs)=>el("label",{class:"f"},rot,el("input",attrs));
const valorTxt=v=>(v==null||v==="")?"":num(v).toFixed(2).replace(".",",");

function abrirForm(tipo,item,pre){
  item=item||null; pre=pre||{};
  const novo=!item, it=item||{};
  const titulos={entrada:"entrada",fixa:"conta fixa",cartao:"cartão",compra:"compra parcelada",gasto:"gasto avulso",assinatura:"assinatura"};
  frm.replaceChildren(el("h2",{text:(novo?"Nova ":"Editar ")+titulos[tipo]}));
  const f={};
  const reg=(nome,node)=>{ f[nome]=node.querySelector("input,select")||node; return node; };
  const mesNome=nomeMes(mes,{month:"long"});
  const catCampo=()=>{
    const cats=listaCategorias().map(c=>c.nome), atual=str(it.categoria).trim();
    const sel=el("select",{name:"categoriaSel"},
      el("option",{value:"",text:"Sem categoria"}),
      cats.map(c=>el("option",{value:c,text:c})),
      el("option",{value:"__nova",text:"+ Nova categoria…"}));
    sel.value=atual;
    const inp=el("input",{name:"categoriaNova",placeholder:"Ex.: Academia",autocomplete:"off"});
    const novaLbl=el("label",{class:"f"},"Nome da nova categoria",inp); novaLbl.hidden=true;
    sel.addEventListener("change",()=>{ novaLbl.hidden=sel.value!=="__nova"; if(!novaLbl.hidden) inp.focus(); });
    f.categoria={get value(){ return sel.value==="__nova"?inp.value:sel.value; }};
    return el("div",{style:"display:grid;gap:12px"},el("label",{class:"f"},"Categoria",sel),novaLbl);
  };

  frm.append(reg("nome",campo("Nome",{name:"nome",required:true,value:str(it.nome),autocomplete:"off",placeholder:{entrada:"Salário",fixa:"Energia",cartao:"Cartão C6",compra:"Notebook",gasto:"Estacionamento",assinatura:"Netflix"}[tipo]})));

  if(tipo==="entrada"){
    frm.append(el("div",{class:"two"},
      reg("valor",campo("Valor",{name:"valor",inputmode:"decimal",required:true,value:valorTxt(it.valor),placeholder:"0,00"})),
      reg("pessoa",campo("De quem",{name:"pessoa",value:str(it.pessoa),placeholder:"Opcional"}))));
    frm.append(reg("recorrente",el("label",{class:"inline"},el("input",{type:"checkbox",name:"recorrente",checked:novo?true:!!it.recorrente}),"Repete todo mês")));
    if(!novo&&it.recorrente){
      frm.append(reg("ov",campo("Valor só em "+mesNome,{name:"ov",inputmode:"decimal",value:valorTxt(override(mes,"valores",it.id)),placeholder:"Igual ao valor padrão"})));
      frm.append(reg("fim",campo("Último mês (opcional)",{type:"month",name:"fim",value:isYM(it.fim)?it.fim:""})));
    }
  }
  if(tipo==="fixa"){
    frm.append(el("div",{class:"two"},
      reg("valor",campo(novo?"Valor":"Valor padrão",{name:"valor",inputmode:"decimal",value:valorTxt(it.valor),placeholder:"0,00"})),
      reg("dia",campo("Dia do vencimento",{name:"dia",type:"number",min:"1",max:"31",value:it.dia?String(num(it.dia)):""}))));
    frm.append(catCampo());
    if(!novo){
      frm.append(reg("ov",campo("Valor só em "+mesNome,{name:"ov",inputmode:"decimal",value:valorTxt(override(mes,"valores",it.id)),placeholder:"Igual ao valor padrão"})));
      frm.append(el("p",{class:"hint",text:"Para contas que mudam todo mês, como energia, preencha o valor só deste mês."}));
      frm.append(reg("fim",campo("Último mês (opcional)",{type:"month",name:"fim",value:isYM(it.fim)?it.fim:""})));
    }
  }
  if(tipo==="cartao"){
    frm.append(el("div",{class:"two"},
      reg("fechamento",campo("Dia do fechamento",{name:"fechamento",type:"number",min:"1",max:"31",value:it.fechamento?String(num(it.fechamento)):"",placeholder:"Ex.: 28"})),
      reg("dia",campo("Dia do vencimento",{name:"dia",type:"number",min:"1",max:"31",value:it.dia?String(num(it.dia)):"",placeholder:"Ex.: 5"}))));
    frm.append(el("p",{class:"hint",text:"Com o dia do fechamento, as compras novas entram sozinhas na fatura certa."}));
    if(!novo){
      const c=calcula(mes).cartoes.find(x=>x.id===it.id); const sp=c?c.somaTotal:0;
      frm.append(reg("ov",campo("Valor da fatura de "+mesNome,{name:"ov",inputmode:"decimal",value:valorTxt(override(mes,"faturas",it.id)),placeholder:fmt(sp)})));
      frm.append(el("p",{class:"hint",text:"Deixe vazio para usar a soma das compras cadastradas ("+fmt(sp)+"). Preencha se quiser digitar o total da fatura."}));
    }
  }
  if(tipo==="compra"){
    const cartoes=lista("cartoes").sort(ordena);
    const sel=el("select",{name:"cartao",required:true},
      cartoes.length?el("optgroup",{label:"Cartão de crédito"},cartoes.map(c=>el("option",{value:c.id,text:str(c.nome)}))):null,
      el("option",{value:"__dinheiro",text:"Dinheiro, Pix ou boleto (fora do cartão)"}));
    sel.value=ehDinheiro(it)?"__dinheiro":(it.cartao||pre.cartao||(cartoes[0]&&cartoes[0].id)||"__dinheiro");
    frm.append(reg("cartao",el("label",{class:"f"},"Forma de pagamento",sel)));
    const nAtual=novo?1:(parcelaNo(it,mes)||Math.max(1,isYM(it.inicio)?diffM(it.inicio,mes)+1:1));
    frm.append(el("div",{class:"two"},
      reg("valor",campo("Valor da parcela",{name:"valor",inputmode:"decimal",required:true,value:valorTxt(it.valor),placeholder:"0,00"})),
      reg("parcelas",campo("Nº de parcelas",{name:"parcelas",type:"number",min:"1",max:"120",required:true,value:String(num(it.parcelas)||1)}))));
    const usaData=novo||/^\d{4}-\d{2}-\d{2}$/.test(str(it.data));
    frm.append(reg("antiga",el("label",{class:"inline"},el("input",{type:"checkbox",name:"antiga",checked:!usaData}),"Compra antiga, já está sendo paga")));
    const campoData=reg("dataCompra",campo("Data da compra",{name:"dataCompra",type:"date",value:str(it.data)||(mes===MES_ATUAL?hojeISO():mes+"-01")}));
    const campoAtual=reg("atual",campo("Parcela que cai na fatura de "+mesNome,{name:"atual",type:"number",min:"1",max:"120",value:String(nAtual)}));
    const campoDia=reg("diaVenc",campo("Dia do vencimento",{name:"diaVenc",type:"number",min:"1",max:"31",value:it.dia?String(num(it.dia)):"",placeholder:"Ex.: 10"}));
    frm.append(campoData,campoAtual,campoDia);
    let diaEditado=!!it.dia;
    const info=el("p",{class:"hint"});
    frm.append(info);
    frm.append(catCampo());
    const upd=()=>{
      const antiga=f.antiga.checked, din=f.cartao.value==="__dinheiro";
      campoData.hidden=antiga; campoAtual.hidden=!antiga; campoDia.hidden=!din;
      campoData.firstChild.textContent=din?"Data da 1ª parcela":"Data da compra";
      campoAtual.firstChild.textContent=din?"Parcela que vence em "+mesNome:"Parcela que cai na fatura de "+mesNome;
      if(din&&!diaEditado&&/^\d{4}-\d{2}-\d{2}$/.test(f.dataCompra.value)) f.diaVenc.value=String(Number(f.dataCompra.value.slice(8,10)));
      const v=parseValor(f.valor.value), n=Math.max(1,Math.round(num(f.parcelas.value)||1));
      const partes=[];
      if(isFinite(v)) partes.push("Total: "+fmt(v*n)+".");
      if(antiga){ partes.push("Ex.: 22 para 22/24."); }
      else if(din&&/^\d{4}-\d{2}-\d{2}$/.test(f.dataCompra.value)){
        const ini=f.dataCompra.value.slice(0,7);
        partes.push((n>1?"Entra nas contas fixas de "+nomeMes(ini)+" até "+nomeMes(addM(ini,n-1)):"Entra nas contas fixas de "+nomeMes(ini))+".");
      }
      else if(/^\d{4}-\d{2}-\d{2}$/.test(f.dataCompra.value)){
        const c=S.cartoes[f.cartao.value]||{}, ini=mesPrimeiraFatura(c,f.dataCompra.value);
        partes.push((n>1?"1ª parcela na fatura de ":"Entra na fatura de ")+nomeMes(ini)+(n>1?", última em "+nomeMes(addM(ini,n-1)):"")+".");
        if(!num(c.fechamento)) partes.push("Este cartão não tem dia de fechamento cadastrado, então a compra entra na fatura do mês da compra.");
      }
      info.textContent=partes.join(" ");
    };
    [f.valor,f.parcelas,f.dataCompra,f.atual].forEach(x=>x.addEventListener("input",upd));
    f.diaVenc.addEventListener("input",()=>{ diaEditado=true; });
    f.antiga.addEventListener("change",upd); f.cartao.addEventListener("change",upd); upd();
  }
  if(tipo==="assinatura"){
    const cartoes=lista("cartoes").sort(ordena);
    if(!cartoes.length) frm.append(el("p",{class:"hint",text:"Cadastre um cartão primeiro."}));
    const sel=el("select",{name:"cartao",required:true},cartoes.map(c=>el("option",{value:c.id,text:str(c.nome)})));
    sel.value=it.cartao||pre.cartao||(cartoes[0]&&cartoes[0].id)||"";
    const precoAtual=novo?null:precoEm(it,mes);
    frm.append(el("div",{class:"two"},
      reg("valor",campo("Valor por mês",{name:"valor",inputmode:"decimal",required:true,value:precoAtual?valorTxt(precoAtual):"",placeholder:"0,00"})),
      reg("cartao",el("label",{class:"f"},"Cartão",sel))));
    frm.append(catCampo());
    frm.append(el("div",{class:"two"},
      reg("inicio",campo("Cobrada desde",{type:"month",name:"inicio",required:true,value:isYM(it.inicio)?it.inicio:mes})),
      reg("fim",campo("Último mês (se cancelou)",{type:"month",name:"fim",value:isYM(it.fim)?it.fim:""}))));
    frm.append(el("p",{class:"hint",text:novo?"Entra sozinha na fatura todo mês, já com categoria.":"Se mudar o valor, o novo valor vale a partir de "+nomeMes(mes)+". Os meses anteriores continuam com o valor antigo."}));
  }
  if(tipo==="gasto"){
    frm.append(el("div",{class:"two"},
      reg("valor",campo("Valor",{name:"valor",inputmode:"decimal",required:true,value:valorTxt(it.valor),placeholder:"0,00"})),
      reg("data",campo("Data",{name:"data",type:"date",value:str(it.data)||(mes===MES_ATUAL?hojeISO():mes+"-01")}))));
    frm.append(catCampo());
    if(novo) frm.append(el("p",{class:"hint",text:"Pagou no cartão de crédito? Use “Compra no cartão” para entrar na fatura."}));
  }

  const colDe={entrada:"entradas",fixa:"fixas",cartao:"cartoes",compra:"compras",gasto:"gastos",assinatura:"assinaturas"};
  const btns=el("div",{class:"actions"});
  if(!novo) btns.append(el("button",{class:"btn danger",type:"button",onclick:()=>{
    const msg=tipo==="cartao"?"Apagar este cartão? As compras dele continuam salvas, mas não aparecem mais."
      :tipo==="assinatura"?"Apagar a assinatura “"+str(it.nome)+"”? Ela some de todos os meses, inclusive dos anteriores. Se você cancelou, prefira preencher o último mês."
      :"Apagar “"+str(it.nome)+"”? Isso remove de todos os meses.";
    if(confirm(msg)){ apaga(colDe[tipo],it.id); dlg.close(); toast("Apagado"); }
  }},"Apagar"));
  btns.append(el("button",{class:"btn",type:"button",onclick:()=>dlg.close()},"Cancelar"));
  btns.append(el("button",{class:"btn primary",type:"submit"},"Salvar"));
  frm.append(btns);

  frm.onsubmit=async ev=>{
    ev.preventDefault();
    const nome=f.nome.value.trim(); if(!nome){ f.nome.focus(); return; }
    const id=it.id||uid();
    let valor=f.valor?parseValor(f.valor.value):NaN;
    if(f.valor&&f.valor.required&&!isFinite(valor)){ toast("Confira o valor"); f.valor.focus(); return; }
    if(!isFinite(valor)) valor=0;
    const categoria=f.categoria?f.categoria.value.trim():"";
    if(categoria&&!listaCategorias().some(c=>c.nome===categoria)){
      const l=listaCategorias(); l.push({nome:categoria,cor:proximaCor(l)}); salvaCategorias(l);
    }
    let dados;
    if(tipo==="entrada"){
      const rec=f.recorrente.checked;
      dados={nome,valor,pessoa:f.pessoa.value.trim(),recorrente:rec};
      if(rec){ dados.inicio=(it.recorrente&&isYM(it.inicio))?it.inicio:mes; if(f.fim&&isYM(f.fim.value)) dados.fim=f.fim.value; }
      else dados.mes=it.mes||mes;
    }
    if(tipo==="fixa"){ dados={nome,valor,dia:num(f.dia.value)||null,categoria,inicio:isYM(it.inicio)?it.inicio:mes}; if(f.fim&&isYM(f.fim.value)) dados.fim=f.fim.value; }
    if(tipo==="cartao"){ dados={nome,dia:num(f.dia.value)||null,fechamento:num(f.fechamento.value)||null}; }
    if(tipo==="compra"){
      const din=f.cartao.value==="__dinheiro";
      const n=Math.max(1,Math.round(num(f.parcelas.value)||1));
      dados={nome,valor,parcelas:n,cartao:din?"":f.cartao.value,categoria};
      if(din){ dados.forma="dinheiro"; dados.dia=num(f.diaVenc.value)||null; }
      if(f.antiga.checked){
        const at=Math.min(n,Math.max(1,Math.round(num(f.atual.value)||1)));
        dados.inicio=addM(mes,-(at-1));
      }else{
        const dt=f.dataCompra.value;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(dt)){ toast("Confira a data da compra"); f.dataCompra.focus(); return; }
        dados.data=dt; dados.inicio=din?dt.slice(0,7):mesPrimeiraFatura(S.cartoes[f.cartao.value]||{},dt);
        if(din&&!dados.dia) dados.dia=Number(dt.slice(8,10));
      }
    }
    if(tipo==="gasto"){ const dt=f.data.value; dados={nome,valor,data:dt,categoria,mes:/^\d{4}-\d{2}-\d{2}$/.test(dt)?dt.slice(0,7):mes}; }
    if(tipo==="assinatura"){
      if(!f.cartao.value){ toast("Cadastre um cartão primeiro."); return; }
      if(!(valor>0)){ toast("Confira o valor"); f.valor.focus(); return; }
      const inicio=isYM(f.inicio.value)?f.inicio.value:mes, fim=isYM(f.fim.value)?f.fim.value:null;
      if(fim&&fim<inicio){ toast("O último mês não pode ser antes do início"); return; }
      let precos=(Array.isArray(it.precos)?it.precos.filter(x=>x&&isYM(x.desde)):[]).map(x=>({desde:x.desde,v:num(x.v)}));
      if(novo||!precos.length) precos=[{desde:inicio,v:Math.round(valor*100)/100}];
      else if(Math.abs(precoEm(it,mes)-valor)>0.004){
        const desde=mes<inicio?inicio:mes;
        precos=precos.filter(x=>x.desde!==desde).concat([{desde,v:Math.round(valor*100)/100}]);
      }
      precos=precos.map(x=>x.desde<inicio?Object.assign({},x,{desde:inicio}):x).sort((a,b)=>a.desde<b.desde?-1:1)
        .filter((x,i,arr)=>!arr.slice(i+1).some(y=>y.desde===x.desde));
      dados={nome,cartao:f.cartao.value,categoria,inicio,precos};
      if(fim) dados.fim=fim;
    }
    if(novo&&(tipo==="compra"||tipo==="gasto"||tipo==="assinatura")){
      const mRef=tipo==="gasto"?dados.mes:dados.inicio;
      const vRef=tipo==="assinatura"?precoEm(dados,dados.inicio):dados.valor;
      if(!(await confirmaRepetido(mRef,vRef,dados.nome,dados.categoria))) return;
    }
    dlg.close();
    const ok=await salva(colDe[tipo],id,dados);
    if(!ok) return;
    if(f.ov){
      const ovv=parseValor(f.ov.value), grp=tipo==="cartao"?"faturas":"valores";
      const novoOv=isFinite(ovv)?ovv:null;
      if(override(mes,grp,id)!==novoOv) await mudaMes(mes,{[grp]:{[id]:novoOv}});
    }
    if(tipo==="gasto"&&dados.mes!==mes) toast("Salvo em "+nomeMes(dados.mes));
    else if(tipo==="compra"&&parcelaNo(dados,mes)===0) toast("Salvo. "+(dados.forma==="dinheiro"?"Começa nas contas fixas de ":"Entra na fatura de ")+nomeMes(dados.inicio));
    else toast("Salvo");
  };
  dlg.showModal();
  if(novo) setTimeout(()=>f.nome.focus());
}

// ---------- backup ----------
async function baixarBackup(){
  let detalhes={};
  try{ (await buscaTodosDetalhes()).forEach(r=>{ if(r&&r.dados) detalhes[r.id]=r.dados; }); }
  catch(e){ toast("Não deu para incluir os detalhes das faturas: "+str(e.message)); return; }
  const blob=new Blob([JSON.stringify({gerado_em:new Date().toISOString(),dados:Object.assign({},S,{detalhes})},null,2)],{type:"application/json"});
  const a=el("a",{href:URL.createObjectURL(blob),download:"financas-backup-"+hojeISO()+".json"});
  document.body.append(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
  salva("config","backup",{em:new Date().toISOString(),por:quem()});
}

// ---------- detalhar fatura ----------
function progressoFatura(c){
  if(!(c.valorMes>0)) return null;
  const tot=c.valorMes, pP=Math.min(100,c.somaParcelas/tot*100), pA=Math.min(100-pP,c.somaAssin/tot*100), pD=Math.min(100-pP-pA,c.detalhado/tot*100);
  const pct=Math.min(100,Math.round(c.somaTotal/tot*100));
  return el("div",{class:"prog"},
    el("div",{class:"lin"},el("span",{},el("b",{text:pct+"%"})," com categoria"),el("span",{class:"num",text:fmt(c.somaTotal)+" de "+fmt(tot)})),
    el("div",{class:"sbar",role:"img","aria-label":pct+"% da fatura com categoria"},
      el("i",{style:"width:"+pP.toFixed(1)+"%;background:var(--accent)"}),el("i",{style:"width:"+pA.toFixed(1)+"%;background:var(--assin)"}),el("i",{style:"width:"+pD.toFixed(1)+"%;background:var(--pos)"})),
    el("div",{class:"leg"},
      el("span",{style:"--c:var(--accent)",text:"Cadastradas "+fmt(c.somaParcelas)}),
      c.somaAssin>0?el("span",{style:"--c:var(--assin)",text:"Assinaturas "+fmt(c.somaAssin)}):null,
      el("span",{style:"--c:var(--pos)",text:"À vista "+fmt(c.detalhado)}),
      c.semDetalhe>0.004?el("span",{style:"--c:var(--line)",text:"Falta "+fmt(c.semDetalhe)}):null));
}
let detAberto=null, detCat=null, detMais=false;
function abrirDetalhar(cid,m){
  detAberto={cid,m}; detMais=false;
  garanteDetalhes([m]);
  desenhaDetalhar(true);
  if(!dlg.open) dlg.showModal();
}
function desenhaDetalhar(focar){
  if(!detAberto) return;
  const {cid,m}=detAberto;
  const c=calcula(m).cartoes.find(x=>x.id===cid);
  if(!c){ dlg.close(); return; }
  // guarda o que está sendo digitado, caso a tela seja redesenhada
  const vAnt=frm.querySelector("[name=detValor]"), dAnt=frm.querySelector("[name=detDesc]");
  const valorDig=vAnt?vAnt.value:"", descDig=dAnt?dAnt.value:"", tinhaFoco=vAnt&&document.activeElement===vAnt;
  const atalhos=catsMaisUsadas(5);
  if(!detCat||!listaCategorias().some(x=>x.nome===detCat)) detCat=atalhos[0]||"Outros";
  if(!atalhos.includes(detCat)) atalhos.push(detCat);

  const falta=Math.round((c.valorMes-c.somaTotal)*100)/100;
  const topo=[];
  if(c.temOv){
    if(falta>0.004) topo.push(el("p",{class:"falta num",text:fmt(falta)}),el("p",{class:"faltalbl",text:"ainda sem categoria"}));
    else if(falta<-0.004) topo.push(el("p",{class:"falta num",text:fmt(-falta)}),el("p",{class:"faltalbl",text:"a mais que a fatura informada. Confira os valores."}));
    else topo.push(el("p",{class:"falta ok",text:"Tudo com categoria"}));
  }else{
    topo.push(el("p",{class:"falta ok num",text:fmt(c.somaTotal)}),el("p",{class:"faltalbl",text:"Sem fatura informada: o total da fatura é a soma das compras."}));
  }

  const valor=el("input",{name:"detValor",inputmode:"decimal",placeholder:"Valor",autocomplete:"off",value:valorDig,"aria-label":"Valor"});
  const desc=el("input",{name:"detDesc",placeholder:"Descrição (opcional)",autocomplete:"off",value:descDig,maxlength:"60","aria-label":"Descrição"});
  const chips=el("div",{class:"chips",role:"radiogroup","aria-label":"Categoria"},
    atalhos.map(n=>el("button",{type:"button",class:"chip"+(n===detCat?" on":""),role:"radio","aria-checked":String(n===detCat),style:"--c:"+corCat(n),
      onclick:()=>{ detCat=n; desenhaDetalhar(); frm.querySelector("[name=detValor]").focus(); }},n)),
    el("button",{type:"button",class:"chip more","aria-expanded":String(detMais),onclick:()=>{ detMais=!detMais; desenhaDetalhar(); }},detMais?"Menos":"Mais…"));
  const todas=detMais?el("select",{"aria-label":"Todas as categorias",onchange:ev=>{ if(ev.target.value){ detCat=ev.target.value; detMais=false; desenhaDetalhar(); frm.querySelector("[name=detValor]").focus(); } }},
    el("option",{value:"",text:"Escolha outra categoria…"}), listaCategorias().map(x=>el("option",{value:x.nome,text:x.nome}))):null;

  // lista agrupada por categoria
  const grupos=mapaVazio();
  c.linhasDet.forEach(l=>{ const k=nomeCat(l.c); (grupos[k]=grupos[k]||{total:0,linhas:[]}); grupos[k].total+=num(l.v); grupos[k].linhas.push(l); });
  const ordem=Object.keys(grupos).sort((a,b)=>grupos[b].total-grupos[a].total);
  const remove=id=>salvaDet(cid,m,linhasDe(m,cid).filter(l=>l.id!==id)).then(ok=>{ if(ok) toast("Lançamento removido"); });

  frm.replaceChildren(
    el("h2",{text:"Detalhar fatura"}),
    el("p",{class:"hint",style:"margin:-8px 0 0",text:str(c.nome)+", fatura de "+nomeMes(m,{month:"long"})+(c.temOv?" ("+fmt(c.valorMes)+")":"")}),
    el("div",{},topo,progressoFatura(c)),
    el("div",{class:"entry"},
      el("div",{class:"two"},valor,desc),
      chips, todas,
      el("button",{class:"btn primary",type:"submit"},"Adicionar em "+detCat),
      el("p",{class:"hint",style:"margin:0",text:"Sem descrição, entra como valor total da categoria."})),
    el("button",{class:"edit-fatura",type:"button",style:"justify-self:start",onclick:()=>escolheCSV(cid,m)},"Importar CSV da fatura"),
    ordem.length?el("p",{class:"mini",text:"Lançadas nesta fatura ("+c.linhasDet.length+")"}):el("p",{class:"hint",text:"Nenhum lançamento à vista ainda."}),
    ordem.length?el("div",{class:"detlista"},ordem.map(k=>el("div",{class:"grp",style:"--c:"+corCat(k)},
      el("h4",{},el("span",{text:k}),el("span",{class:"num",text:fmt(grupos[k].total)})),
      grupos[k].linhas.map(l=>el("div",{class:"li"},
        el("button",{type:"button",class:"ed",title:"Editar","aria-label":"Editar "+(str(l.d)||k)+" "+fmt(l.v),onclick:()=>editaLinha(cid,m,l.id)},str(l.d)||"(total da categoria)"),
        el("span",{class:"num"},fmt(l.v),el("button",{type:"button",class:"x","aria-label":"Remover "+(str(l.d)||k)+" "+fmt(l.v),onclick:()=>remove(l.id)},"✕"))))))):null,
    ordem.length?el("p",{class:"hint",style:"margin:0",text:"Toque num lançamento para editar."}):null,
    ordem.length?el("button",{class:"edit-fatura",type:"button",style:"justify-self:start",onclick:()=>moverLinhas(cid,m)},"Mover lançamentos para outro mês"):null,
    c.parcelasMes.length?el("div",{class:"foot2"},el("span",{text:"Compras cadastradas (já com categoria)"}),el("span",{class:"num",text:fmt(c.somaParcelas)})):null,
    c.assinMes.length?el("div",{class:"foot2"},el("span",{text:"Assinaturas (já com categoria)"}),el("span",{class:"num",text:fmt(c.somaAssin)})):null,
    el("div",{class:"actions"},el("button",{class:"btn",type:"button",onclick:()=>dlg.close()},"Concluir")));

  frm.onsubmit=async ev=>{
    ev.preventDefault();
    const v=parseValor(valor.value);
    if(!(v>0)){ toast("Digite o valor"); valor.focus(); return; }
    const nova={id:uid(),v:Math.round(v*100)/100,c:detCat,d:desc.value.trim()};
    if(!(await confirmaRepetido(m,nova.v,nova.d,nova.c))){ valor.focus(); return; }
    valor.value=""; desc.value="";
    salvaDet(cid,m,linhasDe(m,cid).concat([nova])).then(ok=>{ if(ok) toast("Adicionado em "+nova.c); });
    setTimeout(()=>{ const f=frm.querySelector("[name=detValor]"); if(f) f.focus(); });
  };
  if(focar||tinhaFoco) setTimeout(()=>{ const f=frm.querySelector("[name=detValor]"); if(f) f.focus(); });
}
dlg.addEventListener("close",()=>{ detAberto=null; });

// ----- editar um lançamento detalhado -----
function editaLinha(cid,m,id){
  const l=linhasDe(m,cid).find(x=>x.id===id); if(!l) return;
  detAberto=null;   // evita que uma atualização redesenhe a tela por cima da edição
  const voltar=()=>{ detAberto={cid,m}; desenhaDetalhar(); };
  const vIn=el("input",{name:"edValor",inputmode:"decimal",value:valorTxt(l.v),autocomplete:"off"});
  const dIn=el("input",{name:"edDesc",value:str(l.d),placeholder:"Opcional",maxlength:"60",autocomplete:"off"});
  const cSel=el("select",{name:"edCat"},listaCategorias().map(x=>el("option",{value:x.nome,text:x.nome,selected:x.nome===nomeCat(l.c)})));
  frm.replaceChildren(
    el("h2",{text:"Editar lançamento"}),
    el("p",{class:"hint",style:"margin:-8px 0 0",text:str((S.cartoes[cid]||{}).nome)+", fatura de "+nomeMes(m,{month:"long"})}),
    el("div",{class:"two"},el("label",{class:"f"},"Valor",vIn),el("label",{class:"f"},"Descrição",dIn)),
    el("label",{class:"f"},"Categoria",cSel),
    el("div",{class:"actions"},
      el("button",{class:"btn danger",type:"button",onclick:()=>{ salvaDet(cid,m,linhasDe(m,cid).filter(x=>x.id!==id)).then(ok=>{ if(ok) toast("Lançamento removido"); }); voltar(); }},"Remover"),
      el("button",{class:"btn",type:"button",onclick:voltar},"Voltar"),
      el("button",{class:"btn primary",type:"submit"},"Salvar")));
  frm.onsubmit=ev=>{
    ev.preventDefault();
    const v=parseValor(vIn.value);
    if(!(v>0)){ toast("Confira o valor"); vIn.focus(); return; }
    const nova=Object.assign({},l,{v:Math.round(v*100)/100,d:dIn.value.trim(),c:cSel.value});
    salvaDet(cid,m,linhasDe(m,cid).map(x=>x.id===id?nova:x)).then(ok=>{ if(ok) toast("Lançamento salvo"); });
    voltar();
  };
  setTimeout(()=>vIn.focus());
}

// ----- mover lançamentos detalhados para outro mês ou cartão -----
function moverLinhas(cid,m){
  const linhas=linhasDe(m,cid); if(!linhas.length) return;
  detAberto=null;
  const voltar=()=>{ detAberto={cid,m}; desenhaDetalhar(); };
  const marcados=new Set(linhas.map(l=>l.id));
  const mesIn=el("input",{type:"month",name:"mvMes",value:addM(m,1),required:true});
  const cartoes=lista("cartoes").sort(ordena);
  const cSel=el("select",{name:"mvCartao"},cartoes.map(c=>el("option",{value:c.id,text:str(c.nome),selected:c.id===cid})));
  const btn=el("button",{class:"btn primary",type:"submit"});
  const atualiza=()=>{ const n=marcados.size, t=linhas.filter(l=>marcados.has(l.id)).reduce((s,l)=>s+num(l.v),0);
    btn.textContent=n?"Mover "+n+(n===1?" lançamento":" lançamentos")+" ("+fmt(t)+")":"Nada marcado"; btn.disabled=!n; };
  const caixas=[];
  const itens=linhas.map(l=>{
    const cb=el("input",{type:"checkbox",class:"check",checked:true,"aria-label":"Mover "+(str(l.d)||nomeCat(l.c)),onchange:ev=>{ if(ev.target.checked) marcados.add(l.id); else marcados.delete(l.id); ev.target.closest(".imp").classList.toggle("off",!ev.target.checked); atualiza(); }});
    caixas.push(cb);
    return el("div",{class:"imp"},cb,
      el("div",{class:"imp-txt"},el("span",{class:"imp-d",text:str(l.d)||"(total da categoria)"}),el("span",{class:"imp-s",text:nomeCat(l.c)})),
      el("span",{class:"num imp-v",text:fmt(l.v)}));
  });
  const todos=v=>{ caixas.forEach((cb,i)=>{ cb.checked=v; cb.closest(".imp").classList.toggle("off",!v); if(v) marcados.add(linhas[i].id); else marcados.delete(linhas[i].id); }); atualiza(); };
  frm.replaceChildren(
    el("h2",{text:"Mover lançamentos"}),
    el("p",{class:"hint",style:"margin:-8px 0 0",text:"Saindo de: "+str((S.cartoes[cid]||{}).nome)+", fatura de "+nomeMes(m)}),
    el("div",{class:"two"},el("label",{class:"f"},"Para a fatura de",mesIn),el("label",{class:"f"},"Cartão",cSel)),
    el("div",{style:"display:flex;gap:14px"},
      el("button",{type:"button",class:"edit-fatura",onclick:()=>todos(true)},"Marcar todos"),
      el("button",{type:"button",class:"edit-fatura",onclick:()=>todos(false)},"Desmarcar todos")),
    el("div",{class:"implista"},itens),
    el("div",{class:"actions"},el("button",{class:"btn",type:"button",onclick:voltar},"Voltar"),btn));
  atualiza();
  frm.onsubmit=async ev=>{
    ev.preventDefault();
    const destM=mesIn.value, destC=cSel.value;
    if(!isYM(destM)){ toast("Escolha o mês de destino"); mesIn.focus(); return; }
    if(destM===m&&destC===cid){ toast("Escolha outro mês ou outro cartão"); return; }
    const mover=linhas.filter(l=>marcados.has(l.id)); if(!mover.length) return;
    btn.disabled=true;
    try{ if(!DET_OK.has(destM)) await buscaDetalhes([destM]); }
    catch(e){ toast("Não deu para abrir o mês de destino: "+str(e.message)); btn.disabled=false; return; }
    const ok1=await salvaDet(destC,destM,linhasDe(destM,destC).concat(mover));
    if(!ok1){ btn.disabled=false; return; }
    const ids=new Set(mover.map(l=>l.id));
    await salvaDet(cid,m,linhasDe(m,cid).filter(l=>!ids.has(l.id)));
    toast(mover.length+(mover.length===1?" lançamento movido para ":" lançamentos movidos para ")+nomeMes(destM));
    mes=destM; aba="mes"; render();
    detAberto={cid:destC,m:destM}; desenhaDetalhar();
  };
}

// ----- aviso de possível lançamento repetido -----
// Procura no mês algo com o mesmo valor e com nome parecido, mesma categoria ou sem nome.
async function possiveisRepetidos(m,v,nome,cat){
  if(!(v>0)||!isYM(m)) return [];
  try{ if(!DET_OK.has(m)) await buscaDetalhes([m]); }catch(e){}
  const r=calcula(m), achados=[], igual=x=>Math.abs(num(x)-v)<0.005;
  const pal=palavras(nome), k=chaveDesc(nome), cat0=str(cat).trim();
  const parecido=(n,c)=>{
    const kn=chaveDesc(n);
    if(!k||!kn) return true;
    if(kn===k||kn.includes(k)||k.includes(kn)) return true;
    if(pal.some(w=>palavras(n).includes(w))) return true;
    return !!cat0&&str(c).trim()===cat0;
  };
  const vistos=new Set();
  const add=(id,n,valor,c,onde)=>{ if(vistos.has(id)||!igual(valor)||!parecido(n,c)) return; vistos.add(id); achados.push({nome:str(n)||"(total da categoria)",valor:num(valor),onde}); };
  r.gastos.forEach(g=>add("g:"+g.id,g.nome,g.valorMes,g.categoria,"gasto avulso"));
  r.fixas.forEach(f=>add((f.isParcela?"p:":"f:")+f.id,f.nome,f.valorMes,f.categoria,f.isParcela?"parcela em dinheiro":"conta fixa"));
  r.cartoes.forEach(c=>{
    c.parcelasMes.forEach(p=>add("p:"+p.id,p.nome,p.valor,p.categoria,str(c.nome)));
    c.assinMes.forEach(a=>add("a:"+a.id,a.nome,a.valorMes,a.categoria,str(c.nome)+", assinatura"));
    c.linhasDet.forEach(l=>add("d:"+l.id,l.d,l.v,l.c,str(c.nome)+", detalhe da fatura"));
  });
  return achados;
}
async function confirmaRepetido(m,v,nome,cat){
  const ach=await possiveisRepetidos(m,v,nome,cat);
  if(!ach.length) return true;
  const linhas=ach.slice(0,5).map(a=>"• "+a.nome+", "+fmt(a.valor)+" ("+a.onde+")").join("\n");
  return confirm("Possível lançamento repetido. Já existe em "+nomeMes(m)+":\n\n"+linhas+(ach.length>5?"\n• e mais "+(ach.length-5):"")+"\n\nLançar mesmo assim?");
}

// ---------- importar CSV da fatura ----------
// O arquivo é lido só no navegador: nada é enviado para fora antes de você confirmar.
function escolheCSV(cid,m){
  const inp=el("input",{type:"file",accept:".csv,text/csv,text/plain",style:"display:none"});
  inp.addEventListener("change",async()=>{
    const f=inp.files&&inp.files[0]; inp.remove(); if(!f) return;
    if(f.size>2*1024*1024){ toast("Arquivo grande demais para uma fatura"); return; }
    try{ const txt=decodifica(await f.arrayBuffer()); revisaCSV(cid,m,lerCSV(txt),f.name); }
    catch(e){ toast("Não consegui ler o arquivo: "+str(e.message)); }
  });
  document.body.append(inp); inp.click();
}
function decodifica(buf){
  try{ return new TextDecoder("utf-8",{fatal:true}).decode(buf).replace(/^﻿/,""); }
  catch(e){ return new TextDecoder("windows-1252").decode(buf); }
}
function lerCSV(txt){
  const prim=txt.split(/\r?\n/).find(l=>l.trim())||"";
  const sep=[";",",","\t"].map(c=>[c,prim.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const linhas=[]; let lin=[], cel="", aspas=false;
  for(let i=0;i<txt.length;i++){
    const ch=txt[i];
    if(aspas){ if(ch==='"'){ if(txt[i+1]==='"'){ cel+='"'; i++; } else aspas=false; } else cel+=ch; }
    else if(ch==='"') aspas=true;
    else if(ch===sep){ lin.push(cel); cel=""; }
    else if(ch==="\n"||ch==="\r"){ if(ch==="\r"&&txt[i+1]==="\n") i++; lin.push(cel); cel=""; if(lin.some(x=>x.trim())) linhas.push(lin.map(x=>x.trim())); lin=[]; }
    else cel+=ch;
  }
  lin.push(cel); if(lin.some(x=>x.trim())) linhas.push(lin.map(x=>x.trim()));
  return linhas;
}
// Procura as colunas pelo nome do cabeçalho
function detectaColunas(linhas){
  const n=t=>normal(t);
  let h=linhas.findIndex(l=>l.some(c=>/valor/.test(n(c)))&&l.some(c=>/descri|estabelec|lancamento|historico/.test(n(c))));
  if(h<0) h=0;
  const cab=linhas[h]||[], achar=(re,nao)=>cab.findIndex(c=>re.test(n(c))&&!(nao&&nao.test(n(c))));
  let valor=achar(/valor.*r\$|r\$/,/us\$|dolar|cotacao/); if(valor<0) valor=achar(/valor/,/us\$|dolar|cotacao/);
  let desc=achar(/descri/); if(desc<0) desc=achar(/estabelec|lancamento|historico/);
  return {cab:h,data:achar(/data/),desc,valor,parcela:achar(/parcela/),categoria:achar(/categoria/)};
}
function valorCSV(t){
  t=str(t).replace(/R\$|\s/g,""); if(!t) return NaN;
  const neg=/^-|^\(.*\)$|-$/.test(t); t=t.replace(/[()\-+]/g,"");
  if(t.includes(",")) t=t.replace(/\./g,"").replace(",","."); 
  const v=Number(t); return isFinite(v)?(neg?-v:v):NaN;
}
// Regras simples por palavra na descrição; a categoria só é usada se existir na sua lista
const REGRAS=[
  ["Transporte",/posto|combust|shell|ipiranga|petrobras|br mania|uber|99 ?app|99pop|estacion|pedagio|sem parar|conectcar|veloe|metro|onibus/],
  ["Farmácia e higiene",/drogaria|farmac|drogasil|raia|pague menos|panvel|droga /],
  ["Mercado",/supermerc|atacad|assai|carrefour|pao de acucar|hortifrut|sacolao|padaria|acougue|emporio|mercearia|^extra|mercado(?! ?livre| ?pago)/],
  ["Lazer e assinaturas",/ifood|rappi|restaurante|lanchonete|pizzaria|burger|mcdonald|bk |cafeteria|netflix|spotify|disney|prime video|hbo|globoplay|youtube|cinema|ingresso|steam|playstation|psn|xbox|apple\.com|google/],
  ["Saúde",/hospital|clinica|laborat|odonto|dentist|medic|unimed|otica/],
  ["Pets",/petz|cobasi|petshop|pet shop|veterin|racao|pet /],
  ["Vestuário",/renner|riachuelo|c&a|cea |zara|shein|centauro|netshoes|calcad|moda|roupa/],
  ["Contas da casa",/vivo|claro|tim |oi |enel|cemig|sabesp|light |copel|energia|internet/],
  ["Casa e utilidades",/magazine|magalu|casas bahia|leroy|tok ?stok|mercado ?livre|mercadolivre|amazon|shopee|americanas|kabum|aliexpress/]
];
const REGRAS_BANCO=[
  ["Mercado",/supermerc|mercado/],["Transporte",/posto|combust|transporte|auto/],["Farmácia e higiene",/farmac|drogaria/],
  ["Lazer e assinaturas",/restaurante|aliment|lazer|entreten|assinatura|streaming/],["Saúde",/saude|hospital|medic/],
  ["Vestuário",/vestu|roupa|moda/],["Pets",/pet|veterin/],["Casa e utilidades",/casa|loja|departamento|eletro/]
];
function sugereCategoria(desc,catBanco,aprendido,existe){
  const d=normal(desc), k=d.replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  if(aprendido[k]&&existe(aprendido[k])) return aprendido[k];
  for(const [cat,re] of REGRAS) if(re.test(d+" ")&&existe(cat)) return cat;
  const b=normal(catBanco);
  if(b) for(const [cat,re] of REGRAS_BANCO) if(re.test(b)&&existe(cat)) return cat;
  return existe("Outros")?"Outros":(listaCategorias()[0]||{}).nome||"Outros";
}
const palavras=t=>chaveDesc(t).split(" ").filter(w=>w.length>=4);
function chaveDesc(t){ return normal(t).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim(); }
function revisaCSV(cid,m,linhas,arquivo,cols){
  const c=calcula(m).cartoes.find(x=>x.id===cid); if(!c) return;
  cols=cols||detectaColunas(linhas);
  const nomes=new Set(listaCategorias().map(x=>x.nome)), existe=n=>nomes.has(n);
  const aprendido=mapaVazio();
  todasLinhasDet().forEach(l=>{ if(l.d) aprendido[chaveDesc(l.d)]=str(l.c); });
  lista("compras").forEach(p=>{ if(p.categoria) aprendido[chaveDesc(p.nome)]=str(p.categoria); });
  const jaTem=new Set(linhasDe(m,cid).map(l=>chaveDesc(l.d)+"|"+num(l.v).toFixed(2)));
  const ok=cols.valor>=0&&cols.desc>=0;
  const itens=[]; let creditos=0;
  if(ok) linhas.slice(cols.cab+1).forEach(l=>{
    const v=valorCSV(l[cols.valor]), d=str(l[cols.desc]);
    if(!isFinite(v)||!d) return;
    if(v<=0){ creditos++; return; }
    const parc=cols.parcela>=0?str(l[cols.parcela]):"", mp=parc.match(/(\d+)\s*(?:\/|de)\s*(\d+)/i), parcelado=mp&&Number(mp[2])>1;
    const dup=jaTem.has(chaveDesc(d)+"|"+v.toFixed(2));
    const assin=c.assinMes.find(a=>Math.abs(a.valorMes-v)<0.01&&palavras(a.nome).some(w=>palavras(d).includes(w)));
    itens.push({d:d.slice(0,60),v:Math.round(v*100)/100,data:cols.data>=0?str(l[cols.data]):"",
      parc:parcelado?mp[1]+"/"+mp[2]:"",dup,assin:assin?str(assin.nome):"",marcado:!parcelado&&!dup&&!assin,
      c:sugereCategoria(d,cols.categoria>=0?l[cols.categoria]:"",aprendido,existe)});
  });

  const cab=linhas[cols.cab]||[];
  const seletor=(rot,chave)=>el("label",{class:"f"},rot,el("select",{onchange:ev=>{ const n=Object.assign({},cols,{[chave]:Number(ev.target.value)}); revisaCSV(cid,m,linhas,arquivo,n); }},
    el("option",{value:"-1",text:"(nenhuma)"}),cab.map((h,i)=>el("option",{value:String(i),text:h||("Coluna "+(i+1)),selected:cols[chave]===i}))));
  const totalSel=()=>itens.filter(i=>i.marcado).reduce((s,i)=>s+i.v,0);
  const resumo=el("p",{class:"hint",style:"margin:0"});
  const btn=el("button",{class:"btn primary",type:"submit"});
  const atualiza=()=>{
    const n=itens.filter(i=>i.marcado).length, t=totalSel();
    btn.textContent=n?"Importar "+n+(n===1?" lançamento":" lançamentos"):"Nada marcado";
    btn.disabled=!n;
    const falta=c.temOv?Math.round((c.valorMes-c.somaTotal-t)*100)/100:null;
    resumo.textContent="Marcados: "+fmt(t)+(falta!=null?(falta>=0?". Depois de importar, faltará detalhar "+fmt(falta)+".":". Passa da fatura informada em "+fmt(-falta)+"."):".");
  };
  const cats=listaCategorias().map(x=>x.nome);
  const linhaItem=i=>el("div",{class:"imp"+(i.marcado?"":" off")},
    el("input",{type:"checkbox",class:"check",checked:i.marcado,"aria-label":"Importar "+i.d,onchange:ev=>{ i.marcado=ev.target.checked; ev.target.closest(".imp").classList.toggle("off",!i.marcado); atualiza(); }}),
    el("div",{class:"imp-txt"},
      el("span",{class:"imp-d",text:i.d}),
      el("span",{class:"imp-s",text:[i.data,i.parc?"parcela "+i.parc+", talvez já cadastrada":"",i.dup?"já lançado":"",i.assin?"assinatura já cadastrada ("+i.assin+")":""].filter(Boolean).join(" · ")}),
      el("select",{class:"imp-c","aria-label":"Categoria de "+i.d,style:"--c:"+corCat(i.c),onchange:ev=>{ i.c=ev.target.value; ev.target.style.setProperty("--c",corCat(i.c)); }},
        cats.map(n=>el("option",{value:n,text:n,selected:n===i.c})))),
    el("span",{class:"num imp-v",text:fmt(i.v)}));

  frm.onsubmit=ev=>{
    ev.preventDefault();
    const novas=itens.filter(i=>i.marcado).map(i=>({id:uid(),v:i.v,c:i.c,d:i.d}));
    if(!novas.length) return;
    salvaDet(cid,m,linhasDe(m,cid).concat(novas)).then(okS=>{ if(okS) toast(novas.length+(novas.length===1?" lançamento importado":" lançamentos importados")); });
    detAberto={cid,m}; desenhaDetalhar();
  };
  frm.replaceChildren(...[
    el("h2",{text:"Importar fatura"}),
    el("p",{class:"hint",style:"margin:-8px 0 0",text:str(c.nome)+", fatura de "+nomeMes(m,{month:"long"})+". Arquivo: "+arquivo}),
    !ok?el("p",{class:"hint",style:"margin:0;color:var(--neg)",text:"Não reconheci as colunas. Escolha abaixo qual coluna tem a descrição e qual tem o valor em reais."}):null,
    el("details",{class:"cols",open:!ok},el("summary",{text:"Colunas do arquivo"}),
      el("div",{class:"two"},seletor("Descrição","desc"),seletor("Valor em R$","valor")),
      el("div",{class:"two"},seletor("Parcela","parcela"),seletor("Categoria do banco","categoria")),
      seletor("Data","data")),
    ok?el("p",{class:"hint",style:"margin:0",text:itens.length+" compras encontradas"+(creditos?", "+creditos+" pagamentos ou estornos ignorados":"")+". Parcelas, assinaturas e itens já lançados vêm desmarcados. Confira as categorias sugeridas."}):null,
    ok&&itens.length?el("div",{class:"implista"},itens.map(linhaItem)):null,
    ok?resumo:null,
    el("div",{class:"actions"},
      el("button",{class:"btn",type:"button",onclick:()=>{ detAberto={cid,m}; desenhaDetalhar(); }},"Voltar"),
      ok?btn:null)].filter(Boolean));
  detAberto=null;
  if(ok) atualiza();
}

// ---------- busca geral ----------
let buscaG="";
async function abrirBusca(){
  frm.onsubmit=ev=>ev.preventDefault();
  const inp=el("input",{type:"search",name:"buscaG",class:"busca",placeholder:"Nome, categoria ou cartão",autocomplete:"off",value:buscaG,"aria-label":"Buscar em todos os meses"});
  const res=el("div",{class:"bres"}), info=el("p",{class:"hint",style:"margin:0"});
  frm.replaceChildren(el("h2",{text:"Buscar em todos os meses"}),inp,info,res,
    el("div",{class:"actions"},el("button",{class:"btn",type:"button",onclick:()=>dlg.close()},"Fechar")));
  if(!dlg.open) dlg.showModal();
  setTimeout(()=>inp.focus());
  let pronto=false;
  const faz=()=>{
    buscaG=inp.value; const q=normal(buscaG.trim());
    res.replaceChildren();
    if(q.length<2){ info.textContent=pronto?"Digite pelo menos 2 letras.":"Carregando…"; return; }
    const achados=buscaTudo(q);
    info.textContent=achados.length?(achados.length>100?"Mostrando 100 de "+achados.length+" resultados.":achados.length+(achados.length===1?" resultado.":" resultados.")):"Nada encontrado.";
    achados.slice(0,100).forEach(r=>res.append(el("button",{type:"button",class:"bitem",onclick:r.abre},
      el("span",{class:"bt"},el("span",{class:"bn",text:r.nome}),el("span",{class:"bs",text:r.sub})),
      el("span",{class:"bv num",text:r.valor!=null?fmt(r.valor):""}))));
  };
  inp.addEventListener("input",faz);
  faz();
  try{ await buscaTodosDetalhes(); }catch(e){ info.textContent="Não deu para carregar os detalhes das faturas; a busca mostra o resto."; }
  pronto=true; faz();
}
function buscaTudo(q){
  const r=[], tem=(...t)=>normal(t.filter(Boolean).join(" ")).includes(q);
  const vai=(m,fn)=>()=>{ dlg.close(); mes=m; aba="mes"; render(); window.scrollTo(0,0); if(fn) setTimeout(fn,50); };
  const cart=id=>str((S.cartoes[id]||{}).nome);
  lista("entradas").forEach(e=>{ if(!tem(e.nome,e.pessoa,"entrada")) return;
    const m=e.recorrente?(e.fim&&e.fim<MES_ATUAL?e.fim:(e.inicio>MES_ATUAL?e.inicio:MES_ATUAL)):e.mes;
    r.push({nome:str(e.nome),sub:"Entrada, "+(e.recorrente?"todo mês desde "+curtoMes(e.inicio)+(e.fim?" até "+curtoMes(e.fim):""):curtoMes(e.mes)),valor:num(e.valor),m,abre:vai(m,()=>abrirForm("entrada",e))}); });
  lista("fixas").forEach(f=>{ if(!tem(f.nome,f.categoria,"conta fixa")) return;
    const m=f.fim&&f.fim<MES_ATUAL?f.fim:(f.inicio>MES_ATUAL?f.inicio:MES_ATUAL);
    r.push({nome:str(f.nome),sub:"Conta fixa, desde "+curtoMes(f.inicio)+(f.fim?" até "+curtoMes(f.fim):"")+(f.categoria?", "+f.categoria:""),valor:num(f.valor),m,abre:vai(m,()=>abrirForm("fixa",f))}); });
  lista("compras").forEach(p=>{ const cn=ehDinheiro(p)?"dinheiro":cart(p.cartao); if(!tem(p.nome,p.categoria,cn)) return;
    const n=Math.max(1,num(p.parcelas)), fim=addM(p.inicio,n-1), m=fim<MES_ATUAL?fim:(p.inicio>MES_ATUAL?p.inicio:MES_ATUAL);
    r.push({nome:str(p.nome),sub:(n>1?n+"x de "+curtoMes(p.inicio)+" a "+curtoMes(fim):"Compra em "+curtoMes(p.inicio))+", "+(ehDinheiro(p)?"dinheiro":cn)+(p.categoria?", "+p.categoria:""),valor:num(p.valor),m,abre:vai(m,()=>abrirForm("compra",p))}); });
  lista("assinaturas").forEach(a=>{ if(!tem(a.nome,a.categoria,cart(a.cartao),"assinatura")) return;
    const m=a.fim&&a.fim<MES_ATUAL?a.fim:(a.inicio>MES_ATUAL?a.inicio:MES_ATUAL);
    r.push({nome:str(a.nome),sub:"Assinatura, "+cart(a.cartao)+", desde "+curtoMes(a.inicio)+(a.fim?" até "+curtoMes(a.fim):""),valor:precoEm(a,m),m,abre:vai(m,()=>abrirForm("assinatura",a))}); });
  lista("gastos").forEach(g=>{ if(!tem(g.nome,g.categoria,"gasto avulso")) return;
    r.push({nome:str(g.nome),sub:"Gasto avulso, "+(/^\d{4}-\d{2}-\d{2}$/.test(str(g.data))?new Date(g.data+"T12:00").toLocaleDateString("pt-BR"):curtoMes(g.mes))+(g.categoria?", "+g.categoria:""),valor:num(g.valor),m:g.mes,abre:vai(g.mes,()=>abrirForm("gasto",g))}); });
  Object.keys(DET).forEach(m=>Object.keys(DET[m]||{}).forEach(cid=>{ const d=DET[m][cid]; if(!d||!Array.isArray(d.linhas)) return;
    d.linhas.forEach(l=>{ if(!l||!tem(l.d,l.c,cart(cid))) return;
      r.push({nome:str(l.d)||"(total da categoria)",sub:"Fatura de "+curtoMes(m)+", "+cart(cid)+", "+nomeCat(l.c),valor:num(l.v),m,abre:vai(m,()=>abrirDetalhar(cid,m))}); }); }));
  return r.sort((a,b)=>(a.m<b.m?1:a.m>b.m?-1:0)||a.nome.localeCompare(b.nome,"pt-BR"));
}

// ---------- gerenciar categorias ----------
function salvaCategorias(lista){ return salva("config","categorias",{lista:lista.map(c=>({nome:c.nome,cor:corValida(c.cor)?c.cor:null,limite:num(c.limite)>0?Math.round(num(c.limite)*100)/100:null}))}); }
const limiteDe=n=>{ const c=listaCategorias().find(x=>x.nome===n); return c&&c.limite>0?c.limite:null; };
async function trocaCategoria(de,para){
  const linhas=[], agora=new Date().toISOString();
  try{
    const docs=await buscaTodosDetalhes();
    docs.forEach(r=>{ const d=r.dados; if(!d||!Array.isArray(d.linhas)||!d.linhas.some(l=>l&&str(l.c).trim()===de)) return;
      const novo=Object.assign({},d,{linhas:d.linhas.map(l=>l&&str(l.c).trim()===de?Object.assign({},l,{c:para}):l)});
      (DET[d.mes]=DET[d.mes]||mapaVazio())[d.cartao]=novo; linhas.push({colecao:"detalhes",id:r.id,dados:novo,atualizado_em:agora}); });
  }catch(e){ toast("Não deu para atualizar os detalhes das faturas: "+str(e.message)); return false; }
  ["fixas","compras","gastos"].forEach(col=>Object.keys(S[col]).forEach(id=>{
    const x=S[col][id];
    if(str(x.categoria).trim()===de){ const novo=Object.assign({},x,{categoria:para}); S[col][id]=novo; linhas.push({colecao:col,id,dados:novo,atualizado_em:agora}); }
  }));
  render();
  if(!linhas.length) return true;
  const {error}=await sb.from("registros").upsert(linhas);
  if(error){ falhou(error); return false; } return true;
}
function abrirCategorias(){
  const lista=listaCategorias();
  frm.onsubmit=ev=>ev.preventDefault();
  frm.replaceChildren(el("h2",{text:"Categorias"}),
    el("p",{class:"hint",text:"Toque numa categoria para renomear, trocar a cor, definir um limite mensal ou apagar."}),
    el("div",{class:"catlist",style:"max-height:55vh;overflow:auto"},
      lista.map(c=>{ const n=usoCategoria(c.nome);
        return el("div",{class:"prow",style:"padding:8px 0"},
          el("button",{type:"button",onclick:()=>abrirCategoria(c)},
            el("span",{class:"dot",style:"display:inline-block;vertical-align:-1px;margin-right:10px;background:"+corCat(c.nome)}),c.nome),
          el("span",{class:"o",style:"color:var(--muted);font-size:.84rem;text-align:right",text:[n?n+(n===1?" lançamento":" lançamentos"):"sem uso",c.limite?"limite "+fmt(c.limite):""].filter(Boolean).join(", ")}));
      })),
    el("div",{class:"actions"},
      el("button",{class:"btn",type:"button",style:"margin-right:auto",onclick:()=>abrirCategoria(null)},"+ Nova categoria"),
      el("button",{class:"btn primary",type:"button",onclick:()=>dlg.close()},"Fechar")));
  if(!dlg.open) dlg.showModal();
}
function abrirCategoria(cat){
  const novo=!cat, lista=listaCategorias();
  const nomeIn=el("input",{name:"nome",required:true,value:novo?"":cat.nome,autocomplete:"off",placeholder:"Ex.: Academia"});
  const corIn=el("input",{type:"color",name:"cor",value:novo?proximaCor(lista):corCat(cat.nome),style:"height:44px;padding:4px"});
  const limIn=el("input",{name:"limite",inputmode:"decimal",value:!novo&&cat.limite?valorTxt(cat.limite):"",placeholder:"Sem limite",autocomplete:"off"});
  const btns=el("div",{class:"actions"});
  if(!novo) btns.append(el("button",{class:"btn danger",type:"button",onclick:()=>confirmarApagar(cat)},"Apagar"));
  btns.append(el("button",{class:"btn",type:"button",onclick:abrirCategorias},"Voltar"),el("button",{class:"btn primary",type:"submit"},"Salvar"));
  frm.replaceChildren(el("h2",{text:novo?"Nova categoria":"Editar categoria"}),
    el("div",{class:"two"},el("label",{class:"f"},"Nome",nomeIn),el("label",{class:"f"},"Cor",corIn)),
    el("label",{class:"f"},"Limite por mês (opcional)",limIn),
    el("p",{class:"hint",text:"Com limite, a aba Categorias mostra quanto já foi usado e avisa a partir de 80%."}),
    !novo&&usoCategoria(cat.nome)?el("p",{class:"hint",text:"Ao renomear, os "+usoCategoria(cat.nome)+" lançamentos desta categoria acompanham a mudança."}):null,
    btns);
  frm.onsubmit=async ev=>{
    ev.preventDefault();
    const nome=nomeIn.value.trim(), cor=corValida(corIn.value)?corIn.value:null;
    const limV=parseValor(limIn.value), limite=isFinite(limV)&&limV>0?limV:null;
    if(limIn.value.trim()&&!limite){ toast("Confira o limite"); limIn.focus(); return; }
    if(!nome){ nomeIn.focus(); return; }
    if(nome===SEM_DETALHE){ toast("Esse nome é reservado"); return; }
    const existe=lista.find(c=>c.nome===nome);
    if(novo){
      if(existe){ toast("Já existe uma categoria com esse nome"); return; }
      lista.push({nome,cor,limite}); await salvaCategorias(lista); toast("Categoria criada"); abrirCategorias(); return;
    }
    if(nome!==cat.nome&&existe){
      if(!confirm("Já existe “"+nome+"”. Juntar “"+cat.nome+"” com ela? Os lançamentos vão para “"+nome+"”.")) return;
      await trocaCategoria(cat.nome,nome);
      await salvaCategorias(lista.filter(c=>c.nome!==cat.nome)); toast("Categorias juntadas"); abrirCategorias(); return;
    }
    const nova=lista.map(c=>c.nome===cat.nome?{nome,cor,limite}:c);
    if(nome!==cat.nome) await trocaCategoria(cat.nome,nome);
    await salvaCategorias(nova); toast("Categoria salva"); abrirCategorias();
  };
  nomeIn.focus();
}
function confirmarApagar(cat){
  const lista=listaCategorias(), n=usoCategoria(cat.nome);
  const destino=el("select",{name:"destino"},el("option",{value:"",text:"Sem categoria (aparece como Outros)"}),
    lista.filter(c=>c.nome!==cat.nome).map(c=>el("option",{value:c.nome,text:c.nome})));
  if(lista.some(c=>c.nome==="Outros")&&cat.nome!=="Outros") destino.value="Outros";
  frm.replaceChildren(el("h2",{text:"Apagar “"+cat.nome+"”?"}),
    n?el("p",{class:"hint",style:"margin:0",text:"Ela tem "+n+(n===1?" lançamento. Para qual categoria ele vai?":" lançamentos. Para qual categoria eles vão?")}):el("p",{class:"hint",style:"margin:0",text:"Ela não tem lançamentos."}),
    n?el("label",{class:"f"},"Mover para",destino):null,
    el("div",{class:"actions"},
      el("button",{class:"btn",type:"button",onclick:()=>abrirCategoria(cat)},"Voltar"),
      el("button",{class:"btn primary",type:"submit",style:"background:var(--neg);border-color:var(--neg)"},"Apagar categoria")));
  frm.onsubmit=async ev=>{
    ev.preventDefault();
    if(n) await trocaCategoria(cat.nome,destino.value);
    await salvaCategorias(lista.filter(c=>c.nome!==cat.nome)); toast("Categoria apagada"); abrirCategorias();
  };
}

// ---------- exportar para Excel ----------
const EXCEL_URL="lib/write-excel-file.min.js";
const AVISO_ARQUIVO="O arquivo traz todos os dados financeiros sem proteção. Guarde em local seguro e evite enviar por e-mail ou mensagem.";
function carregaScript(src){ return new Promise((ok,erro)=>{ const sc=document.createElement("script"); sc.src=src; sc.onload=ok; sc.onerror=()=>erro(new Error("sem conexão")); document.head.append(sc); }); }
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const dataBR=iso=>/^\d{4}-\d{2}-\d{2}$/.test(str(iso))?iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4):"";
function vencBR(m,dia){ const v=dataVenc(m,dia); return v?v.toLocaleDateString("pt-BR"):""; }
const avisoArquivo=()=>el("p",{class:"hint",style:"margin:0;padding:8px 10px;border-radius:8px;background:var(--warn-bg);color:var(--ink)",text:"⚠ "+AVISO_ARQUIVO});
function abrirExportar(){
  const ano=mes.slice(0,4);
  frm.replaceChildren(el("h2",{text:"Exportar para Excel"}));
  const op=(valor,texto,marcado)=>el("label",{},el("input",{type:"radio",name:"periodo",value:valor,checked:marcado}),texto);
  frm.append(el("div",{class:"opcoes"},op("mes","Só "+nomeMes(mes),true),op("ano","Ano de "+ano+" inteiro",false)));
  frm.append(el("p",{class:"hint",text:"A planilha traz um resumo, todos os lançamentos, as compras de cada fatura e os gastos por categoria, cada um numa aba."}));
  frm.append(avisoArquivo());
  frm.append(el("div",{class:"actions"},el("button",{class:"btn",type:"button",onclick:()=>dlg.close()},"Cancelar"),el("button",{class:"btn primary",type:"submit"},"Baixar planilha")));
  frm.onsubmit=async ev=>{
    ev.preventDefault();
    const periodo=frm.querySelector("input[name=periodo]:checked").value;
    const meses=periodo==="ano"?Array.from({length:12},(_,i)=>ano+"-"+String(i+1).padStart(2,"0")):[mes];
    dlg.close();
    try{ await exportar(meses, periodo==="ano"?"financas-"+ano+".xlsx":"financas-"+mes+".xlsx"); }
    catch(e){ toast("Não deu para gerar a planilha: "+str(e.message)); }
  };
  dlg.showModal();
}
async function exportar(meses,arquivo){
  toast("Gerando planilha…");
  await buscaDetalhes(meses.filter(m=>!DET_OK.has(m)));
  if(!window.writeExcelFile) await carregaScript(EXCEL_URL);
  const MOEDA='"R$" #,##0.00';
  const resumo=[["Mês","Entradas","Saídas","Sobra","Já pago","Falta pagar"]];
  const lanc=[["Mês","Tipo","Nome","Categoria","Pessoa","Vencimento / data","Valor","Pago"]];
  const comp=[["Mês da fatura","Cartão","Compra","Parcela","Categoria","Data da compra","Valor"]];
  const catMap=mapaVazio();
  meses.forEach((m,i)=>{
    const r=calcula(m), nm=cap(nomeMes(m));
    resumo.push([nm,r.tIn,r.tOut,r.sobra,r.tPaid,r.tOut-r.tPaid]);
    r.entradas.forEach(e=>lanc.push([nm,e.recorrente?"Entrada":"Entrada avulsa",str(e.nome),"",str(e.pessoa),"",e.valorMes,""]));
    r.fixas.forEach(x=>lanc.push([nm,x.isParcela?"Parcela em dinheiro "+x.n+"/"+num(x.compra.parcelas):"Conta fixa",str(x.nome),nomeCat(x.categoria),"",vencBR(m,x.dia),x.valorMes,x.pago?"Sim":"Não"]));
    r.cartoes.forEach(c=>{
      if(c.valorMes>0||c.parcelasMes.length) lanc.push([nm,"Fatura do cartão",str(c.nome),"","",vencBR(m,c.dia),c.valorMes,c.pago?"Sim":"Não"]);
      c.parcelasMes.forEach(p=>comp.push([nm,str(c.nome),str(p.nome),num(p.parcelas)>1?p.n+"/"+num(p.parcelas):"À vista",nomeCat(p.categoria),dataBR(p.data),num(p.valor)]));
      c.assinMes.forEach(a=>comp.push([nm,str(c.nome),str(a.nome),"Assinatura",nomeCat(a.categoria),"",a.valorMes]));
      c.linhasDet.forEach(l=>comp.push([nm,str(c.nome),str(l.d)||"(total da categoria)","Detalhe da fatura",nomeCat(l.c),"",num(l.v)]));
      if(c.semDetalhe>0.004) comp.push([nm,str(c.nome),"Fatura sem detalhe","","","",c.semDetalhe]);
    });
    r.gastos.forEach(g=>lanc.push([nm,"Gasto avulso",str(g.nome),nomeCat(g.categoria),"",dataBR(g.data),g.valorMes,"Sim"]));
    porCategoria(m).forEach(c=>{ (catMap[c.cat]=catMap[c.cat]||meses.map(()=>0))[i]=Math.round(c.total*100)/100; });
  });
  if(meses.length>1){ const t=["Total"]; for(let j=1;j<6;j++) t.push(resumo.slice(1).reduce((s,l)=>s+l[j],0)); resumo.push(t); }
  const somaL=a=>a.reduce((s,v)=>s+v,0);
  const cats=[["Categoria",...meses.map(m=>cap(curtoMes(m))),...(meses.length>1?["Total"]:[])]];
  Object.keys(catMap).sort((a,b)=>somaL(catMap[b])-somaL(catMap[a])).forEach(k=>cats.push([k,...catMap[k],...(meses.length>1?[somaL(catMap[k])]:[])]));
  function aba(nome,linhas,colsMoeda,larguras){
    const data=linhas.map((linha,r)=>linha.map((v,c)=>{
      if(r===0) return {value:String(v),fontWeight:"bold"};
      if(typeof v==="number") return colsMoeda.includes(c)?{value:Math.round(v*100)/100,type:Number,format:MOEDA}:{value:v,type:Number};
      if(v==null||v==="") return null;
      return {value:String(v),type:String};
    }));
    return {sheet:nome,data,columns:larguras.map(w=>({width:w})),stickyRowsCount:1};
  }
  const LIMITE_MS=60000;
  const tempo=new Promise((_,erro)=>setTimeout(()=>erro(new Error("a planilha demorou demais para ser gerada. Tente exportar só o mês.")),LIMITE_MS));
  await Promise.race([tempo, window.writeExcelFile([
    aba("Resumo",resumo,[1,2,3,4,5],[18,14,14,14,14,14]),
    aba("Lançamentos",lanc,[6],[18,24,28,20,12,16,14,7]),
    aba("Compras no cartão",comp,[6],[18,22,30,9,20,15,14]),
    aba("Categorias",cats,cats[0].map((_,i)=>i).slice(1),[22,...cats[0].slice(1).map(()=>13)])
  ]).toFile(arquivo)]);
}

// ---------- instalar como app ----------
let promptInstalar=null;
const ehStandalone=()=>window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const ehIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function atualizaInstalar(){
  document.getElementById("btnInstalar").hidden=!promptInstalar||ehStandalone();
  let dispensada=false; try{ dispensada=localStorage.getItem("fin-dica-ios")==="1"; }catch(e){}
  document.getElementById("dicaIOS").hidden=!(ehIOS()&&!ehStandalone()&&!dispensada);
}
window.addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); promptInstalar=e; atualizaInstalar(); });
window.addEventListener("appinstalled",()=>{ promptInstalar=null; atualizaInstalar(); toast("App instalado"); });
document.getElementById("btnInstalar").onclick=async()=>{ if(!promptInstalar) return; promptInstalar.prompt(); try{ await promptInstalar.userChoice; }catch(e){} promptInstalar=null; atualizaInstalar(); };
document.getElementById("fechaDica").onclick=()=>{ try{ localStorage.setItem("fin-dica-ios","1"); }catch(e){} atualizaInstalar(); };
document.getElementById("btnExportar").onclick=abrirExportar;
atualizaInstalar();
if("serviceWorker" in navigator && location.protocol==="https:") window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));

// ---------- login ----------
let modoSenhaNova=false;
function telaLogin(msg,tipo){
  mostra("telaLogin");
  const m=document.getElementById("loginMsg"); m.textContent=msg||""; m.className="msg "+(tipo||"");
}
function modoRecuperacao(){
  modoSenhaNova=true; telaLogin("");
  document.getElementById("loginSub").textContent="Digite sua nova senha.";
  document.getElementById("campoEmail").hidden=true;
  document.querySelector("#formLogin [name=email]").required=false;
  document.querySelector("#formLogin [name=senha]").autocomplete="new-password";
  document.querySelector("#formLogin [name=senha]").minLength=10;
  document.getElementById("btnEntrar").textContent="Salvar nova senha";
  document.getElementById("btnEsqueci").hidden=true;
}
document.getElementById("formLogin").addEventListener("submit",async ev=>{
  ev.preventDefault();
  const fd=new FormData(ev.target), email=str(fd.get("email")).trim(), senha=str(fd.get("senha"));
  const b=document.getElementById("btnEntrar"); b.disabled=true;
  try{
    if(modoSenhaNova){
      const {error}=await sb.auth.updateUser({password:senha});
      if(error) telaLogin("Não deu para trocar a senha: "+error.message,"err");
      else{ modoSenhaNova=false; location.hash=""; iniciarApp(); toast("Senha alterada"); }
    }else{
      telaLogin("Entrando…");
      const {error}=await sb.auth.signInWithPassword({email,password:senha});
      if(error) telaLogin(/invalid/i.test(error.message)?"Usuário ou senha incorretos.":error.message,"err");
    }
  }finally{ b.disabled=false; }
});
document.getElementById("btnEsqueci").addEventListener("click",async ()=>{
  const email=str(document.querySelector("#formLogin [name=email]").value).trim();
  if(!email){ telaLogin("Digite seu usuário acima e toque de novo em “Esqueci minha senha”.","err"); return; }
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  if(error) telaLogin("Não deu para enviar: "+error.message,"err");
  else telaLogin("Se esse e-mail tiver acesso, chegará um link para criar uma nova senha.","ok");
});

async function iniciarApp(){
  iniciado=true;
  const {data:{session}}=await sb.auth.getSession();
  if(!session) iniciado=false;
  if(!session){ telaLogin(); return; }
  usuario=session.user;
  const {data:membro,error}=await sb.rpc("eh_membro");
  if(error||membro!==true){
    mostra("telaAviso");
    document.getElementById("avisoTitulo").textContent="Acesso não liberado";
    document.getElementById("avisoTexto").textContent=error?("Não foi possível verificar seu acesso: "+error.message):("O e-mail "+str(usuario.email)+" ainda não está na lista de quem pode usar o sistema. Adicione-o na tabela membros do Supabase.");
    document.getElementById("avisoSair").hidden=false;
    return;
  }
  mostra("telaApp");
  document.getElementById("quem").textContent="Conectado como "+str(usuario.email);
  setStatus("Carregando…");
  render();
  try{ await carregaTudo(); setStatus(""); }catch(e){ setStatus("Não foi possível carregar os dados: "+str(e.message)); }
  if(!canal){
    canal=sb.channel("registros-mudancas").on("postgres_changes",{event:"*",schema:"public",table:"registros"},()=>agendaRecarga()).subscribe();
  }
}
// Ao sair, recarrega a página: nada do que estava na tela ou na memória fica para trás
async function sair(){ if(canal){ sb.removeChannel(canal); canal=null; } iniciado=false; dadosCarregados=false; COLS.forEach(c=>S[c]=mapaVazio()); DET={}; DET_OK.clear(); try{ await sb.auth.signOut(); }catch(e){} location.reload(); }

// ---------- tema ----------
const TEMAS={auto:{icone:"◐",nome:"Automático"},light:{icone:"☀",nome:"Claro"},dark:{icone:"☾",nome:"Escuro"}};
let tema="auto";
try{ const t=localStorage.getItem("fin-tema"); if(t==="light"||t==="dark") tema=t; }catch(e){}
function aplicaTema(){
  if(tema==="auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme",tema);
  const b=document.getElementById("btnTema"), t=TEMAS[tema];
  b.replaceChildren(t.icone,el("span",{class:"tnome",text:" "+t.nome}));
  b.setAttribute("aria-label","Tema: "+t.nome+". Toque para trocar.");
  const escuro=tema==="dark"||(tema==="auto"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelector('meta[name="theme-color"]').setAttribute("content",escuro?"#0F161C":"#2350A0");
}
document.getElementById("btnTema").onclick=()=>{
  tema={auto:"light",light:"dark",dark:"auto"}[tema];
  try{ if(tema==="auto") localStorage.removeItem("fin-tema"); else localStorage.setItem("fin-tema",tema); }catch(e){}
  aplicaTema(); render(); toast("Tema: "+TEMAS[tema].nome);
};
aplicaTema();

// ---------- eventos ----------
document.getElementById("btnBusca").onclick=abrirBusca;
document.getElementById("prev").onclick=()=>{ mes=addM(mes,-1); render(); };
document.getElementById("next").onclick=()=>{ mes=addM(mes,1); render(); };
document.getElementById("hoje").onclick=()=>{ mes=MES_ATUAL; render(); };
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{ aba=b.dataset.tab; try{localStorage.setItem("fin-aba",aba)}catch(e){} render(); });
dlg.addEventListener("click",ev=>{ if(ev.target===dlg) dlg.close(); });
document.getElementById("btnBackup").onclick=()=>{
  frm.onsubmit=ev=>{ ev.preventDefault(); dlg.close(); baixarBackup(); };
  frm.replaceChildren(el("h2",{text:"Baixar backup"}),
    el("p",{class:"hint",style:"margin:0",text:"Salva todos os dados num arquivo .json, útil para guardar uma cópia de segurança."}),
    avisoArquivo(),
    el("div",{class:"actions"},el("button",{class:"btn",type:"button",onclick:()=>dlg.close()},"Cancelar"),el("button",{class:"btn primary",type:"submit"},"Baixar")));
  dlg.showModal();
};
document.getElementById("btnSair").onclick=sair;
document.getElementById("avisoSair").onclick=sair;
document.addEventListener("visibilitychange",()=>{ if(!document.hidden&&iniciado) agendaRecarga(); });
window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",()=>{ aplicaTema(); render(); });

// ---------- inicialização ----------
if(!window.supabase||!window.supabase.createClient){
  mostra("telaAviso"); document.getElementById("avisoTitulo").textContent="Sem conexão";
  document.getElementById("avisoTexto").textContent="Não foi possível carregar a página. Verifique a internet e recarregue.";
}else if(!SUPABASE_URL||!SUPABASE_KEY||/COLE_AQUI/.test(SUPABASE_URL+SUPABASE_KEY)){
  mostra("telaAviso");
  document.getElementById("avisoTexto").textContent="Copie o arquivo config.exemplo.js para config.js (na mesma pasta), abra num editor de texto e cole a URL do projeto e a publishable key do Supabase nas linhas marcadas com COLE_AQUI. Depois publique a pasta de novo.";
}else{
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
  sb.auth.onAuthStateChange((evento,session)=>{
    setTimeout(()=>{
      if(evento==="PASSWORD_RECOVERY") modoRecuperacao();
      else if(evento==="SIGNED_OUT") location.reload();
      else if((evento==="INITIAL_SESSION"||evento==="SIGNED_IN")&&!modoSenhaNova){
        if(session&&!iniciado) iniciarApp(); else if(!session) telaLogin();
      }
    },0);
  });
}
})();
