/* Dados desta loja para o Painel Lima Tech (o painel é o mesmo para todas as lojas).
   Mudou algo aqui? Aumente o "v" para o navegador buscar a versão nova. */
window.LOJA = {
  id: "vickburger",                      // nome da pasta e da loja no banco (Firebase: lojas/vickburger)
  nome: "Vick Burger",
  curto: "Vick Burger",       // usado no "Bom dia, ...!"
  de: "da", em: "na",             // "painel da ...", "obrigado por pedir na ..."
  email: "vicklanche@gmail.com",     // e-mail que já aparece no login
  preparo: "já vai pra chapa! 🔥🍔",  // mensagem de pedido aceito
  fontes: "https://fonts.googleapis.com/css2?family=Lobster&family=Alfa+Slab+One&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap",
  v: 1,
  /* plaquinha da mesa com a identidade da loja (QR Code do cardápio) */
  placa: async function (k, { carregaImg, caixa, linkPlaca, PLW, PLH }) {
  if(typeof qrcode!=="function") throw new Error("qr");
  const [logo,pizza,burger]=await Promise.all(["logo-vick","pizza","burger"].map(n=>carregaImg(`img/${n}.webp`)));
  try{ await Promise.all([document.fonts.load('100px "Lobster"',"Faça Mesa 0123456789"),document.fonts.load('100px "Alfa Slab One"',"MESA 0123456789"),document.fonts.load('800 40px "Plus Jakarta Sans"',"câmera")]); }catch(e){}
  const c=document.createElement("canvas"); c.width=PLW; c.height=PLH; const x=c.getContext("2d"), M=PLW/2;
  /* raios da logo em cima, preto com neon embaixo */
  x.fillStyle="#f5278f"; x.fillRect(0,0,PLW,PLH); x.fillStyle="rgba(255,130,194,.5)"; for(let i=0;i<24;i++){ x.beginPath(); x.moveTo(M,330); x.arc(M,330,1700,i*Math.PI/12,(i+.5)*Math.PI/12); x.fill(); }
  x.fillStyle="#12040c"; x.beginPath(); x.moveTo(0,640); x.lineTo(PLW,560); x.lineTo(PLW,PLH); x.lineTo(0,PLH); x.fill(); x.strokeStyle="#fff"; x.lineWidth=12; x.beginPath(); x.moveTo(-10,641); x.lineTo(PLW+10,559); x.stroke();
  x.imageSmoothingQuality="high"; x.textAlign="center"; x.textBaseline="alphabetic";
  x.shadowColor="rgba(90,0,46,.5)"; x.shadowBlur=24; x.shadowOffsetY=12; const lh=500, lw=lh*logo.naturalWidth/logo.naturalHeight; x.drawImage(logo,M-lw/2,26,lw,lh); x.shadowColor="transparent"; x.shadowBlur=0; x.shadowOffsetY=0;
  const tx=(t,y,s,cor,f,mx)=>{ x.font=`${f||"400"} ${s}px ${f?'"Plus Jakarta Sans",Arial':'"Lobster","Arial Black",Arial'}, sans-serif`; x.fillStyle=cor; x.fillText(t,M,y,mx||PLW-110); };
  x.shadowColor="#ff3fa4"; x.shadowBlur=34; tx("Faça seu pedido aqui",735,122,"#fff"); x.shadowColor="transparent"; x.shadowBlur=0;
  /* comida dos lados, atrás do QR */
  x.drawImage(pizza,-70,900,400,400*pizza.naturalHeight/pizza.naturalWidth); x.drawImage(burger,PLW-335,930,400,400*burger.naturalHeight/burger.naturalWidth);
  /* QR Code */
  const Q=540, qx=M-Q/2, qy=800; x.shadowColor="#ff3fa4"; x.shadowBlur=40; x.fillStyle="#f5278f"; caixa(x,qx-16,qy-16,Q+32,Q+32,58); x.fill(); x.shadowColor="transparent"; x.shadowBlur=0;
  x.fillStyle="#fff"; caixa(x,qx,qy,Q,Q,44); x.fill();
  const q=qrcode(0,"M"); q.addData(linkPlaca(k)); q.make(); const n=q.getModuleCount(), md=Math.floor(Q/(n+6)), q0=Math.round(M-md*n/2), q1=Math.round(qy+Q/2-md*n/2); x.fillStyle="#12040c";
  for(let r=0;r<n;r++) for(let l=0;l<n;l++) if(q.isDark(r,l)) x.fillRect(q0+l*md,q1+r*md,md,md);
  /* número da mesa */
  const t="MESA "+k; x.font='400 92px "Alfa Slab One","Arial Black",Arial'; const w=Math.max(430,Math.min(PLW-160,x.measureText(t).width+120));
  x.fillStyle="#f5278f"; x.strokeStyle="#fff"; x.lineWidth=8; caixa(x,M-w/2,1378,w,128,64); x.fill(); x.stroke(); x.fillStyle="#fff"; x.fillText(t,M,1476,w-80);
  tx("Aponte a câmera do celular e peça sem sair da mesa!",1578,38,"#fff","800");
  return c; }
};
