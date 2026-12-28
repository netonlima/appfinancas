/* =========================================================
   Finanças da casa — MODO DEMONSTRAÇÃO
   Substitui o Supabase por um banco falso que fica só no
   navegador de quem abriu. Nenhum dado sai do aparelho.
   Usuário: demo · Senha: demo
   ========================================================= */
(function(){
"use strict";
var USUARIO="demo", SENHA="demo";
var CHAVE_DADOS="financas-demo-dados", CHAVE_SESSAO="financas-demo-sessao";

window.FINANCAS_CONFIG={url:"https://demo.local",key:"demo"};

// ---------- base inicial: vazia ----------
// A demonstração começa sem nenhum lançamento. Tudo é preenchido na hora.
function geraDados(){ return []; }

// ---------- armazenamento ----------
var DB;
function carrega(){
  try{ var s=localStorage.getItem(CHAVE_DADOS); if(s){ DB=JSON.parse(s); if(Array.isArray(DB)) return; } }catch(e){}
  DB=geraDados(); grava();
}
function grava(){ try{ localStorage.setItem(CHAVE_DADOS,JSON.stringify(DB)); }catch(e){} }
function acha(col,id){ for(var i=0;i<DB.length;i++) if(DB[i].colecao===col&&DB[i].id===id) return i; return -1; }
function copia(x){ return JSON.parse(JSON.stringify(x)); }
carrega();

// ---------- sessão ----------
function sessao(){ try{ return sessionStorage.getItem(CHAVE_SESSAO)==="1"?{user:{email:USUARIO}}:null; }catch(e){ return null; } }
var ouvintes=[];
function avisa(ev){ var s=sessao(); ouvintes.forEach(function(cb){ setTimeout(function(){ cb(ev,s); },0); }); }

// ---------- consulta falsa (imita a API usada pelo app) ----------
function campo(r,c){ if(c==="dados->>mes") return r.dados&&r.dados.mes; return r[c]; }
function consulta(){
  // Imita os filtros do Supabase usados pelo app: eq, neq e in
  var filtros=[], apagar=false, q={
    select:function(){ return q; }, order:function(){ return q; },
    eq:function(c,v){ filtros.push(function(r){ return campo(r,c)===v; }); return q; },
    neq:function(c,v){ filtros.push(function(r){ return campo(r,c)!==v; }); return q; },
    in:function(c,l){ filtros.push(function(r){ return l.indexOf(campo(r,c))>=0; }); return q; },
    range:function(){ return Promise.resolve({data:copia(DB.filter(passa)),error:null}); },
    upsert:function(linhas){
      (Array.isArray(linhas)?linhas:[linhas]).forEach(function(l){
        var i=acha(l.colecao,l.id), nova={colecao:l.colecao,id:l.id,dados:copia(l.dados)};
        if(i>=0) DB[i]=nova; else DB.push(nova);
      });
      grava(); return Promise.resolve({error:null});
    },
    delete:function(){ apagar=true; return q; },
    then:function(ok,erro){
      var res;
      if(apagar){
        if(filtros.length){ DB=DB.filter(function(r){ return !passa(r); }); grava(); }
        res={error:null};
      } else res={data:copia(DB.filter(passa)),error:null};
      return Promise.resolve(res).then(ok,erro);
    }
  };
  function passa(r){ for(var i=0;i<filtros.length;i++) if(!filtros[i](r)) return false; return true; }
  return q;
}

window.supabase={createClient:function(){
  return {
    auth:{
      onAuthStateChange:function(cb){ ouvintes.push(cb); var s=sessao(); setTimeout(function(){ cb("INITIAL_SESSION",s); },0); return {data:{subscription:{unsubscribe:function(){}}}}; },
      getSession:function(){ return Promise.resolve({data:{session:sessao()}}); },
      signInWithPassword:function(o){
        if(String(o.email||"").trim().toLowerCase()===USUARIO && String(o.password||"")===SENHA){
          try{ sessionStorage.setItem(CHAVE_SESSAO,"1"); }catch(e){}
          avisa("SIGNED_IN"); return Promise.resolve({data:{session:sessao()},error:null});
        }
        return Promise.resolve({data:null,error:{message:"Invalid login credentials"}});
      },
      signOut:function(){ try{ sessionStorage.removeItem(CHAVE_SESSAO); }catch(e){} avisa("SIGNED_OUT"); return Promise.resolve({error:null}); },
      resetPasswordForEmail:function(){ return Promise.resolve({error:{message:"na demonstração não há envio de e-mail."}}); },
      updateUser:function(){ return Promise.resolve({error:null}); }
    },
    rpc:function(){ return Promise.resolve({data:true,error:null}); },
    from:function(){ return consulta(); },
    channel:function(){ var c={on:function(){ return c; },subscribe:function(){ return c; }}; return c; },
    removeChannel:function(){}
  };
}};

// ---------- botão de limpar e aviso discreto no rodapé ----------
document.addEventListener("DOMContentLoaded",function(){
  var foot=document.querySelector("footer.foot"); if(!foot) return;
  var tag=document.createElement("span"); tag.textContent="Modo demonstração: os dados ficam salvos só neste navegador"; tag.style.cssText="flex-basis:100%;text-align:center";
  var b=document.createElement("button"); b.type="button"; b.textContent="Limpar dados da demonstração";
  b.addEventListener("click",function(){
    if(!confirm("Apagar tudo o que foi lançado na demonstração e começar do zero?")) return;
    try{ localStorage.removeItem(CHAVE_DADOS); }catch(e){}
    location.reload();
  });
  foot.insertBefore(b,foot.querySelector("#btnSair"));
  foot.append(tag);
});
})();
