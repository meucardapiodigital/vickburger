/* =====================================================================
   A VICK NA MOTO  (personagem da logo da Vick Burger)
   A menina sai da própria logo, em 3 peças (corpo, pizza e hambúrguer);
   a moto é desenho vetorial no mesmo traço. VICK.moto() devolve o HTML.
   Usada na abertura, no topo dos combos e no aviso "Saiu para entrega".
   ===================================================================== */
(() => {
"use strict";
const L = 'stroke="#1d0610" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"';
/* contorno geral da moto: desenhado antes, em branco e mais grosso, para virar "adesivo" como na logo */
const FORMAS = {
  guidao: "M-2 286Q60 268 110 288M372 286Q310 268 260 288",
  pernaE: "M130 318Q58 322 48 372 44 414 70 436L66 486 112 486 122 430z", pernaD: "M240 318Q312 322 322 372 326 414 300 436L304 486 258 486 248 430z",
  escudo: "M112 330Q185 352 258 330 282 398 254 462 234 502 185 504 136 502 116 462 88 398 112 330z",
  roda: "M157 470a28 34 0 0 1 56 0v66a28 34 0 0 1-56 0z",
  farolete: "M80 298Q80 258 130 250 185 241 240 250 290 258 290 298 286 330 240 344 185 356 130 344 84 330 80 298z"
};
const borda = `<g fill="#fff" stroke="#fff" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">${Object.entries(FORMAS).map(([k, d]) => `<path d="${d}"${k === "guidao" ? ' fill="none" stroke-width="32"' : ""}/>`).join("")}<circle cx="-12" cy="238" r="17"/><circle cx="382" cy="238" r="17"/><path d="M8 282-10 244M362 282 380 244" stroke-width="18"/></g>`;
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="vkR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7cc0"/><stop offset=".42" stop-color="#f5278f"/><stop offset="1" stop-color="#a9085a"/></linearGradient>
<linearGradient id="vkR2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e01a80"/><stop offset="1" stop-color="#8f064b"/></linearGradient>
<linearGradient id="vkC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#c9bec6"/><stop offset="1" stop-color="#7c6f79"/></linearGradient>
<radialGradient id="vkF" cx=".42" cy=".36" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff4c4"/><stop offset="1" stop-color="#ffc94d"/></radialGradient>
<radialGradient id="vkG"><stop offset="0" stop-color="#fff6cf" stop-opacity=".8"/><stop offset=".35" stop-color="#ffe08a" stop-opacity=".3"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs></svg>`;
const perna = (d, m) => `<g${m ? ' transform="translate(370 0) scale(-1 1)"' : ""}><path d="${FORMAS.pernaE}" fill="url(#vkR2)" ${L}/><path d="M66 352Q78 338 104 336" stroke="#ff8cc6" stroke-width="7" fill="none" stroke-linecap="round" opacity=".8"/><path d="M64 438h56l-4 48q0 8-8 8H62q-9 0-8-9z" fill="#1d0610" ${L}/><path d="M66 446h48" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>`;
const svg = () => `<svg class="vkS" viewBox="-45 -14 460 604" aria-hidden="true">
<ellipse class="vkSo" cx="185" cy="570" rx="128" ry="15" fill="#000" opacity=".45"/>
${borda}<image class="vkB" href="img/vick-borda.webp" x="-10" y="-10" width="374" height="344"/>
<image href="img/vick-corpo.webp" width="354" height="324"/>
<g class="vkOl"><path d="M163 101q4-9 14-9 10 0 13 12 0 12-13 12-12 0-14-15z" fill="#eda67b"/><path d="M162 104q5 11 15 11 9 0 14-9M162 104l-5-3M166 110l-5 2" fill="none" stroke="#1d0610" stroke-width="3.400" stroke-linecap="round"/><path d="M204 103q2-11 13-11 9 0 11 10-1 12-12 13-11-1-12-12z" fill="#eda67b"/><path d="M205 105q4 10 12 10 8-1 12-11M229 103l5-3M225 110l5 2" fill="none" stroke="#1d0610" stroke-width="3.400" stroke-linecap="round"/></g>
<image class="vkP" href="img/vick-pizza.webp" width="354" height="324"/><image class="vkH" href="img/vick-burger.webp" width="354" height="324"/>
${perna()}${perna(0, 1)}
<g class="vkRd"><path d="${FORMAS.roda}" fill="#1b1018" ${L}/><svg x="160" y="440" width="50" height="126" viewBox="160 440 50 126"><g class="vkTr" stroke="#6b5263" stroke-width="5" stroke-linecap="round" fill="none"><path d="M166 478l19 8 19-8M166 496l19 8 19-8M166 514l19 8 19-8M166 532l19 8 19-8M166 550l19 8 19-8M166 460l19 8 19-8"/></g></svg></g>
<rect x="66" y="484" width="238" height="15" rx="7.500" fill="#2a1a24" ${L}/>
<path d="${FORMAS.escudo}" fill="url(#vkR)" ${L}/><path d="M120 344Q104 400 128 456 146 490 185 492 224 490 242 456 266 400 250 344" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
<path d="M116 372q-4 34 8 62" stroke="#ffc0de" stroke-width="8" fill="none" stroke-linecap="round" opacity=".75"/>
<text x="185" y="422" text-anchor="middle" font-family="Lobster,cursive" font-size="64" fill="#fff" stroke="#1d0610" stroke-width="11" paint-order="stroke" stroke-linejoin="round">Vick</text>
<path transform="translate(185 436) scale(.72)" d="M0 9C-3-3-20-2-18 12-16 24-4 29 0 36 4 29 16 24 18 12 20-2 3-3 0 9z" fill="#fff"/>
<path d="M139 496q2-34 46-36 44 2 46 36l-8 16q-38-12-76 0z" fill="url(#vkR)" ${L}/><path d="M152 482q8-12 26-13" stroke="#ffc0de" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="${FORMAS.guidao}" fill="none" stroke="#1d0610" stroke-width="19" stroke-linecap="round"/><path d="${FORMAS.guidao}" fill="none" stroke="url(#vkC)" stroke-width="8"/>
<g fill="#2a1a24" ${L}><rect x="-16" y="274" width="54" height="24" rx="12" transform="rotate(-7 10 286)"/><rect x="332" y="274" width="54" height="24" rx="12" transform="rotate(7 360 286)"/></g>
<path d="M8 282-10 246M362 282 380 246" stroke="#1d0610" stroke-width="8" stroke-linecap="round"/><g fill="#cfe9f7" ${L}><circle cx="-12" cy="238" r="17"/><circle cx="382" cy="238" r="17"/></g><path d="M-20 238q2-8 9-9M374 238q2-8 9-9" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="${FORMAS.farolete}" fill="url(#vkR)" ${L}/><path d="M98 284q8-18 40-22 24-3 46-3" stroke="#ffc0de" stroke-width="8" fill="none" stroke-linecap="round" opacity=".85"/>
<g fill="#ffab2e" ${L}><ellipse cx="109" cy="306" rx="15" ry="11"/><ellipse cx="261" cy="306" rx="15" ry="11"/></g>
<circle class="vkGl" cx="185" cy="302" r="92" fill="url(#vkG)"/><circle cx="185" cy="302" r="42" fill="url(#vkC)" ${L}/><circle cx="185" cy="302" r="31" fill="url(#vkF)" stroke="#1d0610" stroke-width="4"/><path d="M166 296q4-13 17-16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
</svg>`;
const CSS = `
.vk{position:relative;display:block;transform-origin:50% 96%}.vkS{display:block;width:100%;height:auto;overflow:visible}
.vk>.vkM{display:block;transform-origin:50% 96%;animation:vkMotor .22s linear infinite}
@keyframes vkMotor{0%,100%{transform:translateY(0)}50%{transform:translateY(-.6%) rotate(.25deg)}}
.vkOl{opacity:0;animation:vkPisca 4.2s linear infinite}@keyframes vkPisca{0%,91%,96%,100%{opacity:0}92%,95%{opacity:1}}
.vkP{transform-box:view-box;transform-origin:68px 224px;animation:vkPz 2.6s ease-in-out infinite}@keyframes vkPz{0%,100%{transform:rotate(-2.4deg)}50%{transform:rotate(2deg)}}
.vkH{transform-box:view-box;transform-origin:256px 252px;animation:vkHb 2.6s ease-in-out -1.3s infinite}@keyframes vkHb{0%,100%{transform:rotate(1.800deg)}50%{transform:rotate(-2deg)}}
.vkGl{transform-box:fill-box;transform-origin:50% 50%;animation:vkGl 1.8s ease-in-out infinite}@keyframes vkGl{50%{transform:scale(1.14);opacity:.75}}
.vkTr{animation:vkTr .28s linear infinite}@keyframes vkTr{to{transform:translateY(18px)}}
.vkFu{position:absolute;bottom:2%;width:30%;height:22%;pointer-events:none}.vkFu i{position:absolute;bottom:0;width:52%;aspect-ratio:1;border-radius:50%;background:radial-gradient(closest-side,rgba(255,235,246,.8),rgba(255,205,231,.4) 50%,rgba(255,190,222,0));opacity:0;animation:vkFu 1.9s ease-out infinite}
.vkFu.e{left:-3%}.vkFu.d{right:-3%;transform:scaleX(-1)}.vkFu i:nth-child(2){animation-delay:.62s}.vkFu i:nth-child(3){animation-delay:1.24s}
@keyframes vkFu{0%{opacity:0;transform:translate(90%,10%) scale(.3)}25%{opacity:.8}100%{opacity:0;transform:translate(-30%,-70%) scale(1.5)}}
.vkR{display:inline-block;width:1.55em;height:1.55em;border-radius:50%;background:#fff url(img/vick-corpo.webp) 47% 1%/205% auto no-repeat;box-shadow:0 0 0 2px #fff;vertical-align:middle;flex:none}`;
const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
/* as cores (degradês) ficam numa peça só da página: as outras usam de lá mesmo depois que a abertura some */
const poeDefs = () => { if (document.getElementById("vkR")) return; const d = document.createElement("div"); d.innerHTML = DEFS; document.body.appendChild(d.firstElementChild); };
window.VICK = {
  moto(fumaca) { poeDefs(); return `<div class="vk"><div class="vkM">${svg()}</div>${fumaca ? '<div class="vkFu e"><i></i><i></i><i></i></div><div class="vkFu d"><i></i><i></i><i></i></div>' : ""}</div>`; },
  rosto: '<i class="vkR" aria-hidden="true"></i>'
};
})();
