import assert from 'node:assert/strict';
import '../motor.js';
const M=globalThis.Motor, ok=(n,f)=>{try{f();console.log('ok  ',n)}catch(e){console.log('FALHA',n,'\n',e.message);process.exitCode=1}};
const perto=(a,b,t=.011)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
const mk=(l,c)=>{const s=M.vazio();s.ativos=[...l.map(([t,k,q,pm,p,al,st,max])=>M.limparAtivo({id:t,ticker:t,classe:k,qtd:q,pm,preco:p,alvo:al,status:st,max})),M.limparAtivo({id:'C',ticker:'C',classe:'caixa',qtd:c,preco:1,alvo:25})];return s};
const e0={aporte:0,dividendos:0,somar:true,queda:0,modo:'fila'};
ok('numero BR',()=>{for(const [a,b] of [['1.234,56',1234.56],['10.50',10.5],['1.234',1234],['R$ 3,9',3.9],['',null],['abc',null],['0.125',.125],['12',12],['1,2,3',null]])assert.equal(M.lerNumero(a),b,a)});
ok('gatilho exige os dois',()=>{
 let s=mk([['A','acao',100,10,12,20],['F','fii',1,100,100,20]],0);
 const g=(q,pm,p,cx,alvo=55)=>M.resumo(mk([['A','acao',q,pm,p,alvo]],cx)).por.A;
 assert.equal(g(600,100/1.15,100,40000).gatilho,true);            // 60% vs 55 +4, lucro 15
 assert.equal(g(600,95,100,40000).gatilho,false);           // só peso
 assert.equal(g(560,50,100,44000).gatilho,false);           // só lucro (56%)
 assert.equal(M.resumo(mk([['F','fii',600,50,100,20]],40000)).por.F.gatilho,false); assert.equal(M.resumo(mk([['F','fii',600,50,100,20]],40000)).por.F.sinal,'congelar')});
ok('venda respeita teto do caixa',()=>{const s=mk([['A','acao',720,50,100,40]],28000);const v=M.resumo(s).por.A.venda;assert.equal(v.limitada,true);assert.equal(v.qtd,20);
 const t=mk([['A','acao',700,50,100,40]],30000);assert.equal(M.resumo(t).por.A.venda.qtd,0)});
ok('degraus nas bordas',()=>{const d=M.REGRAS.degraus;assert.deepEqual([0,9.9,10,14.9,15,25,25.1,40].map(q=>M.degrauDe(q,d)),[-1,-1,0,0,1,1,2,2])});
ok('ordem por deficit e desempate por desconto',()=>{const L=[{t:'a',desvio:-3,desconto:1},{t:'b',desvio:-2.7,desconto:9},{t:'c',desvio:-2.4,desconto:50}];assert.equal(M.ordenar(L,.5).map(x=>x.t).join(''),'bac')});
ok('revisar fica fora',()=>{const s=mk([['A','acao',10,10,10,55,'revisar'],['F','fii',2,10,10,20]],50);const p=M.plano(s,{...e0,aporte:100});assert.equal(p.fila.length,1);assert.equal(p.fora[0].motivo,'Tese em revisão')});
ok('transbordo redireciona só o excesso do dividendo',()=>{const s=mk([['A','acao',500,10,100,55],['F','fii',200,100,100,20]],30000);const p=M.plano(s,{...e0,dividendos:1000});perto(p.redirecionado,700);assert.ok(p.passouTeto);
 const q=M.plano(s,{...e0,dividendos:1000,queda:12});assert.equal(q.redirecionado,0)});
ok('piso recomposto antes de comprar',()=>{const s=mk([['A','acao',700,100,100,55],['F','fii',160,100,100,20]],14000);const p=M.plano(s,{...e0,aporte:5000});perto(p.reserva,.15*105000-14000);assert.ok(p.verba+p.reserva===5000)});
ok('queda usa caixa sem furar piso',()=>{const s=mk([['A','acao',500,100,100,55],['F','fii',250,100,100,20]],25000);
 let p=M.plano(s,{...e0,queda:20,usoPct:35});perto(p.uso,8750); p=M.plano(s,{...e0,queda:30,usoPct:100,parcelas:1});perto(p.uso,10000);p=M.plano(s,{...e0,queda:30,usoPct:50,parcelas:3});perto(p.uso,4166.67);p=M.plano(s,{...e0,queda:12,usoPct:90});perto(p.usoPct,20)});
ok('execução conserva patrimônio, PM e caixa',()=>{const s=M.exemplo();const e={...e0,aporte:3000,dividendos:200};const p=M.plano(s,e);const it=p.fila.map(l=>({id:l.id,qtd:l.sug,preco:l.preco}));const n=M.executar(s,{aporte:3000,dividendos:200,itens:it});
 const a=M.resumo(s),b=M.resumo(n);perto(b.total,a.total+3200,.02);const k=n.ativos.find(x=>x.ticker==='KLBN4'),q=it.find(i=>i.id===k.id).qtd;perto(k.pm,(3600*4.2+q*3.95)/(3600+q),1e-9);assert.ok(q>0);perto(M.conferir(s,{aporte:3000,dividendos:200,itens:it}).caixa,b.blocos.caixa.valor)});
ok('sorteio: nunca gasta além, nunca fura teto/piso, conserva dinheiro',()=>{let x=7;const r=()=>(x=(x*16807)%2147483647)/2147483647;for(let i=0;i<4000;i++){const s=mk([['A','acao',Math.floor(r()*900),r()*50+1,r()*80+.5,r()*30,r()<.15?'revisar':'ok'],['B','acao',Math.floor(r()*900),r()*50+1,r()*80+.5,r()*25],['F','fii',Math.floor(r()*200),r()*100+5,r()*150+5,r()*20],['G','fii',Math.floor(r()*200),r()*100+5,r()*150+5,r()*10]],r()*40000);
 const e={aporte:r()<.2?0:r()*9000,dividendos:r()*900,somar:r()<.7,queda:r()<.5?0:r()*40,modo:r()<.5?'fila':'dividir',usoPct:r()*100,parcelas:1+Math.floor(r()*4)};const p=M.plano(s,e);const it=p.fila.map(l=>({id:l.id,qtd:l.sug,preco:l.preco}));const c=M.conferir(s,{aporte:e.aporte,dividendos:e.dividendos,itens:it});
 assert.ok(c.gasto<=p.verba+.02,'gasto>verba');assert.equal(c.erro,'');assert.ok(p.resto>=-.01);if(p.uso>0)assert.ok(c.caixa>=p.piso-.05,'piso');for(const l of p.fila){assert.ok(l.status==='ok');assert.ok(l.valor+l.sug*l.preco<=l.alvo/100*p.total+.02,'passou alvo')}
 for(const b of ['acao','fii'])if(c.gasto>0&&it.some(i=>i.qtd&&p.R.por[i.id].classe===b))assert.ok(c.depois[b]<=s.regras.blocos[b].max+.01);
 perto(c.depois.acao+c.depois.fii+c.depois.caixa,100,.001)}});
ok('dividendo, venda e estorno',()=>{let s=M.exemplo();const c0=M.resumo(s).blocos.caixa.valor;s=M.provento(s,{ativoId:'ex-HGLG11',valor:57.2});perto(M.resumo(s).blocos.caixa.valor,c0+57.2);const ev=s.eventos.at(-1).id;s=M.estornarProvento(s,ev);perto(M.resumo(s).blocos.caixa.valor,c0);
 s=M.vender(s,{ativoId:'ex-ITUB4',qtd:100,preco:40,custos:5});perto(M.resumo(s).blocos.caixa.valor,c0+3995);perto(s.eventos.at(-1).ganho,895);assert.equal(s.ativos[1].pm,31);assert.throws(()=>M.vender(s,{ativoId:'ex-HGLG11',qtd:1,preco:1}));assert.throws(()=>M.vender(s,{ativoId:'ex-ITUB4',qtd:9999,preco:1}))});
ok('JSON ida e volta',()=>{const s=M.exemplo();assert.deepEqual(M.limpar(JSON.parse(JSON.stringify(s))),s);assert.throws(()=>M.limpar({a:1}));M.limpar({ativos:[{ticker:'x',qtd:'zz'}],regras:null})});
ok('CSV ida e volta',()=>{const s=M.exemplo();const r=M.aplicarCSV(s,M.lerCSV(M.csvPosicoes(s)));assert.equal(r.novos,0);assert.equal(r.mudou,6);assert.deepEqual(r.s.ativos,s.ativos);assert.throws(()=>M.lerCSV('Ticker;Quantidade\nA;xx'))});
ok('sem caixa/zerada',()=>{const s=M.vazio();const p=M.plano(s,{...e0,aporte:1000});M.resumo(s);M.alertas(s,{pct:String,pp:String,q:String,r:String});const n=M.executar(s,{aporte:1000,dividendos:0,itens:[]});assert.equal(M.resumo(n).total,1000)});
ok('ajustar alvos',()=>{const s=M.exemplo();s.ativos[0].alvo=33;const n=M.ajustarAlvos(s);perto(n.ativos.reduce((t,a)=>t+a.alvo,0),100)});
ok('ciclo',()=>{const c={itens:[{id:'a',t:'x'}],ciclo:'2026-11',feitos:['a'],hist:[]};const v=M.virarCiclo(c,'2026-12');assert.deepEqual(v.feitos,[]);assert.equal(v.hist[0].n,1)});
const T=(x)=>Date.parse(x+'-03:00');
ok('cotação: horário do pregão e fechamento',()=>{
 assert.equal(M.deveCotar(T('2026-12-29T11:00'),0,6),true); assert.equal(M.deveCotar(T('2026-12-29T11:00'),0,0),false);
 const i=M.intervaloCotacao(6); assert.equal(M.deveCotar(T('2026-12-29T14:00'),T('2026-12-29T14:00')-(i-1)*6e4,6),false); assert.equal(M.deveCotar(T('2026-12-29T14:00'),T('2026-12-29T14:00')-i*6e4,6),true);
 assert.equal(M.deveCotar(T('2026-12-29T19:00'),T('2026-12-29T18:00'),6),true); assert.equal(M.deveCotar(T('2026-12-29T23:00'),T('2026-12-29T18:31'),6),false);
 assert.equal(M.deveCotar(T('2026-12-30T08:00'),T('2026-12-29T18:31'),6),false); assert.equal(M.deveCotar(T('2026-12-30T08:00'),T('2026-12-29T17:00'),6),true);
 assert.equal(M.deveCotar(T('2027-01-03T12:00'),T('2027-01-01T19:00'),6),false); assert.equal(M.deveCotar(T('2027-01-04T09:00'),T('2027-01-01T19:00'),6),false)});
ok('cotação: um mês inteiro aberto cabe na cota',()=>{for(const n of [1,3,6,10,15,20]){let u=0,g=0;for(let t=T('2026-10-01T00:00');t<T('2026-11-01T00:00');t+=6e4)if(M.deveCotar(t,u,n)){u=t;g+=n}assert.ok(g<=1000,n+': '+g)}});
ok('cotação aplicada',()=>{const s=M.exemplo();s.ativos[1].max=0;const c0=s.ativos.at(-1).qtd,r=M.aplicarCotacoes(s,[{ticker:'ITUB4',preco:42,max:45,em:'2026-12-29'},{ticker:'WEGE3',preco:12,max:60},{ticker:'XXXX3',preco:9}]);assert.equal(r.n,2);assert.equal(r.s.ativos[1].preco,42);assert.equal(r.s.ativos[1].max,45);assert.equal(r.s.ativos[1].pm,31);assert.equal(r.s.ativos[2].max,56);assert.equal(r.avisos[0].ticker,'WEGE3');assert.equal(r.s.ativos.at(-1).qtd,c0);assert.equal(M.limpar(JSON.parse(JSON.stringify(r.s))).ativos[1].maxAuto,true)});
