/* =====================================================================
   GESTÃO · Vick Burger   (sistema Lima Tech)
   Cardápio editável (sem planilha) + Fotos + Bairros e taxas + Mesas
   • Usa o mesmo banco (DB) do cardápio e do painel.
   • No cardápio (index.html): entrega as edições feitas pelo dono.
   • No painel (painel.html): telas "Dados da loja", "Bairros e taxas" e "Editar cardápio".
   ===================================================================== */
(function () {
"use strict";
const ID = LOJA_ID, ON = DB.modo === "online", DEMO = DB.modo === "demo";
/* cardápio, painel e financeiro usam a conexão padrão do Firebase (o mesmo login vale para o painel e o financeiro) */
const FS = ON ? (window.FBAPP || firebase.app()).firestore() : null, LJ = ON ? FS.collection("lojas").doc(ID) : null;
const lsG = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsRm = k => { try { localStorage.removeItem(k); } catch (e) {} };
const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- modo demonstração: guarda no navegador e avisa as outras abas ---------- */
const SUBS = {}; let BC = null;
try { BC = new BroadcastChannel("gestao_" + ID); BC.onmessage = e => avisa(e.data); } catch (e) {}
function avisa(k) { (SUBS[k] || []).forEach(f => f()); }
addEventListener("storage", e => { for (const k in SUBS) if (e.key === "demo_" + k + "_" + ID) avisa(k); });
function dSub(k, d, cb) { const f = () => cb(lsG("demo_" + k + "_" + ID, d)); (SUBS[k] = SUBS[k] || new Set()).add(f); setTimeout(f, 0); return () => SUBS[k].delete(f); }
function dSet(k, v) { const ok = lsS("demo_" + k + "_" + ID, v); BC && BC.postMessage(k); avisa(k); if (!ok) throw new Error("Sem espaço neste navegador para salvar (fotos muito grandes?)."); }
const semServidor = () => { throw new Error("Sem conexão com o servidor. Verifique a internet e recarregue a página."); };

/* ---------- banco ---------- */
const lerMenu = d => { if (!d || !d.json) return null; try { const m = JSON.parse(d.json); m._em = d.atualizado || 0; return m; } catch (e) { return null; } };
const API = {
  /* cardápio inteiro num documento (lojas/{loja}/config/cardapio = { json, atualizado }) */
  ouvirCardapio(cb) {
    const c = lsG("cache_cardapio_" + ID, null); if (c) setTimeout(() => cb(c), 0);
    const f = d => { const m = lerMenu(d); if (m) lsS("cache_cardapio_" + ID, m); else lsRm("cache_cardapio_" + ID); cb(m || {}); };
    if (ON) return LJ.collection("config").doc("cardapio").onSnapshot(s => f(s.exists ? s.data() : null), e => console.warn(e));
    if (DEMO) return dSub("cardapio", null, f); return () => {};
  },
  async salvarCardapio(m) {
    const x = { ...m }; delete x._em; const d = { json: JSON.stringify(x), atualizado: Date.now() };
    if (ON) return LJ.collection("config").doc("cardapio").set(d);
    if (DEMO) return dSet("cardapio", d); semServidor();
  },
  ouvirFotos(cb) {
    const c = lsG("cache_fotos_" + ID, null); if (c) setTimeout(() => cb(c), 0);
    const f = o => { if (!lsS("cache_fotos_" + ID, o)) lsRm("cache_fotos_" + ID); cb(o); };
    if (ON) return LJ.collection("config").where("tipo", "==", "foto").onSnapshot(q => { const o = {}; q.forEach(d => o[d.id] = d.data().img); f(o); }, e => console.warn(e));
    if (DEMO) return dSub("fotos", {}, f); return () => {};
  },
  async salvarFoto(id, img) {
    if (ON) return LJ.collection("config").doc(id).set({ tipo: "foto", img, em: Date.now() });
    if (DEMO) { const o = lsG("demo_fotos_" + ID, {}); o[id] = img; return dSet("fotos", o); } semServidor();
  },
  async apagarFoto(id) {
    if (!id || !/^foto_/.test(id)) return;
    if (ON) return LJ.collection("config").doc(id).delete();
    if (DEMO) { const o = lsG("demo_fotos_" + ID, {}); delete o[id]; dSet("fotos", o); }
  },
  /* mesas do salão (lojas/{loja}/config/mesas = { lista:["1","2",…] }) · null = nunca salvo (usa o padrão) */
  ouvirMesas(cb) {
    if (ON) return LJ.collection("config").doc("mesas").onSnapshot(s => cb(s.exists && Array.isArray(s.data().lista) ? s.data().lista.map(String) : null), () => cb(null));
    if (DEMO) return dSub("mesas", null, cb); cb(null); return () => {};
  },
  async salvarMesas(l) {
    const lista = l.map(String);
    if (ON) return LJ.collection("config").doc("mesas").set({ lista, atualizado: Date.now() }, { merge: true });
    if (DEMO) return dSet("mesas", lista); semServidor();
  },
  /* mesas ocupadas agora (config/mesas.ocupadas): quem escreve é o painel; o cardápio só lê para não deixar escolher mesa ocupada */
  ouvirOcup(cb) {
    if (ON) return LJ.collection("config").doc("mesas").onSnapshot(s => cb(((s.exists && s.data().ocupadas) || []).map(String)), () => cb([]));
    if (DEMO) return dSub("mesasOcup", [], cb); cb([]); return () => {};
  },
  async salvarOcup(l) {
    const ocupadas = l.map(String);
    if (ON) return LJ.collection("config").doc("mesas").set({ ocupadas, ocupadasEm: Date.now() }, { merge: true });
    if (DEMO) return dSet("mesasOcup", ocupadas); semServidor();
  },
  async pedidos(a, b) {
    let l;
    if (ON) { const q = await LJ.collection("pedidos").where("dia", ">=", a).where("dia", "<=", b).get(); l = q.docs.map(d => d.data()); }
    else l = lsG("demo_pedidos_" + ID, []).filter(p => p.dia >= a && p.dia <= b);
    return l.filter(p => !p.alteraDe && !p.alteracaoDe);
  }
};

window.EDICOES = { api: API, ouvirCardapio: API.ouvirCardapio, ouvirFotos: API.ouvirFotos, ouvirMesas: API.ouvirMesas, ouvirOcup: API.ouvirOcup };

/* =====================================================================
   PAINEL DO DONO
   ===================================================================== */
if (!document.getElementById("sb") || typeof mostra !== "function") return;

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const R = v => (Number(v) < -0.004 ? "− " : "") + "R$ " + Math.abs(Number(v || 0)).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const R2 = v => Number(v || 0).toFixed(2).replace(".", ",");
const num = s => { s = String(s ?? "").trim().replace(/[^\d,.-]/g, ""); if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); const n = parseFloat(s); return isFinite(n) ? Math.round(n * 100) / 100 : NaN; };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoje = () => hojeISO();
const fimMes = ym => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const dBR = iso => iso ? iso.split("-").reverse().join("/") : "";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = ym => { const [y, m] = ym.split("-"); return MESES[+m - 1] + " de " + y; };
const semAc = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const lista = s => String(s || "").split(/[,\n]/).map(x => x.trim()).filter(Boolean);
function aviso(t, ms) { const e = $("#gToast"); e.textContent = t; e.classList.add("on"); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove("on"), ms || 2400); }
const erroTxt = e => { const c = (e && (e.code || e.message)) || ""; return /permission/i.test(c) ? "O banco recusou a gravação (permissão). Confira as regras do Firestore para esta loja." : (e && e.message) || "Não foi possível salvar."; };

/* ---------- estilos das telas novas ---------- */
const css = document.createElement("style");
css.textContent = `
.gv{display:none}
.gk{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:4px 0 14px}
.gk div{padding:13px 15px;border-radius:16px;background:var(--cbg,var(--pn));border:1px solid var(--ln2,var(--ln))}
.gk small{display:block;font-size:12px;font-weight:700;color:var(--mu)}.gk b{display:block;font-size:21px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums}
.gk .pos b{color:#22c55e}.gk .neg b{color:#ef4444}
.gcard{padding:14px 16px;border-radius:16px;background:var(--cbg,var(--pn));border:1px solid var(--ln2,var(--ln));margin-bottom:14px}
.gcard h4{font-size:14.5px;margin-bottom:10px;color:var(--tx)}
.ggrid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}.ggrid .gcard{margin-bottom:0}
.gbar{display:grid;grid-template-columns:140px 1fr 100px;gap:10px;align-items:center;font-size:13px;margin:7px 0}
.gbar i{display:block;height:10px;border-radius:6px;background:var(--y);min-width:2px}.gbar.r i{background:#ef4444}
.gbar span:last-child{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
.gtb{width:100%;border-collapse:collapse;font-size:13px}.gtb th{text-align:left;color:var(--mu);font-weight:700;padding:6px 8px;border-bottom:1px solid var(--ln2,var(--ln))}
.gtb td{padding:8px;border-bottom:1px solid var(--ln2,var(--ln));vertical-align:middle}.gtb td.v,.gtb th.v{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.gtb .neg{color:#ef4444}.gtb .pos{color:#22c55e}
.gx{padding:7px 10px;border-radius:10px;border:1px solid var(--ln2,var(--ln));font-size:12.5px;font-weight:700;background:var(--cbg2,transparent);color:var(--tx)}
.gx:hover{border-color:var(--y)}.gx.rm{color:#ef4444}
.gvz{color:var(--mu);font-size:13px;padding:6px 0}
.gir{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid var(--ln2,var(--ln))}
.gir .ft{width:56px;height:56px;border-radius:12px;object-fit:cover;flex:none;background:rgba(255,255,255,.06);display:grid;place-items:center;font-size:24px}
.gir img.ft:not(.cob){object-fit:contain;padding:4px}.gfoto img.pv[src*="/img/"]{object-fit:contain;padding:8px}.gir .nm{flex:1;min-width:0}.gir .nm b{display:block;font-size:14.5px}.gir .nm small{display:block;color:var(--mu);font-size:12.5px;margin-top:2px;line-height:1.4}
.gir.off{opacity:.5}.gtag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:800;background:rgba(212,170,92,.18);color:var(--y2);vertical-align:middle}
.gtag.oc{background:rgba(239,68,68,.18);color:#f87171}
.gbt{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
#gMdl .bx{width:min(600px,100%);max-height:92vh;overflow:auto}
.gfm label{display:block;font-size:12.5px;font-weight:800;color:var(--mu);margin:12px 0 5px}
.gfm input:not([type=checkbox]):not([type=file]),.gfm textarea,.gfm select,#gCard .ih input,#gCont input,#gCont select,#gBair input:not([type=checkbox]){width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--ln2,var(--ln));background:var(--mbg,#110505);color:var(--tx);font:inherit;font-size:14.5px}
#gCard .ih input,#gCont .ih input,#gCont .ih select{width:auto;flex:1 1 180px}
.gfm textarea{resize:vertical;min-height:64px}
.gfoto{display:flex;gap:14px;align-items:center}.gfoto .pv{width:110px;height:110px;border-radius:16px;object-fit:cover;flex:none;background:rgba(255,255,255,.06);display:grid;place-items:center;font-size:40px}
.gfoto .bt{display:flex;flex-direction:column;gap:6px;align-items:flex-start}.gfoto small{color:var(--mu);font-size:12px}
.gseg{display:inline-flex;padding:3px;border-radius:12px;border:1px solid var(--ln2,var(--ln));gap:3px}.gseg button{padding:8px 12px;border-radius:9px;font-weight:800;font-size:13px;color:var(--mu)}.gseg button.on{background:var(--y);color:#1a1205}
.grw{display:grid;gap:8px;margin-bottom:8px;align-items:center}
.grw.t3{grid-template-columns:1.3fr 110px 1.3fr 34px}.grw.b3{grid-template-columns:1.4fr 100px 1.4fr 34px}.grw.a3{grid-template-columns:1fr 1.6fr auto 34px}.grw.l2{grid-template-columns:1fr 120px 34px}
.gpz{padding:12px;border-radius:14px;border:1px solid var(--ln2,var(--ln));margin-bottom:10px}
.gbT{margin-bottom:12px}.gbT b{display:block;font-size:17px}.gbT small{color:var(--mu);font-size:13.5px}
.gpz .top2{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}.gpz .top2 input:not([type=checkbox]){flex:1 1 200px;width:auto!important}
.gprt{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto auto;gap:7px;align-items:center;margin-bottom:8px}.gprt small{color:var(--mu);font-size:12.5px;white-space:nowrap}.gx:disabled{opacity:.35;cursor:not-allowed}.gmais{margin-left:auto}.gfb{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.gfb .big{flex:1 1 200px;width:auto}
.gck{display:flex!important;align-items:center;gap:8px;font-size:13.5px;font-weight:700;color:var(--tx)!important;margin:0!important;white-space:nowrap}.gck input{width:18px;height:18px;accent-color:#16a34a}
.gerr{color:#f87171;font-size:13px;font-weight:700;margin-top:10px;min-height:16px}
.gdica{font-size:12.5px;color:var(--mu);line-height:1.5;margin-top:6px}
.gsum{display:flex;flex-wrap:wrap;gap:6px;padding:10px 14px;border-top:1px solid var(--ln2,var(--ln));font-size:13px;color:var(--mu)}.gsum span{padding:4px 9px;border-radius:999px;background:var(--cbg2,rgba(255,255,255,.05));border:1px solid var(--ln2,var(--ln))}
#gfFrame{display:block;width:100%;height:calc(100vh - 120px);min-height:620px;border:0;border-radius:16px;background:#0d0705}
#gToast{position:fixed;left:50%;bottom:22px;z-index:95;transform:translate(-50%,160%);padding:12px 18px;border-radius:14px;background:#16a34a;color:#fff;font-weight:800;font-size:14px;transition:transform .3s;box-shadow:0 10px 24px rgba(0,0,0,.3);max-width:92vw}
#gToast.on{transform:translate(-50%,0)}
#gaMapa{height:min(62vh,520px);border-radius:14px;margin:10px 0;border:1px solid var(--ln2,var(--ln));position:relative;z-index:0;background:#e8e2d6}
#gaMapa.pinta{cursor:crosshair}.gaFer{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gaFer .gx.on{background:#e30000;color:#fff;border-color:#e30000}
.gaF{display:grid;grid-template-columns:30px 1fr 110px 100px 70px 34px;gap:8px;align-items:center;margin-bottom:8px;padding:6px;border-radius:12px;border:2px solid transparent}
.gaF>input{min-width:0;width:100%!important;margin:0!important;box-sizing:border-box}.gaF .sw{position:relative;z-index:1;width:26px!important;min-width:0!important;height:26px;padding:0!important;flex:none}.gaF.on{border-color:var(--fc)}.gaF .sw{width:26px;height:26px;border-radius:8px;background:var(--fc);border:0;cursor:pointer}.gaF small{color:var(--mu);font-size:12px;text-align:center}
.gaH{display:grid;grid-template-columns:30px 1fr 110px 100px 70px 34px;gap:8px;font-size:12px;color:var(--mu);padding:0 6px}
.gaG{margin:8px 0 12px}.gaGrB{display:grid;gap:6px;margin:2px 0 4px}.gaGrB label{font-size:13.5px;font-weight:700}.gaGrB label small{font-weight:400;color:var(--mu)}.gaGrB input{max-width:200px}
.gaOn{display:flex;gap:10px;align-items:center;font-weight:700;margin:4px 0 8px}.gaOn input{width:20px;height:20px}
.gaLj{width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:#2b0803;border:2px solid #ffd90f;display:grid;place-items:center;font-size:16px}
@media(max-width:700px){.gaF,.gaH{grid-template-columns:30px 1fr 84px 70px 34px}.gaF small,.gaH .q{display:none}}
@media(max-width:700px){.ggrid{grid-template-columns:1fr}.gbar{grid-template-columns:100px 1fr 86px}.gfoto .pv{width:90px;height:90px}
 .grw.t3,.grw.b3{grid-template-columns:1fr 90px 34px}.grw.t3 .x3,.grw.b3 .x3{grid-column:1/3}.grw.a3{grid-template-columns:1fr 34px}.grw.a3>*:nth-child(2),.grw.a3>*:nth-child(3){grid-column:1/2}
 .gir{flex-wrap:wrap}.gir .gbt{flex:1 1 100%}#gfFrame{height:calc(100vh - 90px)}}
`;
document.head.appendChild(css);

/* ---------- telas (os botões do menu ficam no painel.html) ---------- */
$(".mn").insertAdjacentHTML("beforeend", `
<section id="gLoja" class="gv">
  <button class="btb" id="gbBair"><span><b>Área de entrega e taxas</b><small>Mapa com as faixas de entrega, igual ao iFood: a taxa sai do endereço do cliente</small></span><em aria-hidden="true">➜</em></button>
  <div id="glCorpo" class="gfm"><div class="vazio">Carregando…</div></div>
</section>
<section id="gCard" class="vw gv">
  <div class="ih"><input id="gcBusca" placeholder="Buscar no cardápio" aria-label="Buscar no cardápio"><button class="tb vm" id="gcCombo">+ Adicionar combo</button><button class="tb vm" id="gcNovo">+ Adicionar lanche ou prato</button><button class="tb" id="gcBeb">Bebidas</button><button class="tb" id="gcPartes">Partes do cardápio</button><button class="tb" id="iTudo2">Liberar tudo</button></div>
  <div class="inf"><b>Disponível</b> ou <b>Indisponível</b> muda na hora no cardápio de todos os clientes. Em <b>Editar</b> você troca nome, preço, itens, sabores e coloca <b>foto ou vídeo</b>. As setas mudam a ordem no cardápio.</div>
  <div id="gcLista"><div class="vazio">Carregando cardápio…</div></div>
</section>
<section id="gBair" class="vw gv">
  <div class="ih"><button class="tb" id="gbVolta">← Dados da loja</button></div>
  <div class="gpz" id="gaBox"><div class="gbT"><b>Área de entrega no mapa</b><small>O cliente marca a casa no mapa (pelo GPS ou pela rua e número) e a taxa da faixa onde ele está aparece sozinha. Cada quadradinho tem uns 110 metros.</small></div>
    <label class="gaOn"><input type="checkbox" id="gaOn"> Calcular a taxa pelo mapa</label>
    <div id="gaCorpo"><div class="gaFer"><button type="button" class="gx" data-gatool="mao">✋ Mover o mapa</button><button type="button" class="gx" data-gatool="pinta">✏️ Pintar com a faixa escolhida</button><button type="button" class="gx" data-gatool="apaga">🧽 Tirar da área</button><button type="button" class="gx" data-gatool="loja">🍔 Mudar o lugar da loja</button></div>
      <div id="gaMapa"></div><div class="gdica" id="gaDica"></div>
      <div class="gpz gaG"><label class="gaOn"><input type="checkbox" id="gaGr"> 🎁 Entrega grátis</label>
        <div id="gaGrB" class="gaGrB"><label for="gaGrMin">Só em pedidos a partir de R$ <small>(deixe em branco para todos os pedidos)</small></label><input id="gaGrMin" inputmode="decimal" placeholder="Ex.: 50,00"></div>
        <div class="gaFer" style="margin-top:8px"><span class="gdica" style="margin:0">Mudar todas as taxas de uma vez:</span><button type="button" class="gx" data-gamais="-1">− R$ 1</button><button type="button" class="gx" data-gamais="1">+ R$ 1</button></div></div>
      <div class="gaH"><span></span><span>Faixa</span><span>Taxa (R$)</span><span>Tempo (min)</span><span class="q">Quadros</span><span></span></div><div id="gaFx"></div>
      <button type="button" class="gx" id="gaAdd">Adicionar faixa</button></div>
    <div class="gerr" id="gaErr"></div><div class="gfb"><button class="big" id="gaSalva">Salvar área e taxas</button></div></div>
  <div class="inf" id="gbInf">Escreva o nome e a taxa de entrega. O cliente escolhe <b>Casa</b> e vê os bairros, ou <b>Condomínio</b> e vê os condomínios. A taxa já entra no total. Taxa <b>0</b> é entrega grátis.</div>
  <div id="gbLista"><div class="vazio">Carregando…</div></div>
  <div class="gerr" id="gbErr"></div>
  <div class="gfb"><button class="big" id="gbSalva">Salvar endereços e taxas</button></div>
</section>
<div id="gMdl" class="mdl"><div class="bx"><div class="mh"><h3 id="gMt"></h3><button class="xx" data-gx aria-label="Fechar">✕</button></div><div id="gMb" class="gfm"></div></div></div>
<div id="gToast" role="status"></div>`);

const VIEWS = { gcard: ["gCard", "gbCard", "Editar cardápio"], gloja: ["gLoja", "gbLoja", "Dados da loja"], gbair: ["gBair", "gbLoja", "Área de entrega e taxas"] };
const M0 = mostra;
mostra = function (v) {
  const g = VIEWS[v]; M0(g ? "__g" : v);
  Object.entries(VIEWS).forEach(([k, [s]]) => { $("#" + s).style.display = k === v ? "block" : "none"; });
  ["gbCard", "gbLoja"].forEach(b => $("#" + b).classList.toggle("on", !!g && g[1] === b));
  if (g) { VIEW = v; $("#vt").textContent = g[2]; ABRE[v](); }
};
$("#gbCard").onclick = () => mostra("gcard"); $("#gbLoja").onclick = () => mostra("gloja"); $("#gbBair").onclick = () => mostra("gbair"); $("#gbVolta").onclick = () => mostra("gloja");
const abreM = (t, h) => { $("#gMt").textContent = t; $("#gMb").innerHTML = h; $("#gMdl").classList.add("on"); $("#gMdl .bx").scrollTop = 0; };
const fechaM = () => $("#gMdl").classList.remove("on");
$("#gMdl").addEventListener("click", e => { if (e.target.id === "gMdl" || e.target.closest("[data-gx]")) fechaM(); });

/* =====================================================================
   CARDÁPIO (o cardápio inteiro agora é do painel; a planilha foi desligada)
   ===================================================================== */
let M = null, SALVO = false, BASE = null, IMGS = {}, FT = {}, PRONTO = false, baseP = null;
/* partes do cardápio: o dono cria, renomeia e muda a ordem (botão "Partes do cardápio"); ficam salvas junto com o cardápio */
const SEC_PADRAO = [["esp", "Combos"], ["art", "Artesanais"], ["cart", "Combos artesanais"], ["dia", "Lanches"], ["kik", "Hot dogs"], ["fds", "Pizzas tradicionais"], ["pes", "Pizzas especiais"], ["cpz", "Combos de pizza"], ["por", "Batatas"], ["mai", "Bebidas"]];
const SECS = () => M && Array.isArray(M.secoes) && M.secoes.length ? M.secoes.map(x => [x.k, x.n]) : SEC_PADRAO;
const MENU_VER = 2;   /* igual ao MENU_VER do index.html: cardápio salvo numa versão mais antiga é trocado pelo novo (bairros e dados da loja ficam) */
const secNome = s => (SECS().find(x => x[0] === s) || [, s])[1];
const naoPronto = () => { if (PRONTO) return false; alert("Aguarde um instante: o cardápio ainda está carregando. Se demorar, confira a internet e recarregue a página."); return true; };

/* lê o cardápio padrão e as fotos que já vêm no cardápio (abrindo o index.html escondido) */
function carregaBase() {
  if (baseP) return baseP;
  baseP = new Promise((ok, er) => {
    const f = document.createElement("iframe");
    f.src = "index.html?base=1"; f.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:-9px;top:-9px"; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    let n = 0; const tenta = () => {
      try { const w = f.contentWindow; if (w && w.MENU_BASE) { BASE = clone(w.MENU_BASE); IMGS = w.MENU_IMG || {}; f.remove(); ok(BASE); return; } } catch (e) { f.remove(); er(e); return; }
      if (++n > 120) { f.remove(); er(new Error("tempo")); return; } setTimeout(tenta, 150);
    };
    f.onload = tenta; document.body.appendChild(f);
  });
  baseP.catch(() => { baseP = null; });
  return baseP;
}
function usaMenu(m, salvo) { M = m; SALVO = salvo; PRONTO = true; montaCatalogo(); if (VIEW === "gcard") desenhaCard(); if (VIEW === "gbair") { abreBair(true); abreArea(true); } if (VIEW === "gloja" && !(document.activeElement && document.activeElement.closest("#glCorpo"))) abreLoja(); }
API.ouvirCardapio(m => {
  if (m && Array.isArray(m.pratos) && m.pratos.length && (+m.ver || 0) >= MENU_VER) { usaMenu(m, true); return; }
  if (m && Array.isArray(m.pratos) && m.pratos.length) {   /* versão antiga: cardápio novo + bairros e dados da loja que o dono já salvou */
    carregaBase().then(b => { const n = clone(b); /* bairros: os da versão 3 (08/12/2026) substituem os antigos */n.config = Object.assign({}, n.config, m.config || {}); n.ver = MENU_VER; usaMenu(n, true); })
      .catch(e => { console.warn(e); if (VIEW === "gcard") $("#gcLista").innerHTML = `<div class="vazio">Não consegui abrir o cardápio para editar. Recarregue a página.</div>`; });
    return;
  }
  if (SALVO && M) return; /* cache antigo: ignora */
  carregaBase().then(b => { if (!SALVO) usaMenu(clone(b), false); }).catch(e => { console.warn(e); if (VIEW === "gcard") $("#gcLista").innerHTML = `<div class="vazio">Não consegui abrir o cardápio para editar. Abra o painel pelo endereço do site (https://…/painel.html), não pelo arquivo do computador.</div>`; });
});
API.ouvirFotos(f => { FT = f || {}; if (VIEW === "gcard") desenhaCard(); });
const ehVideo = s => /^data:video|\.(mp4|webm)(\?|$)/i.test(s);
const fotoSrc = k => FT[k] || IMGS[k] || (/^(https:\/\/|img\/)/i.test(String(k || "")) ? k : "");
const fotoHtml = (k, cls) => { const s = fotoSrc(k); if (!s) return `<span class="${cls}">🍽️</span>`; return ehVideo(s) ? `<video class="${cls} cob" src="${esc(s)}" muted loop autoplay playsinline></video>` : `<img class="${cls}${/^img\//.test(k) ? "" : " cob"}" src="${esc(s)}" alt="" loading="lazy">`; };
const precoTxt = p => Array.isArray(p.tam) && p.tam.length ? p.tam.map(t => `${t[0]} ${R(t[1])}`).join(" · ") : R(p.p);

function montaCatalogo() {
  if (!M || typeof CATALOGO === "undefined") return;
  const L = [];
  SECS().forEach(([s, t]) => (M.pratos || []).filter(p => p.s === s && !p.oculto).forEach(p => {
    const tm = Array.isArray(p.tam) && p.tam.length ? p.tam : [["", p.p]];
    L.push({ cat: t, nome: p.n, preco: tm.map(x => R2(x[1])).join(" / "), tams: tm.map(x => x[0]), key: "Pratos|" + p.n, planilha: true });
  }));
  (M.bebidas || []).forEach(([g, its]) => (its || []).forEach(x => L.push({ cat: "Bebidas · " + g, nome: x[0], preco: R2(x[1]), key: "Bebidas|" + x[0], planilha: true })));
  CATALOGO.itens.splice(0, CATALOGO.itens.length, ...L);
  if (typeof desenhaRes === "function") desenhaRes();
}
async function salvaMenu(novo, msg) {
  if (naoPronto()) return false;
  novo.ver = MENU_VER;
  try { await API.salvarCardapio(novo); usaMenu(novo, true); msg && aviso(msg); return true; }
  catch (e) { console.warn(e); alert(erroTxt(e)); return false; }
}

/* ---------- lista do cardápio ---------- */
function abreCard() { if (!M) $("#gcLista").innerHTML = `<div class="vazio">Carregando cardápio…</div>`; carregaBase().then(() => { if (VIEW === "gcard") desenhaCard(); }).catch(() => {}); desenhaCard(); }
const bDisp = key => { const off = !!OFFP[key]; return `<button class="dsp${off ? "" : " lig"}" data-tg="${esc(key)}" aria-pressed="${!off}"><u class="chv"><s></s></u>${off ? "Indisponível" : "Disponível"}</button>`; };
const bSab = (nome, l) => l.length ? `<div class="sbx">${l.map(o => { const k = `Sabores|${nome}|${o}`; return `<button class="${OFFP[k] ? "off" : ""}" data-tg="${esc(k)}" title="${OFFP[k] ? "Acabou: toque para liberar" : "Toque se acabou hoje"}">${esc(o)}</button>`; }).join("")}</div>` : "";
const ABSAB = new Set();
function desenhaCard() {
  if (!M) return;
  const q = semAc($("#gcBusca").value.trim()), ok = t => !q || semAc(t).includes(q);
  let h = SECS().map(([s, tit]) => {
    const l = (M.pratos || []).map((p, i) => ({ p, i })).filter(x => x.p.s === s && (ok(x.p.n) || ok(x.p.d)));
    if (!l.length && q) return ""; const nf = l.filter(x => OFFP["Pratos|" + x.p.n]).length;
    return `<div class="grp"><h3>${esc(tit)}<small>${l.length} ${l.length === 1 ? "item" : "itens"}${nf ? `, ${nf} indisponível${nf > 1 ? "eis" : ""}`.replace("indisponíveleis", "indisponíveis") : ""}</small>${q ? "" : `<button class="gx gmais" data-gadd="${esc(s)}">+ Adicionar aqui</button>`}</h3>${l.map(({ p, i }, li) => { const sb = [...new Set((p.esc || []).flatMap(E => E[1] || []))];
      return `<div class="gir${OFFP["Pratos|" + p.n] ? " off" : ""}">${fotoHtml(p.img, "ft")}<div class="nm"><b>${esc(p.n)}${p.tag ? `<span class="gtag">${esc(p.tag)}</span>` : ""}</b><small>${esc(precoTxt(p))}${p.d ? " · " + esc(p.d) : ""}</small></div>
      <div class="gbt">${bDisp("Pratos|" + p.n)}${sb.length ? `<button class="gx" data-gsab="${esc(p.n)}">Sabores</button>` : ""}${q ? "" : `<button class="gx" data-gmv="${i}|-1" aria-label="Subir ${esc(p.n)}"${li ? "" : " disabled"}>↑</button><button class="gx" data-gmv="${i}|1" aria-label="Descer ${esc(p.n)}"${li < l.length - 1 ? "" : " disabled"}>↓</button>`}<button class="gx" data-gpe="${i}">Editar</button><button class="gx rm" data-gpx="${i}">Apagar</button></div></div>${ABSAB.has(p.n) ? bSab(p.n, sb) : ""}`; }).join("") || `<div class="gir"><div class="nm"><small>Nada aqui ainda. Esta parte só aparece para o cliente quando tiver algum item.</small></div></div>`}</div>`;
  }).join("");
  const beb = (M.bebidas || []).flatMap(([g, l]) => (l || []).map(x => ({ g, x }))).filter(({ g, x }) => ok(x[0]) || ok(g));
  if (beb.length || !q) h += `<div class="grp"><h3>Bebidas<small>${beb.length} itens</small></h3>${beb.map(({ g, x }) => `<div class="gir${OFFP["Bebidas|" + x[0]] ? " off" : ""}"><div class="nm"><b>${esc(x[0])}</b><small>${R(x[1])} · ${esc(g)}${x[2] && x[2].length ? " · " + esc(x[2].join(", ")) : ""}</small></div><div class="gbt">${bDisp("Bebidas|" + x[0])}${x[2] && x[2].length ? `<button class="gx" data-gsab="${esc(x[0])}">Sabores</button>` : ""}<button class="gx" data-gbeb>Editar</button></div></div>${ABSAB.has(x[0]) ? bSab(x[0], x[2] || []) : ""}`).join("")}</div>`;
  $("#gcLista").innerHTML = h || `<div class="vazio">Nada encontrado.</div>`;
}
window.redesenhaCard = () => { if (VIEW === "gcard") desenhaCard(); };
$("#gcBusca").oninput = desenhaCard;
$("#iTudo2").onclick = () => { if (confirm("Marcar todo o cardápio como disponível?")) { OFFP = {}; desenhaCard(); salvaOff({}); } };
function apagaPrato(i) { if (naoPronto()) return; const p = M.pratos[i]; if (!p || !confirm(`Apagar "${p.n}" do cardápio?\n\nSe acabou só por hoje, marque como Indisponível.`)) return;
  const m = clone(M), img = p.img; m.pratos.splice(i, 1); salvaMenu(m, `${p.n} saiu do cardápio`).then(ok => { if (ok) { fechaM(); API.apagarFoto(img).catch(() => {}); } }); }

/* ---------- fotos: reduz no próprio celular antes de salvar ---------- */
function reduzFoto(file) {
  return new Promise((ok, er) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const tenta = (Mx, q) => { const s = Math.min(1, Mx / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
        let d = c.toDataURL("image/webp", q); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", q); return d; };
      let d = tenta(720, .76); if (d.length > 200000) d = tenta(560, .68); if (d.length > 200000) d = tenta(440, .6);
      URL.revokeObjectURL(u); ok(d);
    };
    im.onerror = () => { URL.revokeObjectURL(u); er(new Error("Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.")); };
    im.src = u;
  });
}
/* vídeo: vira um clipe curto, mudo e leve (até 6 s), feito aqui mesmo no aparelho */
const lerURL = b => new Promise((ok, er) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = er; r.readAsDataURL(b); });
async function reduzVideo(file, anda) {
  if (file.size < 600000 && /mp4|webm/.test(file.type)) return lerURL(file);
  const tp = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp8", "video/webm"].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!tp) throw new Error("Este navegador não consegue preparar o vídeo. Use o Google Chrome, ou escolha um vídeo menor (até 600 KB).");
  const u = URL.createObjectURL(file), v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = u;
  try {
    await new Promise((ok, er) => { v.onloadeddata = ok; v.onerror = () => er(new Error("Não consegui abrir esse vídeo. Tente um vídeo MP4.")); setTimeout(() => er(new Error("O vídeo demorou demais para abrir. Tente outro.")), 20000); });
    for (const [lado, bps] of [[480, 750000], [360, 420000]]) {
      const s = Math.min(1, lado / Math.min(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * s / 2) * 2; c.height = Math.round(v.videoHeight * s / 2) * 2;
      const x = c.getContext("2d"), dur = Math.min(6, isFinite(v.duration) ? v.duration : 6); v.currentTime = 0; await v.play(); x.drawImage(v, 0, 0, c.width, c.height);
      const rec = new MediaRecorder(c.captureStream(24), { mimeType: tp, videoBitsPerSecond: bps }), P = []; rec.ondataavailable = e => e.data.size && P.push(e.data);
      const fim = new Promise(ok => rec.onstop = ok); rec.start(); const t0 = performance.now();
      await new Promise(ok => { const t = setInterval(() => { x.drawImage(v, 0, 0, c.width, c.height); const d = (performance.now() - t0) / 1000; anda && anda(Math.min(99, Math.round(d / dur * 100))); if (d >= dur) { clearInterval(t); ok(); } }, 40); });
      rec.stop(); await fim; v.pause(); const d = (await lerURL(new Blob(P, { type: tp.split(";")[0] })));
      if (d.length < 880000) return d;
    }
    throw new Error("O vídeo ficou pesado demais. Escolha um vídeo mais curto.");
  } finally { URL.revokeObjectURL(u); }
}

/* ---------- formulário de prato ---------- */
let FP = null;
const escTxt = l => (l || []).map(E => `${E[0]}${E[2] > 1 ? ` (até ${E[2]})` : ""}: ${(E[1] || []).join(", ")}`).join("\n");
const escLe = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(":"); if (i < 1) return null; let n = x.slice(0, i).trim(), mx = 1; const m = n.match(/\(\s*até\s*(\d)\s*\)\s*$/i); if (m) { mx = +m[1]; n = n.slice(0, m.index).trim(); } const l = lista(x.slice(i + 1)); return n && l.length ? [n, l, mx] : null; });
const adTxt = l => (l || []).map(x => `${x[0]}: ${R2(x[1])}`).join("\n");
const adLe = t => String(t || "").split("\n").map(x => x.trim()).filter(Boolean).map(x => { const i = x.lastIndexOf(":"), v = num(x.slice(i + 1)); return i > 0 && v >= 0 ? [x.slice(0, i).trim(), v] : null; });
const PADRAO = { esp: "burger", art: "artesanal", cart: "artesanal", dia: "burger", kik: "kikao", fds: "pizza", pes: "pizza", cpz: "pizza", por: "batata", mai: "refri" };
const proxCombo = () => { const n = (M.pratos || []).map(p => +(/^combo\s*0*(\d+)/i.exec(p.n) || [])[1] || 0); return "Combo " + (Math.max(0, ...n) + 1); };
function formPrato(i, sec) {
  if (naoPronto()) return;
  const p = i >= 0 ? clone(M.pratos[i]) : { s: sec || "dia", n: sec === "esp" ? proxCombo() : "", d: "", p: "", img: "" };
  FP = { i, p, fotoNova: "", removeFoto: false, esc: escTxt(p.esc), ad: adTxt(p.ad), modo: Array.isArray(p.tam) && p.tam.length ? "tam" : "un", tam: Array.isArray(p.tam) && p.tam.length ? p.tam.map(t => [t[0], t[1]]) : [["", ""], ["", ""]] };
  desenhaFP();
}
function leFP() {
  if (!$("#gpN")) return; const p = FP.p;
  p.s = $("#gpS").value; p.n = $("#gpN").value; p.d = $("#gpD").value; p.tag = $("#gpT").value;
  if (FP.modo === "un") p.p = $("#gpP").value; else FP.tam = $$("#gpTam .grw").map(r => [r.querySelector(".t1").value, r.querySelector(".t2").value]);
  FP.esc = $("#gpE").value; FP.ad = $("#gpAd").value;
}
function desenhaFP() {
  const p = FP.p, src = FP.fotoNova || (!FP.removeFoto && fotoSrc(p.img)) || "", propria = !!FP.fotoNova || (!FP.removeFoto && !!p.img && !/^img\//.test(p.img));
  const cb = p.s === "esp";
  abreM(FP.i >= 0 ? `Editar ${cb ? "combo" : "item"}` : cb ? "Adicionar combo" : "Adicionar ao cardápio", `
    <div class="gfoto">${src ? ehVideo(src) ? `<video class="pv" src="${esc(src)}" muted loop autoplay playsinline></video>` : `<img class="pv" src="${esc(src)}" alt="">` : `<span class="pv">🍽️</span>`}
      <div class="bt"><label class="tb vm" style="cursor:pointer">Escolher foto ou vídeo<input type="file" accept="image/*,video/*" id="gfFile" hidden></label>${propria ? `<button class="tb" id="gfRm">Tirar a foto e usar o desenho</button>` : ""}<small id="gfAnda">Foto ou vídeo curto (usamos até 6 segundos, sem som).</small></div></div>
    <label for="gpN">Nome</label><input id="gpN" value="${esc(p.n)}" maxlength="80" placeholder="${cb ? "Ex.: Combo 21" : "Ex.: X-salada"}">
    <label for="gpS">Parte do cardápio</label><select id="gpS">${SECS().map(([s, t]) => `<option value="${esc(s)}"${s === p.s ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>
    <label for="gpD">${cb ? "O que vem no combo" : "Descrição"}</label><textarea id="gpD" maxlength="300" placeholder="${cb ? "Ex.: 2 X-salada + batata P + PET 1,5 L" : "Ex.: Pão, hambúrguer, queijo, alface e tomate"}">${esc(p.d || "")}</textarea>${cb ? `<div class="gdica">Separe os itens com <b>+</b>. Enquanto não houver foto, o cardápio desenha o combo sozinho pelo que está escrito aqui.</div>` : ""}
    <label>Preço</label><div class="gseg"><button type="button" data-pm="un" class="${FP.modo === "un" ? "on" : ""}">Preço único</button><button type="button" data-pm="tam" class="${FP.modo === "tam" ? "on" : ""}">Vários tamanhos</button></div>
    ${FP.modo === "un" ? `<div style="margin-top:8px;max-width:180px"><input id="gpP" inputmode="decimal" aria-label="Preço" value="${p.p || p.p === 0 ? esc(typeof p.p === "number" ? R2(p.p) : p.p) : ""}" placeholder="0,00"></div>`
      : `<div id="gpTam" style="margin-top:8px">${FP.tam.map((t, k) => `<div class="grw l2"><input class="t1" value="${esc(t[0])}" placeholder="Tamanho (ex.: Média)"><input class="t2" inputmode="decimal" value="${t[1] === "" ? "" : esc(typeof t[1] === "number" ? R2(t[1]) : t[1])}" placeholder="0,00"><button type="button" class="gx rm" data-gtr="${k}" aria-label="Tirar tamanho">✕</button></div>`).join("")}</div><button type="button" class="gx" id="gpMaisT">Outro tamanho</button>`}
    <label for="gpE">O que o cliente precisa escolher (opcional)</label><textarea id="gpE" rows="3" placeholder="Refrigerante: Regente, Magistral, Tuchaua">${esc(FP.esc)}</textarea><div class="gdica">Uma escolha por linha: o nome, dois pontos e as opções separadas por vírgula. Para deixar escolher duas, escreva <b>(até 2)</b> antes dos dois pontos.</div>
    <label for="gpAd">Adicionais pagos (opcional)</label><textarea id="gpAd" rows="2" placeholder="Bacon: 4,00">${esc(FP.ad)}</textarea><div class="gdica">Um por linha: nome, dois pontos e o valor.</div>
    <label for="gpT">Selo na foto (opcional)</label><input id="gpT" value="${esc(p.tag || "")}" maxlength="30" placeholder="Ex.: Mais pedido">
    <div class="gerr" id="gfErr"></div>
    <div class="gfb"><button class="big" id="gpSalva">Salvar no cardápio</button>${FP.i >= 0 ? `<button class="tb" id="gpDel" style="color:var(--vet)">Apagar</button>` : ""}</div>`);
}
async function salvaPrato() {
  if (naoPronto()) return; leFP();
  const f = FP, p = f.p, err = t => { $("#gfErr").textContent = t; };
  const n = String(p.n || "").trim(); if (!n) return err("Escreva o nome.");
  if (p.s === "esp" && !String(p.d || "").trim()) return err("Escreva o que vem no combo. Ex.: 2 X-salada + batata P + PET 1,5 L");
  if ((M.pratos || []).some((x, k) => k !== f.i && x.s === p.s && semAc(x.n) === semAc(n))) return err("Já existe um item com esse nome nessa parte do cardápio.");
  const novo = { ...(f.i >= 0 ? clone(M.pratos[f.i]) : {}), s: p.s, n, d: String(p.d || "").trim(), img: p.img || "" }; ["tag", "p", "tam", "esc", "ad"].forEach(k => delete novo[k]);
  if (String(p.tag || "").trim()) novo.tag = String(p.tag).trim();
  if (f.modo === "un") { const v = num(p.p); if (!(v > 0)) return err("Confira o preço (ex.: 25,00)."); novo.p = v; }
  else {
    const t = f.tam.filter(x => String(x[0]).trim() || String(x[1]).trim()).map(x => [String(x[0]).trim(), num(x[1])]);
    if (!t.length) return err("Coloque pelo menos um tamanho com preço.");
    if (t.some(x => !x[0])) return err("Dê um nome para cada tamanho (ex.: Média).");
    if (t.some(x => !(x[1] > 0))) return err("Confira os preços dos tamanhos (ex.: 35,00).");
    novo.tam = t;
  }
  const E = escLe(f.esc), A = adLe(f.ad);
  if (E.includes(null)) return err("Confira as escolhas do cliente. Ex.: Refrigerante: Regente, Magistral");
  if (A.includes(null)) return err("Confira os adicionais. Ex.: Bacon: 4,00");
  if (E.length) novo.esc = E; if (A.length) novo.ad = A;
  const b = $("#gpSalva"); b.disabled = true; b.textContent = "Salvando…";
  try {
    const antiga = f.i >= 0 ? M.pratos[f.i].img : "";
    if (f.fotoNova) { const id = "foto_" + uid(); await API.salvarFoto(id, f.fotoNova); novo.img = id; }
    else if (f.removeFoto || !novo.img) novo.img = `img/${PADRAO[p.s] || "burger"}.webp`;
    const m = clone(M); if (f.i >= 0) m.pratos[f.i] = novo; else m.pratos.push(novo);
    if (await salvaMenu(m, "Salvo: o cardápio dos clientes já mudou")) { fechaM(); if (antiga && antiga !== novo.img) API.apagarFoto(antiga).catch(() => {}); return; }
  } catch (e) { console.warn(e); err(erroTxt(e)); }
  b.disabled = false; b.textContent = "Salvar no cardápio";
}

/* ---------- partes do cardápio: criar, renomear, ordenar e tirar ---------- */
let PF = null;
const contaSec = k => (M.pratos || []).filter(p => p.s === k).length;
function abrePartes() { if (naoPronto()) return; PF = SECS().map(([k, n]) => ({ k, n })); desenhaPF(); }
function lePF() { $$("#gMb .gprt").forEach((r, i) => { if (PF[i]) PF[i].n = r.querySelector("input").value; }); }
function desenhaPF() {
  abreM("Partes do cardápio", `<p class="mp">São os títulos do cardápio, na ordem em que o cliente vê. Parte sem nenhum item não aparece para ele.</p>
    ${PF.map((s, i) => { const n = contaSec(s.k), trava = s.k === "mai" || n > 0; return `<div class="gprt"><input value="${esc(s.n)}" maxlength="28" aria-label="Nome da parte" placeholder="Ex.: Açaí"><small>${s.k === "mai" ? "bebidas" : n === 1 ? "1 item" : n + " itens"}</small><button type="button" class="gx" data-pmv="${i}|-1" aria-label="Subir"${i ? "" : " disabled"}>↑</button><button type="button" class="gx" data-pmv="${i}|1" aria-label="Descer"${i < PF.length - 1 ? "" : " disabled"}>↓</button><button type="button" class="gx rm" data-pdel="${i}" aria-label="Tirar parte"${trava ? ` disabled title="${s.k === "mai" ? "As bebidas ficam aqui" : "Só dá para tirar uma parte vazia"}"` : ""}>✕</button></div>`; }).join("")}
    <button type="button" class="gx" id="gpaNova">+ Nova parte</button><div class="gdica">Para tirar uma parte que tem itens, apague os itens ou mude cada um para outra parte em Editar. Pizzas aceita meio a meio.</div>
    <div class="gerr" id="gfErr"></div><div class="gfb"><button class="big" id="gpaSalva">Salvar partes</button></div>`);
}
async function salvaPF() {
  lePF(); const l = PF.map(s => ({ k: s.k, n: String(s.n).trim() })), err = t => { $("#gfErr").textContent = t; };
  if (l.some(s => !s.n)) return err("Dê um nome para cada parte."); if (new Set(l.map(s => semAc(s.n))).size !== l.length) return err("Tem duas partes com o mesmo nome.");
  const m = clone(M); m.secoes = l; if (await salvaMenu(m, "Partes do cardápio salvas")) { PF = null; fechaM(); }
}
/* muda a ordem de um item dentro da parte dele */
async function moveItem(i, d) { if (naoPronto()) return; const m = clone(M), s = m.pratos[i].s; let j = i + d; while (m.pratos[j] && m.pratos[j].s !== s) j += d; if (!m.pratos[j]) return; [m.pratos[i], m.pratos[j]] = [m.pratos[j], m.pratos[i]]; await salvaMenu(m); }

/* ---------- bebidas e sobremesas (grupos → itens com preço e sabores) ---------- */
let GF = null;
function abreGrupos(k) { if (naoPronto()) return; GF = { k, gs: clone(M[k] || []).map(([g, its]) => [g, (its || []).map(x => [x[0], x[1], (x[2] || []).join(", ")])]) }; desenhaGF(); }
function leGF() { if (!$("#gMb .gpz")) return; GF.gs = $$("#gMb .gpz").map(b => [b.querySelector(".gg").value, [...b.querySelectorAll(".grw")].map(r => [r.querySelector(".t1").value, r.querySelector(".t2").value, r.querySelector(".x3").value])]); }
function desenhaGF() {
  const beb = GF.k === "bebidas";
  abreM(beb ? "Bebidas" : "🍟 Pastéis, batatas e sobremesas", `<p class="mp">Cada grupo é um bloco no cardápio (ex.: ${beb ? "Sucos, Refrigerantes, Água" : "Pastéis, Batata simples, Batata especial, Sobremesas"}). Em <b>sabores</b>, separe por vírgula: o cliente escolhe um.${beb ? "" : " O grupo com o nome <b>Sobremesas</b> aparece numa parte só dele no cardápio."}</p>
    ${beb ? `<div class="gdica">🥤 <b>Refrigerantes:</b> cada <b>tamanho</b> é uma linha (Lata, 1 L, 1,5 L, 2 L) com o seu preço. No campo <b>Sabores</b> da linha, escreva os sabores que você tem naquele tamanho, separados por vírgula (ex.: <i>Coca-Cola, Fanta, Magistral, Regente</i>). O cliente escolhe o sabor na hora de pedir. Se um sabor acabar no dia, toque em <b>Sabores</b> na lista do cardápio.</div>` : ""}
    ${GF.gs.map(([g, its], gi) => `<div class="gpz"><div class="top2"><input class="gg" value="${esc(g)}" placeholder="Nome do grupo"><button type="button" class="gx rm" data-ggdel="${gi}">Tirar grupo</button></div>
      ${its.map((x, ii) => `<div class="grw b3"><input class="t1" value="${esc(x[0])}" placeholder="Nome (ex.: Coca-Cola 1 L)"><input class="t2" inputmode="decimal" value="${x[1] === "" ? "" : esc(typeof x[1] === "number" ? R2(x[1]) : x[1])}" placeholder="0,00"><input class="x3" value="${esc(x[2])}" placeholder="${beb ? "Sabores deste tamanho (ex.: Coca-Cola, Fanta)" : "Sabores (opcional)"}"><button type="button" class="gx rm" data-gidel="${gi}|${ii}" aria-label="Tirar item">✕</button></div>`).join("")}
      <button type="button" class="gx" data-giadd="${gi}">Item neste grupo</button></div>`).join("")}
    <button type="button" class="gx" id="ggAdd">Novo grupo</button>
    <div class="gerr" id="gfErr"></div><div class="gfb"><button class="big" id="ggSalva">Salvar ${beb ? "bebidas" : "pastéis e batatas"}</button></div>`);
}
async function salvaGF() {
  leGF(); const err = t => { $("#gfErr").textContent = t; }, out = [];
  for (const [g, its] of GF.gs) {
    const l = its.filter(x => String(x[0]).trim() || String(x[1]).trim());
    if (!l.length) continue; if (!String(g).trim()) return err("Dê um nome para cada grupo.");
    const it = [];
    for (const x of l) { const n = String(x[0]).trim(), v = num(x[1]); if (!n) return err("Tem item sem nome no grupo " + g + "."); if (!(v > 0)) return err(`Confira o preço de "${n}".`); const fl = lista(x[2]); it.push(fl.length ? [n, v, fl] : [n, v]); }
    out.push([String(g).trim(), it]);
  }
  const m = clone(M); m[GF.k] = out; if (await salvaMenu(m, "Salvo: o cardápio dos clientes já mudou")) fechaM();
}

/* ---------- dados da loja ---------- */
const DIAS_S = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PAGS_P = [["Pix", "Pix"], ["Débito", "Cartão de débito"], ["Crédito", "Cartão de crédito"], ["Dinheiro", "Dinheiro"]];
const diaPag = (c, k, i) => { const d = c.pagDias && c.pagDias[k]; return !Array.isArray(d) || d.includes(i); };
(() => { const s = document.createElement("style"); s.textContent = ".gpd{border-collapse:collapse;width:100%;margin:6px 0 4px;font-size:13px}.gpd th{font-weight:800;padding:4px 2px;text-align:center}.gpd td{padding:6px 2px;text-align:center;border-top:1px solid rgba(127,127,127,.25)}.gpd td:first-child{text-align:left;font-weight:700;white-space:nowrap;padding-right:6px}.gpd input{width:22px;height:22px;accent-color:#16a34a;margin:0}"; document.head.appendChild(s); })();
/* ---------- temas do cardápio: Natal e Ano Novo (um por vez; muda na hora para todos os clientes) ---------- */
const TEMAS_P = [["natal", "Tema de Natal", "Neve caindo ao fundo, luzinhas e o gorro do Papai Noel na logo."], ["anonovo", "Tema de Ano Novo", "Fogos e brilhos dourados ao fundo, cores de festa e chapéu de Ano Novo na logo."]];
const temasHtml = at => `<div class="gtms">${TEMAS_P.map(([k, n, d]) => `<div class="gcard gtema${at === k ? " lig" : ""}"><span class="gtx"><h4>Tema do cardápio</h4><b>${n}</b><small>${d}</small></span>
    <button type="button" class="dsp${at === k ? " lig" : ""}" data-tema="${k}" aria-pressed="${at === k}" aria-label="${n}"><u class="chv"><s></s></u><span>${at === k ? "Ligado" : "Desligado"}</span></button></div>`).join("")}</div>`;
let temaIndo = false;
async function mudaTema(k) {
  if (naoPronto() || temaIndo) return; temaIndo = true; const n = TEMAS_P.find(x => x[0] === k)[1], novo = temaAtual() === k ? "" : k;
  let ok = false; try { ok = await salvaTema(novo, novo ? n + " ligado no cardápio" : n + " desligado"); } finally { temaIndo = false; } if (!ok) return;
  document.querySelectorAll("#glCorpo [data-tema]").forEach(b => { const l = b.dataset.tema === novo; b.classList.toggle("lig", l); b.setAttribute("aria-pressed", l); b.lastChild.textContent = l ? "Ligado" : "Desligado"; b.closest(".gtema").classList.toggle("lig", l); });
}
document.addEventListener("click", e => { const b = e.target.closest("#glCorpo [data-tema]"); if (b) mudaTema(b.dataset.tema); });
(() => { const s = document.createElement("style"); s.textContent = ".gtms{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:14px;margin-bottom:14px}.gtms .gcard{margin:0}.gtema{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.gtema .gtx{flex:1 1 200px}.gtema h4{margin:0 0 6px!important;color:var(--mu)!important;font-size:13px!important}.gtema b{display:block;font-size:16px}.gtema small{display:block;margin-top:3px;color:var(--mu);font-size:13px;line-height:1.45}.gtema .dsp{padding:12px 16px;font-size:14px;min-width:150px}"; document.head.appendChild(s); })();
const temaAtual = () => ((M && M.config) || {}).tema || "";
const salvaTema = (t, msg) => { const m = clone(M); m.config = { ...(m.config || {}), tema: t }; return salvaMenu(m, msg); };
function abreLoja() {
  if (!M) { carregaBase().catch(() => {}); return; } const c = M.config || {};
  $("#glCorpo").innerHTML = temasHtml(c.tema || "") + `<div class="lj">
    <div class="gcard"><h4>Contato e endereço</h4>
      <label for="glEnd">Endereço da loja</label><input id="glEnd" value="${esc(c.endereco || "")}" placeholder="Rua, número, bairro">
      <label for="glHr">Horário de funcionamento</label><input id="glHr" value="${esc(c.horario || "")}" maxlength="90" placeholder="Ex.: Terça a domingo, das 18h às 23h30">
      <label for="glZap">WhatsApp que recebe os pedidos</label><input id="glZap" inputmode="tel" value="${esc(String(c.whatsapp || "").replace(/^55/, ""))}" placeholder="92 9 0000-0000">
      <label for="glIg">Instagram (opcional)</label><input id="glIg" value="${esc(c.instagram || "")}" maxlength="60" placeholder="@vickburger">
      <label for="glAv">Aviso no topo do cardápio (opcional)</label><input id="glAv" value="${esc(c.aviso || "")}" maxlength="160" placeholder="Ex.: Hoje tem promoção de pizza"></div>
    <div class="gcard"><h4>Chave Pix</h4>
      <label for="glPix">Chave</label><input id="glPix" value="${esc((c.pix || {}).chave || "")}" placeholder="CPF, CNPJ, celular, e-mail ou chave aleatória">
      <label for="glPixN">Nome de quem recebe</label><input id="glPixN" value="${esc((c.pix || {}).nome || "")}">
      <label for="glPixB">Banco (opcional)</label><input id="glPixB" value="${esc((c.pix || {}).banco || "")}"><div class="gdica">O cliente que escolher Pix copia a chave direto no cardápio.</div></div>
    <div class="gcard larg"><h4>Formas de pagamento</h4><div class="gdica" style="margin-top:0">Marque o que a loja aceita em cada dia.</div>
      <div style="overflow-x:auto"><table class="gpd"><tr><th></th>${DIAS_S.map(d => `<th>${d}</th>`).join("")}</tr>${PAGS_P.map(([k, n]) => `<tr><td>${n}</td>${DIAS_S.map((d, i) => `<td><input type="checkbox" data-pd="${k}" data-di="${i}"${diaPag(c, k, i) ? " checked" : ""} aria-label="${n} ${d}"></td>`).join("")}</tr>`).join("")}</table></div>
      <div class="grw" style="grid-template-columns:1fr 1fr;max-width:420px"><div><label for="glTd">Taxa do débito (%)</label><input id="glTd" inputmode="decimal" value="${esc(R2(c.taxaDebito ?? 0))}"></div><div><label for="glTc">Taxa do crédito (%)</label><input id="glTc" inputmode="decimal" value="${esc(R2(c.taxaCredito ?? 0))}"></div></div><div class="gdica">Use 0 para não cobrar a maquininha do cliente.</div></div></div>
    <div class="gerr" id="glErr"></div><div class="gfb"><button class="big" id="glSalva" style="max-width:340px">Salvar dados da loja</button></div>`;
}
async function salvaLoja() {
  const err = t => { $("#glErr").textContent = t; }; err(""); if (naoPronto()) return;
  let z = $("#glZap").value.replace(/\D/g, ""); if (z.length === 10 || z.length === 11) z = "55" + z;
  if (!/^55\d{10,11}$/.test(z)) return err("Confira o WhatsApp: DDD e número (ex.: 92 9 0000-0000).");
  const td = num($("#glTd").value), tc = num($("#glTc").value);
  if (!(td >= 0) || !(tc >= 0) || td > 20 || tc > 20) return err("Confira as taxas da maquininha (entre 0 e 20%).");
  const m = clone(M); m.config = { ...(m.config || {}), whatsapp: z, endereco: $("#glEnd").value.trim() || (m.config || {}).endereco || "", horario: $("#glHr").value.trim(), instagram: $("#glIg").value.trim(), aviso: $("#glAv").value.trim(), taxaDebito: td, taxaCredito: tc };
  const chave = $("#glPix").value.trim(); m.config.pix = chave ? { chave, nome: $("#glPixN").value.trim(), banco: $("#glPixB").value.trim() } : null;
  const pd = {}; PAGS_P.forEach(([k]) => { pd[k] = [...document.querySelectorAll(`[data-pd="${k}"]`)].filter(x => x.checked).map(x => +x.dataset.di); });
  if (PAGS_P.every(([k]) => !pd[k].length)) return err("Deixe pelo menos uma forma de pagamento marcada.");
  m.config.pagDias = pd;
  await salvaMenu(m, "Dados da loja salvos: o cardápio já mudou");
}
/* usados pelo botão WhatsApp e pelo resumo do dia */
EDICOES.zapLoja = () => ((M && M.config) || {}).whatsapp || "";
EDICOES.salvaZap = async z => { if (naoPronto()) return false; const m = clone(M); m.config = { ...(m.config || {}), whatsapp: z }; return salvaMenu(m, "WhatsApp da loja salvo"); };
EDICOES.fotoDe = n => { const p = M && (M.pratos || []).find(x => semAc(x.n) === semAc(n)); return p ? fotoSrc(p.img) : ""; };

/* =====================================================================
   BAIRROS E TAXAS
   ===================================================================== */
let BF = null;
function abreBair(re) {
  if (!M) { $("#gbLista").innerHTML = `<div class="vazio">Carregando…</div>`; return; }
  if (re && BF && VIEW === "gbair" && document.activeElement && document.activeElement.closest && document.activeElement.closest("#gBair")) return; /* não atrapalha quem está digitando */
  BF = clone(M.locais || []).map(G => ({ g: G.g, c: !!G.c, l: (G.l || []).map(x => Array.isArray(x) ? [x[0], x[1]] : [x, G.t || 0]) }));
  /* sempre duas listas: bairros e condomínios */
  BF = [false, true].map(c => ({ c, g: (BF.find(G => G.c === c) || {}).g || (c ? "Condomínios" : "Bairros atendidos"), l: BF.filter(G => G.c === c).flatMap(G => G.l) })); BF.forEach(G => { if (!G.l.length) G.l.push(["", ""]); });
  desenhaBF();
}
function leBF() { if (!$("#gbLista .gpz")) return; BF = $$("#gbLista .gpz").map((b, i) => ({ g: BF[i].g, c: BF[i].c, l: [...b.querySelectorAll(".grw")].map(r => [r.querySelector(".t1").value, r.querySelector(".t2").value]) })); }
function desenhaBF() {
  $("#gbErr").textContent = "";
  $("#gbLista").innerHTML = BF.map((G, gi) => `<div class="gpz"><div class="gbT"><b>${G.c ? "Condomínios" : "Bairros"}</b><small>${G.c ? "Coloque só o nome do condomínio e a taxa. O cliente informa o bloco e o apartamento." : "O cliente informa a rua e o número da casa."}</small></div>
    ${G.l.map((x, ii) => `<div class="grw l2"><input class="t1" value="${esc(x[0])}" placeholder="${G.c ? "Nome do condomínio" : "Nome do bairro"}"><input class="t2" inputmode="decimal" value="${x[1] === "" ? "" : esc(typeof x[1] === "number" ? R2(x[1]) : x[1])}" placeholder="Taxa R$"><button type="button" class="gx rm" data-bidel="${gi}|${ii}" aria-label="Tirar">✕</button></div>`).join("")}
    <button type="button" class="gx" data-biadd="${gi}">Adicionar ${G.c ? "condomínio" : "bairro"}</button></div>`).join("");
}
async function salvaBF() {
  leBF(); const err = t => { $("#gbErr").textContent = t; }, out = [], vistos = new Set();
  for (const G of BF) {
    const l = G.l.filter(x => String(x[0]).trim() || String(x[1]).trim()); if (!l.length) continue;
    if (!String(G.g).trim()) return err("Dê um nome para cada grupo.");
    const it = [];
    for (const x of l) { const n = String(x[0]).trim(), t = String(x[1]).trim() === "" ? 0 : num(x[1]);
      if (!n) return err(`Tem local sem nome no grupo ${G.g}.`); if (!(t >= 0)) return err(`Confira a taxa de "${n}".`);
      if (vistos.has(semAc(n))) return err(`"${n}" aparece duas vezes. Cada local só pode aparecer uma vez.`); vistos.add(semAc(n)); it.push([n, t]); }
    const o = { g: String(G.g).trim(), l: it }; if (G.c) o.c = 1; out.push(o);
  }
  if (!out.length) return err("Deixe pelo menos um local de entrega.");
  const m = clone(M); m.locais = out; const b = $("#gbSalva"); b.disabled = true;
  if (await salvaMenu(m, "Endereços e taxas salvos: o cardápio já mostra")) { BF = null; abreBair(); }
  b.disabled = false;
}

/* =====================================================================
   ÁREA DE ENTREGA NO MAPA (area.js): faixas pintadas em quadradinhos, igual ao iFood
   ===================================================================== */
const GA_COR = ["#7c3aed", "#2563eb", "#059669", "#d97706", "#dc2626", "#db2777", "#0891b2", "#65a30d"];
let GA = null, GA_ON = true, GA_SEL = 0, GA_TOOL = "mao", GA_MAP = null, GA_LAY = null, GA_RECT = new Map(), GA_LJ = null, GA_MUDOU = false;
const gaCel = () => { const m = new Map(); GA.faixas.forEach((f, n) => String(f.c || "").split(";").forEach(k => { if (k) m.set(k, n); })); return m; };
let GA_C = new Map();
function abreArea(re) {
  if (!window.AREA) { $("#gaBox").innerHTML = `<div class="vazio">O arquivo area.js não carregou. Recarregue a página.</div>`; return; }
  if (re && GA && (GA_MUDOU || (document.activeElement && document.activeElement.closest && document.activeElement.closest("#gaBox")))) return; /* não apaga o que o dono está pintando ou digitando */
  const salvo = M && M.area, base = BASE && BASE.area;
  GA_ON = salvo !== false && !!(AREA.valida(salvo) || AREA.valida(base) || AREA.valida(AREA.PADRAO));
  GA = clone(AREA.valida(salvo) ? salvo : AREA.valida(base) ? base : AREA.PADRAO); GA_C = gaCel(); GA_MUDOU = false; if (GA_SEL >= GA.faixas.length) GA_SEL = 0;
  $("#gaOn").checked = GA_ON; const g = GA.gratis || {}; $("#gaGr").checked = !!g.on; $("#gaGrMin").value = +g.min ? R2(g.min) : ""; desenhaGA();
}
function leGA() { $$("#gaFx .gaF").forEach((r, n) => { const f = GA.faixas[n]; if (!f) return; f.km = r.querySelector(".t1").value.trim(); const t = r.querySelector(".t2").value.trim(); f.taxa = t === "" ? null : num(t); f.min = parseInt(r.querySelector(".t3").value, 10) || 0; }); }
function desenhaGA() {
  $("#gaGrB").style.display = $("#gaGr").checked ? "" : "none";
  $("#gaCorpo").style.display = GA_ON ? "" : "none"; $("#gbInf").innerHTML = GA_ON ? "<b>Com a área do mapa ligada, a lista de bairros abaixo não aparece para o cliente.</b> Ela só vale se você desligar o mapa." : "Escreva o nome e a taxa de entrega. O cliente escolhe <b>Casa</b> e vê os bairros, ou <b>Condomínio</b> e vê os condomínios. A taxa já entra no total. Taxa <b>0</b> é entrega grátis.";
  const qt = GA.faixas.map(() => 0); GA_C.forEach(n => qt[n]++);
  $("#gaFx").innerHTML = GA.faixas.map((f, n) => `<div class="gaF${n === GA_SEL ? " on" : ""}" style="--fc:${GA_COR[n % GA_COR.length]}"><button type="button" class="sw" data-gasel="${n}" aria-label="Pintar com esta faixa"></button><input class="t1" value="${esc(f.km)}" placeholder="Ex.: 1,5 km"><input class="t2" inputmode="decimal" value="${f.taxa == null ? "" : R2(f.taxa)}" placeholder="a combinar"><input class="t3" inputmode="numeric" value="${f.min || ""}" placeholder="min"><small>${qt[n]}</small><button type="button" class="gx rm" data-gadel="${n}" aria-label="Tirar faixa">✕</button></div>`).join("");
  $$("[data-gatool]").forEach(b => b.classList.toggle("on", b.dataset.gatool === GA_TOOL));
  const f = GA.faixas[GA_SEL]; $("#gaDica").innerHTML = GA_TOOL === "pinta" ? `Toque ou arraste nos quadradinhos para colocar na faixa <b>${esc(f ? f.km || "sem nome" : "")}</b>. Toque na cor ao lado de uma faixa para trocar.` : GA_TOOL === "apaga" ? "Toque ou arraste nos quadradinhos para tirar da área de entrega." : GA_TOOL === "loja" ? "Toque no mapa no lugar exato da loja." : "Arraste para mover o mapa. Taxa <b>0</b> = entrega grátis naquela faixa. Taxa em branco = <b>a combinar</b> pelo WhatsApp.";
  if (GA_ON) mapaGA();
}
function corCel(k) { const n = GA_C.get(k); return n == null ? null : GA_COR[n % GA_COR.length]; }
function pintaRect(k) {
  const c = corCel(k), r = GA_RECT.get(k);
  if (!c) { if (r) { r.remove(); GA_RECT.delete(k); } return; }
  if (r) { r.setStyle({ fillColor: c }); return; }
  const [i, j] = k.split(",").map(Number); const n = L.rectangle(AREA.limites(GA, i, j), { renderer: GA_MAP._gaR, weight: .5, color: "#fff", opacity: .6, fillColor: c, fillOpacity: .42, interactive: false }).addTo(GA_LAY); GA_RECT.set(k, n);
}
function mapaGA() {
  AREA.leaflet().then(() => {
    if (!GA_MAP) {
      GA_MAP = L.map("gaMapa", { preferCanvas: true }).setView(GA.loja, 14); GA_MAP.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>'); GA_MAP._gaR = L.canvas({ padding: .5 }); AREA.camada(L).addTo(GA_MAP);
      let desce = false; const mexe = e => { if (!desce || (GA_TOOL !== "pinta" && GA_TOOL !== "apaga")) return; const [i, j] = AREA.cel(GA, e.latlng.lat, e.latlng.lng), k = AREA.celK(i, j);
        const antes = GA_C.get(k); if (GA_TOOL === "pinta") GA_C.set(k, GA_SEL); else GA_C.delete(k); if (antes !== GA_C.get(k)) { GA_MUDOU = true; pintaRect(k); contaGA(); } };
      GA_MAP.on("mousedown", e => { desce = true; mexe(e); }); GA_MAP.on("mousemove", mexe); document.addEventListener("mouseup", () => { desce = false; });
      GA_MAP.on("click", e => { if (GA_TOOL === "loja") { GA.loja = { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }; GA_LJ.setLatLng(GA.loja); GA_MUDOU = true; aviso("Lugar da loja mudado. Toque em Salvar."); } else if (GA_TOOL === "pinta" || GA_TOOL === "apaga") { desce = true; mexe(e); desce = false; } });
      /* toque no celular: arrastar pinta */
      const el = $("#gaMapa"); const toque = ev => { if (GA_TOOL !== "pinta" && GA_TOOL !== "apaga") return; const t = ev.touches[0]; if (!t) return; ev.preventDefault(); const r = el.getBoundingClientRect(); desce = true; mexe({ latlng: GA_MAP.containerPointToLatLng([t.clientX - r.left, t.clientY - r.top]) }); desce = false; };
      el.addEventListener("touchstart", toque, { passive: false }); el.addEventListener("touchmove", toque, { passive: false });
    }
    if (GA_LAY) GA_LAY.remove(); GA_LAY = L.layerGroup().addTo(GA_MAP); GA_RECT = new Map(); GA_C.forEach((n, k) => pintaRect(k));
    if (GA_LJ) GA_LJ.remove(); GA_LJ = L.marker(GA.loja, { interactive: false, zIndexOffset: 900, icon: L.divIcon({ className: "", html: '<div class="gaLj">🍔</div>', iconSize: [0, 0] }) }).addTo(GA_MAP);
    const pin = GA_TOOL === "pinta" || GA_TOOL === "apaga"; pin ? GA_MAP.dragging.disable() : GA_MAP.dragging.enable(); $("#gaMapa").classList.toggle("pinta", GA_TOOL !== "mao");
    setTimeout(() => GA_MAP.invalidateSize(), 60);
  }).catch(() => { $("#gaDica").textContent = "Não consegui abrir o mapa. Confira a internet e abra esta tela de novo."; });
}
function contaGA() { const qt = GA.faixas.map(() => 0); GA_C.forEach(n => qt[n]++); $$("#gaFx .gaF small").forEach((e, n) => e.textContent = qt[n]); }
async function salvaGA() {
  const err = t => { $("#gaErr").textContent = t; }; err(""); leGA(); const m = clone(M);
  if (!GA_ON) m.area = false;
  else {
    if (!GA.faixas.length) return err("Deixe pelo menos uma faixa.");
    for (const f of GA.faixas) { if (!f.km) return err("Dê um nome para cada faixa (ex.: 1,5 km)."); if (f.taxa != null && !(f.taxa >= 0)) return err(`Confira a taxa da faixa ${f.km}.`); }
    const cs = GA.faixas.map(() => []); GA_C.forEach((n, k) => cs[n].push(k));
    if (!cs.some(l => l.length)) return err("Pinte pelo menos um quadradinho no mapa.");
    const gm = $("#gaGrMin").value.trim(), gv = gm === "" ? 0 : num(gm); if ($("#gaGr").checked && !(gv >= 0)) return err("Confira o valor mínimo para a entrega grátis.");
    m.area = { loja: GA.loja, ori: GA.ori, passo: GA.passo, gratis: { on: $("#gaGr").checked, min: gv || 0 }, faixas: GA.faixas.map((f, n) => ({ km: f.km, taxa: f.taxa == null ? null : f.taxa, min: f.min || 0, c: cs[n].join(";") })) };
  }
  const b = $("#gaSalva"); b.disabled = true;
  if (await salvaMenu(m, GA_ON ? "Área de entrega salva: o cardápio já calcula a taxa pelo mapa" : "Mapa desligado: o cardápio volta para a lista de bairros")) { GA_MUDOU = false; abreArea(); }
  b.disabled = false;
}

$("#gaOn").onchange = e => { GA_ON = e.target.checked; GA_MUDOU = true; desenhaGA(); };
$("#gaGr").onchange = () => { GA_MUDOU = true; $("#gaGrB").style.display = $("#gaGr").checked ? "" : "none"; };
$("#gaGrMin").oninput = () => { GA_MUDOU = true; };

/* ---------- abrir cada tela ---------- */
const ABRE = { gcard: abreCard, gloja: abreLoja, gbair: () => { carregaBase().then(() => { if (VIEW === "gbair" && !GA_MUDOU) abreArea(); }).catch(() => {}); abreBair(); abreArea(); } };
carregaBase().catch(() => {}); /* deixa o cardápio pronto antes do primeiro toque */

/* ---------- cliques ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.gadd) { formPrato(-1, d.gadd); return; }
  if (d.gmv) { const [i, x] = d.gmv.split("|").map(Number); moveItem(i, x); return; }
  if (d.pmv && PF) { lePF(); const [i, x] = d.pmv.split("|").map(Number); if (PF[i + x]) [PF[i], PF[i + x]] = [PF[i + x], PF[i]]; desenhaPF(); return; }
  if (d.pdel != null && PF) { lePF(); PF.splice(+d.pdel, 1); desenhaPF(); return; }
  if (d.gpe != null) { formPrato(+d.gpe); return; }
  if (d.gpx != null) { apagaPrato(+d.gpx); return; }
  if (d.gbeb != null) { abreGrupos("bebidas"); return; }
  if (d.gsab) { ABSAB.has(d.gsab) ? ABSAB.delete(d.gsab) : ABSAB.add(d.gsab); desenhaCard(); return; }
  if (d.pm && FP) { leFP(); FP.modo = d.pm; desenhaFP(); return; }
  if (d.gtr != null && FP) { leFP(); FP.tam.splice(+d.gtr, 1); if (!FP.tam.length) FP.tam.push(["", ""]); desenhaFP(); return; }
  if (d.ggdel != null && GF) { leGF(); if (GF.gs[+d.ggdel][1].some(x => String(x[0]).trim()) && !confirm("Tirar este grupo inteiro do cardápio?")) return; GF.gs.splice(+d.ggdel, 1); desenhaGF(); return; }
  if (d.gidel && GF) { leGF(); const [g, i] = d.gidel.split("|").map(Number); GF.gs[g][1].splice(i, 1); desenhaGF(); return; }
  if (d.giadd != null && GF) { leGF(); GF.gs[+d.giadd][1].push(["", "", ""]); desenhaGF(); setTimeout(() => { const r = $$(`#gMb .gpz`)[+d.giadd]; const l = r && r.querySelectorAll(".t1"); l && l.length && l[l.length - 1].focus(); }, 30); return; }
  if (d.bgdel != null && BF) { leBF(); if (!confirm("Tirar este grupo de locais de entrega?")) return; BF.splice(+d.bgdel, 1); desenhaBF(); return; }
  if (d.bidel && BF) { leBF(); const [g, i] = d.bidel.split("|").map(Number); BF[g].l.splice(i, 1); desenhaBF(); return; }
  if (d.biadd != null && BF) { leBF(); BF[+d.biadd].l.push(["", ""]); desenhaBF(); const r = $$("#gbLista .gpz")[+d.biadd]; const l = r && r.querySelectorAll(".t1"); l && l.length && l[l.length - 1].focus(); return; }
  if (d.gamais && GA) { leGA(); const v = +d.gamais; GA.faixas.forEach(f => { if (f.taxa != null) f.taxa = Math.max(0, Math.round((f.taxa + v) * 100) / 100); }); GA_MUDOU = true; desenhaGA(); aviso(`Todas as taxas ${v > 0 ? "subiram" : "baixaram"} R$ 1. Toque em Salvar para valer.`); return; }
  if (d.gatool) { if (GA) { leGA(); GA_TOOL = d.gatool; desenhaGA(); } return; }
  if (d.gasel != null && GA) { leGA(); GA_SEL = +d.gasel; if (GA_TOOL !== "pinta") GA_TOOL = "pinta"; desenhaGA(); return; }
  if (d.gadel != null && GA) { leGA(); const n = +d.gadel, qt = [...GA_C.values()].filter(x => x === n).length; if (qt && !confirm(`Tirar a faixa ${GA.faixas[n].km}? Os ${qt} quadradinhos dela saem da área de entrega.`)) return;
    GA.faixas.splice(n, 1); const nv = new Map(); GA_C.forEach((x, k) => { if (x !== n) nv.set(k, x > n ? x - 1 : x); }); GA_C = nv; if (GA_SEL >= GA.faixas.length) GA_SEL = Math.max(0, GA.faixas.length - 1); GA_MUDOU = true; desenhaGA(); return; }
  switch (b.id) {
    case "gaAdd": if (GA) { leGA(); GA.faixas.push({ km: "", taxa: null, min: 60, c: "" }); GA_SEL = GA.faixas.length - 1; GA_TOOL = "pinta"; GA_MUDOU = true; desenhaGA(); } return;
    case "gaSalva": salvaGA(); return;
    case "gcNovo": formPrato(-1, "dia"); return;
    case "gcCombo": formPrato(-1, "esp"); return;
    case "gcPartes": abrePartes(); return;
    case "gpaNova": if (PF) { lePF(); PF.push({ k: "p" + uid(), n: "" }); desenhaPF(); const l = $$("#gMb .gprt input"); l[l.length - 1].focus(); } return;
    case "gpaSalva": if (PF) salvaPF(); return;
    case "gcBeb": abreGrupos("bebidas"); return;
    case "gfRm": if (FP) { leFP(); FP.fotoNova = ""; FP.removeFoto = true; FP.p.img = `img/${PADRAO[FP.p.s] || "burger"}.webp`; FP.removeFoto = false; desenhaFP(); } return;
    case "gpMaisT": if (FP) { leFP(); FP.tam.push(["", ""]); desenhaFP(); } return;
    case "gpSalva": salvaPrato(); return;
    case "gpDel": if (FP && FP.i >= 0) apagaPrato(FP.i); return;
    case "ggAdd": if (GF) { leGF(); GF.gs.push(["", [["", "", ""]]]); desenhaGF(); } return;
    case "ggSalva": salvaGF(); return;
    case "glSalva": salvaLoja(); return;
    case "gbGrupo": if (BF) { leBF(); BF.push({ g: "", c: false, l: [["", ""]] }); desenhaBF(); } return;
    case "gbSalva": salvaBF(); return;
  }
});
document.addEventListener("change", async e => {
  if (e.target.id === "gpS" && FP) { leFP(); desenhaFP(); return; }
  if (e.target.id !== "gfFile" || !FP) return;
  const f = e.target.files && e.target.files[0]; if (!f) return; leFP(); const q = FP, b = $("#gpSalva"); b.disabled = true;
  try { const v = /^video\//.test(f.type), r = v ? await reduzVideo(f, n => { const a = $("#gfAnda"); a && (a.textContent = `Preparando o vídeo… ${n}%`); }) : await reduzFoto(f); if (FP !== q) return; leFP(); FP.fotoNova = r; FP.removeFoto = false; desenhaFP(); }
  catch (er) { if (FP === q) { $("#gfErr").textContent = er.message; $("#gfAnda").textContent = "Tente outro arquivo."; b.disabled = false; } }
});

if (typeof ligaMesas === "function") ligaMesas(API);
})();
