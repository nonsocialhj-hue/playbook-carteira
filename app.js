/* Playbook de Carteira: telas em React. Os cálculos ficam em motor.js. */
{
const { useState, useEffect, useRef, useMemo, useCallback, createContext, useContext } = React;
const html = htm.bind(React.createElement);
const M = window.Motor;

/* ---------- formatos ---------- */
const nf = (min, max) => { const f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }); return (v) => f.format(Math.abs(v) < 0.5 * 10 ** -max ? 0 : v); };
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const f2 = nf(2, 2), f1 = nf(1, 1), fq = nf(0, 6), fe = nf(0, 6);
const F = { r: (v) => reais.format(Math.abs(v) < 0.005 ? 0 : v), pct: (v) => f1(v) + '%', pp: (v) => f1(Math.abs(v)) + ' p.p.', q: fq };
const sinalPct = (v) => (v > 0.05 ? '+' : '') + f1(v).replace('-', '−') + '%';
const sinalPp = (v) => (v > 0.05 ? '+' : '') + f1(v).replace('-', '−') + ' p.p.';
const dataBR = (d) => d.split('-').reverse().join('/');
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesBR = (d) => `${MES[+d.slice(5, 7) - 1]}/${d.slice(2, 4)}`;
const cicloBR = (c) => (c.includes('T') ? `${c.slice(6)}º trimestre de ${c.slice(0, 4)}` : mesBR(c));

/* ---------- guardar neste navegador ---------- */
const CH = 'playbook-carteira:v1', CH_ANT = CH + ':anterior', CH_SYNC = CH + ':sync', CH_UI = CH + ':ui';
let discoOk = true;
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); discoOk = true; } catch { discoOk = false; } };
const apagar = (k) => { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } };
const usar = async (nome) => { try { return (await window.claude?.use?.(nome)) || null; } catch { return null; } };

/* rascunhos de formulário: sobrevivem a uma atualização da página */
const rasc = {};
const useRasc = (k, ini) => { const [v, set] = useState(() => (k in rasc ? rasc[k] : ini)); rasc[k] = v; return [v, set]; };
const limparRasc = (prefixo) => { for (const k of Object.keys(rasc)) if (k.startsWith(prefixo)) delete rasc[k]; };

const App$ = createContext(null);
const useApp = () => useContext(App$);

/* ---------- peças ---------- */
const TRACOS = {
  mais: 'M8 3v10M3 8h10', menos: 'M3.5 8h9', pausa: 'M6 4v8M10 4v8', alerta: 'M8 4v5M8 11.6v.2', vender: 'M4 12 12 4M6 4h6v6', x: 'M4 4l8 8M12 4l-8 8',
  desfazer: 'M6 3 3 6l3 3M3 6h6a3.5 3.5 0 0 1 0 7H6', lapis: 'M3 13l.7-3L10.5 3.2l2.3 2.3L6 12.3zM9 4.7 11.3 7', lixo: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5 5 13h6l.5-8.5', moeda: 'M8 2.5v11M10.8 5C10 4 6 3.6 5.6 5.9 5.3 8.6 11 7.300 10.700 10.300 10.300 12.700 6 12.400 5 11', certo: 'M3 8.500 6.500 12 13 4.500',
};
const Icone = ({ n, c = 'size-4' }) => html`<svg viewBox="0 0 16 16" className=${c + " shrink-0"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${TRACOS[n]} /></svg>`;

const Btn = ({ forte, nu, mini, className = '', children, ...p }) => html`<button type="button" className=${`btn ${forte ? 'btn-forte' : ''} ${nu ? 'btn-nu' : ''} ${mini ? '!px-3 !text-sm' : ''} ${className}`} ...${p}>${children}</button>`;

const Campo = ({ rotulo, dica, erro, id, children, className = '' }) => html`<div className=${className}>
  <label htmlFor=${id} className="block text-sm font-medium mb-1">${rotulo}</label>${children}
  ${erro ? html`<p className="text-sm text-critico mt-1" role="alert">${erro}</p>` : dica && html`<p className="text-[13px] leading-snug text-fraco mt-1">${dica}</p>`}</div>`;

/* Campo numérico brasileiro. onValor recebe número ou null; aoSair só dispara ao confirmar. */
const Num = ({ valor, onValor, aoSair, pre, suf, className = '', casas = 6, centavos, ...p }) => {
  const fmt = (v) => (v == null || (v === 0 && !p.zero) ? '' : nf(pre || centavos ? 2 : 0, casas)(v));
  const [t, setT] = useState(() => fmt(valor)), foco = useRef(false);
  useEffect(() => { if (!foco.current) setT(fmt(valor)); }, [valor]);
  const { zero, ...resto } = p, n = M.lerNumero(t), ruim = t.trim() !== '' && (n == null || n < 0);
  return html`<div className=${'relative ' + className}>
    ${pre && html`<span className="absolute left-3 top-1/2 -translate-y-1/2 text-fraco text-sm pointer-events-none">${pre}</span>`}
    <input inputMode="decimal" autoComplete="off" className=${`campo ${pre ? '!pl-9' : ''} ${suf ? '!pr-10' : ''} ${ruim ? '!border-critico' : ''}`} aria-invalid=${ruim || undefined} value=${t}
      onFocus=${(e) => { foco.current = true; e.target.select(); }}
      onChange=${(e) => { setT(e.target.value); const v = M.lerNumero(e.target.value); onValor?.(v != null && v < 0 ? null : v); }}
      onKeyDown=${(e) => { if (e.key === 'Enter' && aoSair) e.target.blur(); }}
      onBlur=${() => { foco.current = false; if (aoSair) { if (n != null && n >= 0) aoSair(n); else setT(fmt(valor)); } else if (!ruim) setT(fmt(n)); }} ...${resto} />
    ${suf && html`<span className="absolute right-3 top-1/2 -translate-y-1/2 text-fraco text-sm pointer-events-none">${suf}</span>`}</div>`;
};

const Seg = ({ valor, onValor, opcoes, rotulo }) => html`<div role="group" aria-label=${rotulo} className="flex rounded-lg border border-borda p-0.5">
  ${opcoes.map(([v, t]) => html`<button key=${v} type="button" aria-pressed=${valor === v} onClick=${() => onValor(v)} className=${`flex-1 min-h-10 px-3 rounded-md text-sm font-semibold whitespace-nowrap ${valor === v ? 'bg-ink text-bg' : 'text-fraco hover:text-ink'}`}>${t}</button>`)}</div>`;

const Janela = ({ titulo, sub, children, larga, fechar }) => {
  const ref = useRef();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return html`<dialog ref=${ref} aria-label=${titulo} onCancel=${(e) => { e.preventDefault(); fechar(); }} onClick=${(e) => { if (e.target === ref.current) fechar(); }}
    className=${`w-[calc(100vw-24px)] ${larga ? 'max-w-2xl' : 'max-w-lg'} max-h-[92dvh] rounded-2xl border border-linha p-0`}>
    <div className="p-5 sm:p-6"><div className="flex items-start justify-between gap-3 mb-4"><div><h2 className="text-xl font-bold leading-tight">${titulo}</h2>${sub && html`<p className="text-sm text-fraco mt-1">${sub}</p>`}</div>
      <button type="button" aria-label="Fechar" onClick=${fechar} className="size-11 -mr-2 -mt-2 grid place-items-center rounded-lg text-fraco hover:bg-sup"><${Icone} n="x" /></button></div>${children}</div></dialog>`;
};
const Rodape = ({ children }) => html`<div className="flex flex-wrap justify-end gap-2 mt-6">${children}</div>`;

const SINAIS = {
  aportar: ['Aportar', 'mais', 'bg-infobg text-info'], manter: ['Manter', 'menos', 'bg-sup text-fraco'], vender: ['Avaliar venda parcial', 'vender', 'bg-criticobg text-critico'],
  congelar: ['Congelar aporte', 'pausa', 'bg-sup text-ink'], revisar: ['Revisar tese', 'alerta', 'bg-avisobg text-aviso'],
};
const Sinal = ({ s }) => { const [t, i, c] = SINAIS[s]; return html`<span className=${`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-semibold whitespace-nowrap ${c}`}><${Icone} n=${i} c="size-3.5" />${t}</span>`; };
const Ponto = ({ c }) => html`<span className="inline-block size-2.5 rounded-full shrink-0" style=${{ background: `var(--${c})` }} />`;
const Titulo = ({ children, sub, lado }) => html`<div className="flex flex-wrap items-end justify-between gap-3 mb-4"><div><h2 className="text-[22px] font-bold leading-tight">${children}</h2>${sub && html`<p className="text-[15px] text-fraco mt-1 max-w-[68ch]">${sub}</p>`}</div>${lado}</div>`;

/* ---------- Visão geral ---------- */
const Trilho = ({ dados, rotulo, alto }) => html`<div className="flex items-center gap-3"><span className="w-12 shrink-0 text-sm text-fraco">${rotulo}</span>
  <div className=${`flex-1 flex gap-[2px] ${alto ? 'h-9' : 'h-3'}`} role="img" aria-label=${rotulo + ': ' + dados.map((b) => `${M.BLOCOS[b.id]} ${F.pct(b.v)}`).join(', ')}>
    ${dados.filter((b) => b.v > 0).map((b) => html`<div key=${b.id} title=${`${M.BLOCOS[b.id]}: ${F.pct(b.v)}`} className="first:rounded-l-md last:rounded-r-md" style=${{ flex: `${b.v} 0 0`, background: `var(--${b.id})`, opacity: alto ? 1 : 0.55 }} />`)}</div></div>`;

const Bloco = ({ b, escala }) => {
  const x = (v) => `${Math.min(100, (v / escala) * 100)}%`, fora = b.peso > b.max || b.peso < b.min;
  return html`<div>
    <div className="flex items-center gap-2 font-semibold"><${Ponto} c=${b.id} />${b.nome}</div>
    <div className="flex items-baseline gap-2 mt-1"><span className="text-[32px] font-extrabold leading-none">${F.pct(b.peso)}</span><span className="text-sm text-fraco">${F.r(b.valor)}</span></div>
    <div className="relative h-8 mt-3" role="img" aria-label=${`Peso ${F.pct(b.peso)}, alvo ${F.pct(b.alvo)}, banda de ${F.pct(b.min)} a ${F.pct(b.max)}`}>
      <div className="absolute inset-x-0 top-3.5 h-1 rounded bg-linha" />
      <div className="absolute top-2 h-4 rounded" style=${{ left: x(b.min), width: `calc(${x(b.max)} - ${x(b.min)})`, background: `color-mix(in srgb, var(--${b.id}) 28%, var(--bg))` }} />
      <div className="absolute top-0.5 h-7 w-0.5 bg-ink" style=${{ left: x(b.alvo) }} />
      <div className="absolute top-2 size-4 rounded-full -translate-x-1/2 border-2 border-bg" style=${{ left: x(b.peso), background: `var(--${b.id})`, boxShadow: '0 0 0 1px var(--ink)' }} /></div>
    <p className="text-sm text-fraco mt-1">Alvo ${F.pct(b.alvo)}, banda ${fe(b.min)}% a ${fe(b.max)}%. <span className=${fora ? 'text-critico font-semibold' : 'text-ink'}>${fora ? 'Fora da banda' : 'Dentro da banda'}</span></p></div>`;
};

const Desvios = ({ linhas }) => {
  const l = [...linhas].sort((a, b) => a.desvio - b.desvio), m = Math.max(2, ...l.map((x) => Math.abs(x.desvio)));
  return html`<div className="grid gap-2.5" role="list">${l.map((a) => html`<div key=${a.id} role="listitem" title=${`${a.ticker}: peso ${F.pct(a.peso)}, alvo ${F.pct(a.alvo)}`} className="grid grid-cols-[minmax(0,8.75rem)_minmax(0,1fr)_4.75rem] items-center gap-2 text-[15px]">
    <span className="flex items-center gap-2 font-semibold"><${Ponto} c=${a.classe} /><span className="truncate">${a.ticker}</span></span>
    <span className="relative h-5"><span className="absolute left-1/2 -top-1.5 -bottom-1.5 w-px bg-borda" /><span className=${`absolute top-0.5 h-4 ${a.desvio < 0 ? 'rounded-l' : 'rounded-r'}`} style=${{ background: `var(--${a.classe})`, width: `${(Math.abs(a.desvio) / m) * 50}%`, [a.desvio < 0 ? 'right' : 'left']: '50%' }} /></span>
    <span className="text-right tabular-nums whitespace-nowrap">${sinalPp(a.desvio)}</span></div>`)}</div>`;
};

const Historico = ({ snaps }) => {
  const [per, setPer] = useState(12), R = Recharts;
  const lim = M.hoje(new Date(new Date().getFullYear(), new Date().getMonth() - per, new Date().getDate()));
  const d = snaps.filter((s) => !per || s.d >= lim).map((s) => ({ t: Date.parse(s.d + 'T12:00'), d: s.d, total: s.a + s.f + s.c, caixa: s.c }));
  if (snaps.length < 2) return html`<p className="text-fraco py-10 max-w-[60ch]">A evolução aparece a partir do segundo dia com registro. Cada operação e cada atualização de preço guarda uma foto do dia; você também pode guardar uma pelo botão acima.</p>`;
  const curto = (v) => (v >= 1e6 ? f1(v / 1e6) + ' mi' : v >= 1000 ? nf(0, 1)(v / 1000) + ' mil' : nf(0, 0)(v));
  const Dica = ({ active, payload }) => active && payload?.length ? html`<div className="rounded-lg border border-linha bg-bg px-3 py-2 text-sm shadow-lg"><div className="font-semibold mb-1">${dataBR(payload[0].payload.d)}</div><div className="flex items-center gap-2"><${Ponto} c="acao" />Patrimônio ${F.r(payload[0].payload.total)}</div><div className="flex items-center gap-2"><${Ponto} c="caixa" />Caixa ${F.r(payload[0].payload.caixa)}</div></div>` : null;
  return html`<div>
    <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><div className="flex gap-4 text-sm"><span className="flex items-center gap-2"><${Ponto} c="acao" />Patrimônio total</span><span className="flex items-center gap-2"><${Ponto} c="caixa" />Caixa</span></div>
      <${Seg} rotulo="Período" valor=${per} onValor=${setPer} opcoes=${[[6, '6 meses'], [12, '12 meses'], [0, 'Tudo']]} /></div>
    <div className="h-72"><${R.ResponsiveContainer} width="100%" height="100%"><${R.ComposedChart} data=${d} margin=${{ top: 8, right: 12, bottom: 0, left: 0 }}>
      <${R.CartesianGrid} vertical=${false} stroke="var(--linha)" />
      <${R.XAxis} dataKey="t" type="number" scale="time" domain=${['dataMin', 'dataMax']} tickFormatter=${(t) => mesBR(M.hoje(new Date(t)))} tick=${{ fill: 'var(--fraco)', fontSize: 13 }} stroke="var(--borda)" tickLine=${false} minTickGap=${36} />
      <${R.YAxis} width=${62} tickFormatter=${curto} tick=${{ fill: 'var(--fraco)', fontSize: 13 }} axisLine=${false} tickLine=${false} />
      <${R.Tooltip} content=${Dica} cursor=${{ stroke: 'var(--borda)' }} />
      <${R.Area} dataKey="total" type="linear" stroke="var(--acao)" strokeWidth=${2} fill="var(--acao)" fillOpacity=${0.12} isAnimationActive=${false} activeDot=${{ r: 5 }} />
      <${R.Line} dataKey="caixa" type="linear" stroke="var(--caixa)" strokeWidth=${2} dot=${false} isAnimationActive=${false} activeDot=${{ r: 5 }} />
    <//><//></div>
    <details className="mt-3"><summary className="cursor-pointer text-sm text-fraco min-h-11 flex items-center">Ver em tabela</summary><div className="rolar max-h-72"><table className="t w-full text-sm"><thead><tr><th>Data</th><th className="!text-right">Patrimônio</th><th className="!text-right">Caixa</th></tr></thead><tbody>
      ${[...d].reverse().map((x) => html`<tr key=${x.d}><td>${dataBR(x.d)}</td><td className="text-right">${F.r(x.total)}</td><td className="text-right">${F.r(x.caixa)}</td></tr>`)}</tbody></table></div></details></div>`;
};

const Alertas = ({ lista }) => {
  const { ir, abrir } = useApp();
  const cor = { critico: ['bg-criticobg', 'text-critico', 'vender'], atencao: ['bg-avisobg', 'text-aviso', 'alerta'], info: ['bg-infobg', 'text-info', 'alerta'] };
  const acao = { venda: 'Avaliar venda', precos: 'Atualizar preços', aporte: 'Abrir motor', carteira: 'Ver carteira', regras: 'Ver checklist' };
  if (!lista.length) return html`<p className="flex items-center gap-2 text-fraco"><${Icone} n="certo" c="size-4 text-bom" />Nenhum alerta: pesos dentro das bandas e nenhum gatilho ativo.</p>`;
  return html`<ul className="grid gap-2">${lista.map((a, i) => html`<li key=${i} className=${`flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-3 ${cor[a.nivel][0]}`}>
    <span className=${cor[a.nivel][1]}><${Icone} n=${cor[a.nivel][2]} c="size-5" /></span><div className="flex-1 basis-[calc(100%-3rem)] sm:basis-0"><p className="font-semibold">${a.titulo}</p><p className="text-[15px]">${a.texto}</p></div>
    <button type="button" className="min-h-11 px-2 -mx-2 ml-7 sm:ml-0 text-[15px] font-semibold underline underline-offset-4 whitespace-nowrap" onClick=${() => (a.ir === 'venda' || a.ir === 'precos' ? abrir(a.ir, a.ativo) : ir(a.ir))}>${acao[a.ir]}</button></li>`)}</ul>`;
};

const Visao = () => {
  const { s, R, als, ir, abrir, comitar } = useApp(), m = M.doMes(s);
  if (!(R.total > 0)) return html`<section className="faixa py-14"><div className="miolo max-w-[62ch]"><h1 className="text-[40px] font-extrabold leading-[1.05]">Comece cadastrando sua carteira</h1><p className="text-lg text-fraco mt-3">Informe o saldo da renda fixa e cada ação e FII com quantidade, preço médio, preço atual e peso alvo. O painel, os alertas e a fila de aporte aparecem em seguida.</p>
    <div className="flex flex-wrap gap-2 mt-6"><${Btn} forte onClick=${() => abrir('ativo')}><${Icone} n="mais" />Adicionar ativo<//><${Btn} onClick=${() => ir('dados')}>Importar CSV ou JSON<//></div></div></section>`;
  const blocos = Object.values(R.blocos), escala = Math.ceil((Math.max(...blocos.flatMap((b) => [b.max, b.peso])) + 4) / 10) * 10;
  const primeiro = M.plano(s, { somar: true, modo: 'fila' }).fila[0], ant = s.snapshots.filter((x) => x.d.slice(0, 7) < M.hoje().slice(0, 7)).at(-1), antT = ant && ant.a + ant.f + ant.c;
  return html`<div>
    <section className="faixa pt-7 pb-8"><div className="miolo">
      <div className="grid gap-x-8 gap-y-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] items-start lg:items-end">
        <div className="col-span-2 sm:col-span-3 lg:col-span-1"><p className="text-fraco">Patrimônio total</p><p className="text-[clamp(38px,6vw,56px)] font-extrabold leading-[1.05] tracking-tight whitespace-nowrap">${F.r(R.total)}</p>
          <p className="text-[15px] text-fraco mt-1">${antT ? `${sinalPct((R.total / antT - 1) * 100)} desde ${dataBR(ant.d)}, com aportes` : 'Sem mês anterior para comparar'}</p></div>
        <div><p className="text-fraco text-[15px]">Proventos do mês</p><p className="text-2xl font-bold">${F.r(m.proventos)}</p><p className="text-sm text-fraco">${F.r(m.proventos12)} em 12 meses</p></div>
        <div><p className="text-fraco text-[15px]">Primeiro da fila</p><p className="text-2xl font-bold truncate">${primeiro ? primeiro.ticker : 'Nenhum'}</p><p className="text-sm text-fraco">${primeiro ? `faltam ${F.pp(primeiro.desvio)}` : 'sem déficit de peso'}</p></div>
        <div className="col-span-2 sm:col-span-1"><p className="text-fraco text-[15px]">Gatilhos ativos</p><p className=${`text-2xl font-bold ${als.some((a) => a.nivel === 'critico') ? 'text-critico' : ''}`}>${als.filter((a) => a.nivel === 'critico').length}</p><p className="text-sm text-fraco">${als.length} ${als.length === 1 ? 'alerta' : 'alertas'} no total</p></div>
      </div>
      <div className="grid gap-2 mt-7"><${Trilho} alto rotulo="Atual" dados=${blocos.map((b) => ({ id: b.id, v: b.peso }))} /><${Trilho} rotulo="Alvo" dados=${blocos.map((b) => ({ id: b.id, v: b.alvo }))} /></div>
      <div className="grid sm:grid-cols-3 gap-x-8 gap-y-7 mt-6">${blocos.map((b) => html`<${Bloco} key=${b.id} b=${b} escala=${escala} />`)}</div>
    </div></section>
    <section className="faixa pb-10"><div className="miolo"><h2 className="text-[22px] font-bold mb-3">Alertas</h2><${Alertas} lista=${als} /></div></section>
    <section className="faixa py-9 bg-sup"><div className="miolo grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-14 gap-y-10">
      <div><${Titulo} sub="Peso atual menos peso alvo. À esquerda falta comprar; à direita há excesso.">Distância do alvo<//><${Desvios} linhas=${R.linhas} /></div>
      <div><${Titulo} lado=${html`<${Btn} mini onClick=${() => comitar(M.fotografar(M.copia(s)), 'Foto de hoje guardada.')}>Guardar foto de hoje<//>`}>Evolução<//><${Historico} snaps=${s.snapshots} /></div>
    </div></section></div>`;
};

/* ---------- Motor de aporte ---------- */
const MOTOR0 = { aporte: null, dividendos: null, somar: true, queda: null, usoPct: null, parcelas: 3, modo: 'fila' };
const Aporte = () => {
  const { s, R, comitar, avisar, ir, abrir } = useApp();
  const [e, setE] = useRasc('motor', s.exemplo ? { ...MOTOR0, aporte: 3000 } : MOTOR0), [ed, setEd] = useRasc('motor-ed', {});
  const mudar = (o) => { setE({ ...e, ...o }); setEd({}); };
  const p = useMemo(() => M.plano(s, { ...e, usoPct: e.usoPct == null ? undefined : e.usoPct }), [s, e]);
  const itens = p.fila.map((l) => ({ id: l.id, qtd: ed[l.id]?.qtd ?? l.sug, preco: ed[l.id]?.preco ?? l.preco }));
  const c = M.conferir(s, { aporte: p.aporte, dividendos: p.dividendos, itens }), m = M.doMes(s), editado = Object.keys(ed).length > 0;
  const ativo = p.aporte > 0 || p.dividendos > 0 || c.gasto > 0;
  const registrar = () => { try { const n = M.executar(s, { aporte: p.aporte, dividendos: p.dividendos, itens }); setE({ ...MOTOR0, modo: e.modo, somar: e.somar }); setEd({}); comitar(n, `Execução registrada: ${F.r(c.gasto)} em compras, caixa em ${F.r(c.caixa)}.`); ir('carteira'); } catch (x) { avisar(x.message, 'erro'); } };
  const editar = (id, o) => setEd({ ...ed, [id]: { ...ed[id], ...o } });
  const passos = [
    p.passouTeto && { t: `Transbordo: o caixa passaria do teto em ${F.r(p.excesso)}`, d: p.redirecionado > 0 ? `${F.r(p.redirecionado)} dos dividendos vão para a fila de compra em vez do caixa.${p.excesso > p.redirecionado + 0.01 ? ' O excedente que já estava no caixa continua lá; use-o em uma queda ou nos próximos aportes.' : ''}` : 'Direcione o fluxo novo para os ativos com maior déficit. O aporte inteiro vai para a fila.' },
    p.reserva > 0 && { t: `Piso: ${F.r(p.reserva)} recompõem a liquidez`, d: `O caixa está abaixo de ${F.pct(s.regras.blocos.caixa.min)} do patrimônio, então vem antes das compras.` },
    p.degrau && { t: `Degrau ${p.nivel + 1}: ${F.r(p.uso)} do caixa liberados`, d: p.uso < p.usoPedido - 0.01 ? `Pela regra seriam ${F.r(p.usoPedido)}, mas o piso de liquidez limita o valor.` : p.parcelas > 1 ? `Esta é uma de ${p.parcelas} parcelas. O piso de ${F.pct(s.regras.blocos.caixa.min)} continua preservado.` : `O piso de ${F.pct(s.regras.blocos.caixa.min)} continua preservado.` },
  ].filter(Boolean);
  if (!p.fila.length && !p.fora.length) return html`<section className="faixa py-14"><div className="miolo max-w-[62ch]"><h1 className="text-[32px] font-extrabold leading-tight">Motor de aporte</h1><p className="text-fraco mt-2">Cadastre ao menos uma ação ou FII com preço e peso alvo para montar a fila.</p><${Btn} forte className="mt-5" onClick=${() => abrir('ativo')}><${Icone} n="mais" />Adicionar ativo<//></div></section>`;
  return html`<div>
    <section className="faixa pt-7 pb-9"><div className="miolo grid lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] gap-x-12 gap-y-9">
      <form onSubmit=${(x) => x.preventDefault()} className="grid gap-4 content-start"><h1 className="text-[32px] font-extrabold leading-tight">Motor de aporte</h1>
        <${Campo} id="m-aporte" rotulo="Aporte novo"><${Num} id="m-aporte" pre="R$" valor=${e.aporte} onValor=${(v) => mudar({ aporte: v })} placeholder="0,00" casas=${2} /><//>
        <${Campo} id="m-div" rotulo="Dividendos de FIIs do mês" dica=${m.proventosFii > 0 ? `${F.r(m.proventosFii)} já lançados neste mês e somados ao caixa. Informe aqui só o que falta.` : 'Some aqui o que ainda não foi lançado no caixa.'}><${Num} id="m-div" pre="R$" valor=${e.dividendos} onValor=${(v) => mudar({ dividendos: v })} placeholder="0,00" casas=${2} /><//>
        <label className="flex items-start gap-3 min-h-11 cursor-pointer"><input id="m-somar" type="checkbox" className="size-5 mt-0.5 accent-[var(--ink)]" checked=${e.somar} onChange=${(x) => mudar({ somar: x.target.checked })} /><span className="text-[15px]">Somar dividendos ao caixa<span className="block text-[13px] text-fraco">Desmarcado, eles entram na compra do mês.</span></span></label>
        <${Campo} id="m-queda" rotulo="Queda de referência" dica="Queda do mercado ou do ativo desde o topo. Use os preços atuais, já com a queda."><${Num} id="m-queda" suf="%" valor=${e.queda} onValor=${(v) => mudar({ queda: v, usoPct: null })} placeholder="0" casas=${1} /><//>
        <div className="flex gap-2">${[0, 12, 20, 30].map((q) => html`<button key=${q} type="button" aria-pressed=${(e.queda || 0) === q} onClick=${() => mudar({ queda: q || null, usoPct: null })} className=${`flex-1 min-h-11 rounded-lg border text-sm font-semibold ${(e.queda || 0) === q ? 'border-ink bg-ink text-bg' : 'border-borda text-fraco hover:text-ink'}`}>${q ? `−${q}%` : 'Normal'}</button>`)}</div>
        ${p.degrau && html`<div className="rounded-xl bg-sup p-4 grid gap-3"><label htmlFor="m-uso" className="flex justify-between text-sm font-medium"><span>Usar do caixa</span><span className="font-bold">${nf(0, 0)(p.usoPct)}%</span></label>
          <input id="m-uso" type="range" min=${p.degrau.usoMin} max=${p.nivel === 2 ? 100 : p.degrau.usoMax} step="1" value=${p.usoPct} onChange=${(x) => mudar({ usoPct: +x.target.value })} className="w-full h-11 accent-[var(--ink)]" />
          <p className="text-[13px] text-fraco -mt-2">Faixa do degrau: ${fe(p.degrau.usoMin)}% a ${fe(p.degrau.usoMax)}%${p.nivel === 2 ? ', ou mais enquanto o piso permitir' : ''}.</p>
          ${p.nivel === 2 && html`<${Campo} id="m-parc" rotulo="Dividir em parcelas"><select id="m-parc" className="campo" value=${e.parcelas} onChange=${(x) => mudar({ parcelas: +x.target.value })}>${[1, 2, 3, 4, 5, 6].map((n) => html`<option key=${n} value=${n}>${n === 1 ? 'À vista' : n + ' parcelas'}</option>`)}</select><//>`}</div>`}
        <div><p className="text-sm font-medium mb-1">Distribuição</p><${Seg} rotulo="Distribuição" valor=${e.modo} onValor=${(v) => mudar({ modo: v })} opcoes=${[['fila', 'Seguir a fila'], ['dividir', 'Dividir por déficit']]} /><p className="text-[13px] text-fraco mt-1">${e.modo === 'fila' ? 'Completa o primeiro até o alvo e só então passa ao próximo.' : 'Reparte entre todos, na proporção do que falta para o alvo.'}</p></div>
      </form>
      <div>
        <div className="flex flex-wrap gap-x-10 gap-y-4"><div className="basis-full sm:basis-auto sm:shrink-0"><p className="text-fraco text-[15px]">Para comprar agora</p><p className="text-[36px] font-extrabold leading-tight whitespace-nowrap">${F.r(p.verba)}</p></div>
          <div><p className="text-fraco text-[15px]">Total das compras</p><p className="text-xl font-bold">${F.r(c.gasto)}</p></div>
          <div><p className="text-fraco text-[15px]">Caixa depois</p><p className="text-xl font-bold">${F.r(c.caixa)}</p><p className="text-sm text-fraco">${F.pct(c.depois.caixa)} do patrimônio</p></div></div>
        ${passos.length > 0 && html`<ul className="grid gap-2 mt-5">${passos.map((x) => html`<li key=${x.t} className="rounded-xl bg-avisobg px-4 py-3"><p className="font-semibold">${x.t}</p><p className="text-[15px]">${x.d}</p></li>`)}</ul>`}
        <div className="flex flex-wrap items-end justify-between gap-2 mt-7 mb-2"><h2 className="text-[22px] font-bold">Fila de compra</h2>${editado && html`<${Btn} mini nu onClick=${() => setEd({})}><${Icone} n="desfazer" />Voltar à sugestão<//>`}</div>
        ${p.fila.length ? html`<ol className="border-b border-linha">${p.fila.map((l, i) => { const it = itens[i], v = it.qtd * it.preco; return html`<li key=${l.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] md:grid-cols-[1.75rem_minmax(0,1fr)_6.5rem_7.5rem_7rem] items-center gap-x-3 gap-y-2 border-t border-linha py-3">
            <span className="text-lg font-bold text-fraco">${i + 1}</span>
            <div><p className="font-bold flex items-center gap-2"><${Ponto} c=${l.classe} />${l.ticker}</p><p className="text-sm text-fraco">Faltam ${F.pp(l.desvio)} para ${F.pct(l.alvo)}. ${l.desconto >= 0 ? `${F.pct(l.desconto)} abaixo ${l.descontoBase}` : `${F.pct(-l.desconto)} acima ${l.descontoBase}`}${l.empate ? ', desempate por desconto' : ''}</p></div>
            <p className="md:order-last text-right font-bold tabular-nums whitespace-nowrap">${F.r(v)}</p>
            <div className="col-start-2 md:col-start-auto col-span-2 md:col-span-2 grid grid-cols-2 gap-3"><label className="text-[13px] text-fraco">${l.classe === 'fii' ? 'Cotas' : 'Ações'}<${Num} aria-label=${`Quantidade de ${l.ticker}`} valor=${it.qtd} zero onValor=${(q) => editar(l.id, { qtd: q || 0 })} /></label><label className="text-[13px] text-fraco">Preço pago<${Num} aria-label=${`Preço de ${l.ticker}`} pre="R$" valor=${it.preco} onValor=${(q) => editar(l.id, { preco: q || 0 })} /></label></div></li>`; })}</ol>`
        : html`<p className="text-fraco py-4">Nenhum ativo com tese OK está abaixo do alvo. O aporte vai para o caixa.</p>`}
        ${c.erro ? html`<p role="alert" className="text-critico font-semibold mt-3">${c.erro}</p>` : c.aviso ? html`<p className="text-aviso font-semibold mt-3">${c.aviso}</p>` : p.verba > 0 && p.resto > 0.01 && !editado && html`<p className="text-sm text-fraco mt-3">${F.r(p.resto)} não completam mais uma cota e ficam no caixa.</p>`}
        <div className="flex flex-wrap items-center gap-3 mt-5"><${Btn} forte disabled=${!ativo || !!c.erro} onClick=${registrar}>Registrar execução<//><p className="text-sm text-fraco flex-1 min-w-52">${ativo ? 'Atualiza quantidades, preço médio e caixa de uma vez.' : 'Informe um aporte, dividendos ou uma queda para calcular.'}</p></div>
        <div className="mt-8 grid gap-2"><h3 className="font-bold">Alocação com esta execução</h3><${Trilho} rotulo="Antes" dados=${Object.values(R.blocos).map((b) => ({ id: b.id, v: b.peso }))} /><${Trilho} alto rotulo="Depois" dados=${['acao', 'fii', 'caixa'].map((k) => ({ id: k, v: Math.max(0, c.depois[k]) }))} />
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-[15px] pl-[3.75rem]">${['acao', 'fii', 'caixa'].map((k) => html`<span key=${k} className="flex items-center gap-2"><${Ponto} c=${k} />${M.BLOCOS[k]} ${F.pct(R.blocos[k].peso)} → <b>${F.pct(c.depois[k])}</b></span>`)}</p></div>
        ${p.fora.length > 0 && html`<div className="mt-8"><h3 className="font-bold mb-1">Fora da fila neste mês</h3><ul>${p.fora.map((l) => html`<li key=${l.id} className="flex flex-wrap justify-between gap-x-4 border-t border-linha py-2 text-[15px]"><span className="font-semibold flex items-center gap-2"><${Ponto} c=${l.classe} />${l.ticker}</span><span className="text-fraco">${l.motivo}</span></li>`)}</ul></div>`}
      </div></div></section></div>`;
};

/* ---------- Carteira ---------- */
const Acoes = ({ l }) => { const { abrir } = useApp(); const B = ({ n, t, f }) => html`<button type="button" title=${t} aria-label=${`${t}: ${l.ticker}`} onClick=${f} className="size-11 lg:size-9 grid place-items-center rounded-lg text-fraco hover:bg-sup hover:text-ink"><${Icone} n=${n} /></button>`;
  return html`<div className="flex justify-end -mr-2">${l.classe !== 'caixa' && html`<${B} n="moeda" t="Lançar dividendo" f=${() => abrir('provento', l.id)} />`}${l.classe === 'acao' && html`<${B} n="vender" t="Registrar venda parcial" f=${() => abrir('venda', l.id)} />`}<${B} n="lapis" t="Editar" f=${() => abrir('ativo', l.id)} /></div>`; };
const LP = ({ l }) => l.lp == null ? html`<span className="text-fraco">–</span>` : html`<span className=${l.lp >= 0 ? 'text-bom' : 'text-critico'} title=${F.r(l.lpValor)}>${sinalPct(l.lp)}</span>`;

const Carteira = () => {
  const { s, R, abrir, comitar } = useApp(), [filtro, setF] = useState('todos'), [busca, setB] = useState('');
  const soma = s.ativos.reduce((t, a) => t + a.alvo, 0), blocosRuins = Object.values(R.blocos).filter((b) => b.n && Math.abs(b.somaAlvos - b.alvo) > 0.05);
  const preco = (l, v) => { if (v > 0 && v !== l.preco) { const n = M.copia(s), a = n.ativos.find((x) => x.id === l.id); a.preco = v; a.precoEm = M.hoje(); if (a.max && v > a.max) a.max = v; comitar(M.fotografar(n), `${l.ticker} atualizado para ${F.r(v)}.`); } };
  const mostrar = ['acao', 'fii', 'caixa'].filter((k) => filtro === 'todos' || filtro === k);
  const acha = (l) => l.ticker.includes(busca.trim().toUpperCase());
  const ev = [...s.eventos].reverse().sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  return html`<div><section className="faixa pt-7 pb-10"><div className="miolo">
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5"><h1 className="text-[32px] font-extrabold leading-tight">Carteira</h1><div className="flex flex-wrap gap-2"><${Btn} onClick=${() => abrir('provento')}><${Icone} n="moeda" />Lançar dividendo<//><${Btn} onClick=${() => abrir('precos')}>Atualizar preços<//><${Btn} forte onClick=${() => abrir('ativo')}><${Icone} n="mais" />Adicionar ativo<//></div></div>
    <${FaixaCotacao} />
    <div className="flex flex-wrap gap-3 mb-5"><div className="w-full sm:w-auto"><${Seg} rotulo="Classe" valor=${filtro} onValor=${setF} opcoes=${[['todos', 'Todos'], ['acao', 'Ações'], ['fii', 'FIIs'], ['caixa', 'Caixa']]} /></div><input id="c-busca" type="search" aria-label="Buscar ticker" placeholder="Buscar ticker" className="campo sm:!w-48" value=${busca} onChange=${(e) => setB(e.target.value)} /></div>
    ${(Math.abs(soma - 100) > 0.05 || blocosRuins.length > 0) && s.ativos.length > 0 && html`<div className="rounded-xl bg-infobg px-4 py-3 mb-6 flex flex-wrap items-center justify-between gap-2"><p className="text-[15px] flex-1 min-w-64"><b>Os alvos dos ativos não batem com os blocos.</b> ${blocosRuins.map((b) => `${b.nome}: ativos somam ${F.pct(b.somaAlvos)}, bloco pede ${F.pct(b.alvo)}`).join('. ') || `Soma atual: ${F.pct(soma)}`}.</p><${Btn} mini onClick=${() => comitar(M.ajustarAlvos(s), 'Alvos ajustados aos blocos.')}>Ajustar na proporção<//></div>`}
    ${mostrar.map((k) => { const b = R.blocos[k], ls = R.linhas.filter((l) => l.classe === k && acha(l)).sort((x, y) => y.valor - x.valor), cx = k === 'caixa'; if (busca && !ls.length) return null;
      return html`<section key=${k} className="mb-9"><h2 className="flex flex-wrap items-baseline gap-x-3 border-b-2 pb-2" style=${{ borderColor: `var(--${k})` }}><span className="text-xl font-bold">${cx ? 'Caixa em renda fixa' : b.nome}</span><span className="text-fraco text-[15px]">${F.r(b.valor)}, ${F.pct(b.peso)} do patrimônio${k === 'fii' ? '. Sem venda: excesso só congela aportes' : ''}</span></h2>
        ${!ls.length ? html`<p className="py-5 text-fraco">Nenhum ativo nesta classe. <button type="button" className="underline underline-offset-4 font-semibold text-ink min-h-11" onClick=${() => abrir('ativo', null, k)}>Adicionar</button></p>` : html`
        <div className="hidden lg:block"><table className="t w-full table-fixed text-[15px]"><colgroup>${[13, 8, 8, 11, 12, 7, 8, 7, 16, 10].map((w, i) => html`<col key=${i} style=${{ width: w ? w + '%' : 'auto' }} />`)}</colgroup><thead><tr><th>Ativo</th>${['Quantidade', 'Preço médio', 'Preço atual', 'Valor total', 'Peso', 'Alvo', 'Lucro'].map((t) => html`<th key=${t} className="!text-right">${cx && ['Quantidade', 'Preço médio', 'Preço atual', 'Lucro'].includes(t) ? '' : t}</th>`)}<th>Sinal</th><th><span className="sr-only">Ações</span></th></tr></thead>
          <tbody>${ls.map((l) => html`<tr key=${l.id}><td><span className="font-bold block truncate">${l.ticker}</span>${!cx && html`<span className="text-[13px] text-fraco">${l.papel === 'tatico' ? 'Tático, tese' : l.papel ? 'Núcleo, tese' : 'Tese'} ${l.status === 'ok' ? 'OK' : 'em revisão'}</span>`}</td>
            <td className="text-right">${!cx && F.q(l.qtd)}</td><td className="text-right">${!cx && f2(l.pm)}</td><td>${!cx && html`<${Num} aria-label=${`Preço atual de ${l.ticker}`} className="[&_input]:!h-9 [&_input]:text-right [&_input]:!text-[15px]" centavos valor=${l.preco} aoSair=${(v) => preco(l, v)} />`}</td>
            <td className="text-right font-semibold">${F.r(l.valor)}</td><td className="text-right font-semibold">${F.pct(l.peso)}</td><td className="text-right">${F.pct(l.alvo)}<span className="block text-[13px] text-fraco whitespace-nowrap">${sinalPp(l.desvio)}</span></td><td className="text-right">${!cx && html`<${LP} l=${l} />`}</td><td><${Sinal} s=${l.sinal} /></td><td><${Acoes} l=${l} /></td></tr>`)}</tbody></table></div>
        <ul className="lg:hidden">${ls.map((l) => html`<li key=${l.id} className="border-b border-linha py-4"><div className="flex items-start justify-between gap-3"><div><p className="font-bold text-lg leading-tight">${l.ticker}</p>${!cx && html`<p className="text-sm text-fraco">${l.papel === 'tatico' ? 'Tático, tese' : l.papel ? 'Núcleo, tese' : 'Tese'} ${l.status === 'ok' ? 'OK' : 'em revisão'}</p>`}</div><p className="text-right font-bold text-lg leading-tight whitespace-nowrap">${F.r(l.valor)}</p></div>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2 mt-3 text-[15px]">${[['Peso', F.pct(l.peso)], ['Alvo', F.pct(l.alvo)], ['Desvio', sinalPp(l.desvio)], ...(cx ? [] : [['Quantidade', F.q(l.qtd)], ['Preço médio', f2(l.pm)], ['Lucro', html`<${LP} l=${l} />`]])].map(([t, v]) => html`<div key=${t}><dt className="text-[13px] text-fraco">${t}</dt><dd className="font-semibold tabular-nums">${v}</dd></div>`)}</dl>
            ${!cx && html`<label className="mt-3 flex items-center gap-3 text-[13px] text-fraco">Preço atual<${Num} aria-label=${`Preço atual de ${l.ticker}`} className="w-36" pre="R$" valor=${l.preco} aoSair=${(v) => preco(l, v)} /></label>`}
            <div className="flex items-center justify-between mt-2"><${Sinal} s=${l.sinal} /><${Acoes} l=${l} /></div></li>`)}</ul>`}</section>`; })}
    </div></section>
    <section className="faixa py-9 bg-sup"><div className="miolo"><${Titulo} sub="Compras, vendas, aportes e dividendos registrados.">Lançamentos<//><${Lancamentos} ev=${ev} /></div></section></div>`;
};

const Lancamentos = ({ ev }) => {
  const { s, comitar, avisar } = useApp(), [n, setN] = useState(12), nomes = { aporte: 'Aporte', provento: 'Dividendo', compra: 'Compra', venda: 'Venda' };
  const tirar = (e) => { try { e.tipo === 'provento' ? comitar(M.estornarProvento(s, e.id), `Dividendo estornado: ${F.r(e.valor)} saíram do caixa.`) : comitar({ ...M.copia(s), eventos: s.eventos.filter((x) => x.id !== e.id) }, 'Registro apagado do histórico. A posição não mudou.'); } catch (x) { avisar(x.message, 'erro'); } };
  if (!ev.length) return html`<p className="text-fraco">Nada lançado ainda. Registre uma execução do motor ou um dividendo.</p>`;
  return html`<div><ul>${ev.slice(0, n).map((e) => html`<li key=${e.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] sm:grid-cols-[6.5rem_minmax(0,1fr)_auto_auto] items-center gap-x-4 border-t border-linha py-2 text-[15px]"><span className="hidden sm:block text-fraco">${dataBR(e.data)}</span>
    <div><b>${nomes[e.tipo]}</b> ${e.ticker}<span className="block text-sm text-fraco"><span className="sm:hidden">${dataBR(e.data)}. </span>${e.qtd != null ? `${F.q(e.qtd)} a ${F.r(e.preco)}` : ''}${e.ganho != null ? `, ganho bruto ${F.r(e.ganho)}` : ''}${e.nota ? `. ${e.nota}` : ''}</span></div>
    <span className="font-semibold tabular-nums whitespace-nowrap">${F.r(e.valor)}</span><button type="button" onClick=${() => tirar(e)} title=${e.tipo === 'provento' ? 'Estornar do caixa' : 'Apagar só o registro'} aria-label=${`${e.tipo === 'provento' ? 'Estornar' : 'Apagar registro'}: ${nomes[e.tipo]} ${e.ticker} de ${dataBR(e.data)}`} className="size-11 grid place-items-center rounded-lg text-fraco hover:text-ink hover:bg-bg"><${Icone} n=${e.tipo === 'provento' ? 'desfazer' : 'lixo'} /></button></li>`)}</ul>
    ${ev.length > n && html`<${Btn} className="mt-4" onClick=${() => setN(n + 40)}>Mostrar mais ${Math.min(40, ev.length - n)}<//>`}</div>`;
};

/* ---------- Regras e checklist ---------- */
const Regras = () => {
  const { s, comitar } = useApp(), [r, setR] = useRasc('regras', null), v = r || s.regras, mudou = r && JSON.stringify(r) !== JSON.stringify(s.regras);
  const p = (cam, val) => { const n = M.copia(v), k = cam.split('.'), u = k.pop(); k.reduce((o, x) => o[x], n)[u] = val; setR(n); };

  const campo = (c, rot, suf = '%', dica) => html`<${Campo} key=${c} id=${'r-' + c} rotulo=${rot} dica=${dica}><${Num} id=${'r-' + c} zero suf=${suf} pre=${suf === 'R$' ? 'R$' : null} valor=${c.split('.').reduce((o, x) => o[x], v)} onValor=${(x) => p(c, x)} casas=${2} ...${suf === 'R$' ? { suf: null } : {}} /><//>`;
  const erros = [], B = v.blocos, soma = B.acao.alvo + B.fii.alvo + B.caixa.alvo, D = v.degraus;
  const numeros = JSON.stringify(v, (k, x) => (k === 'ate' && x === null ? undefined : x)).includes('null');
  if (numeros) erros.push('Preencha todos os campos com números.');
  else {
    if (Math.abs(soma - 100) > 0.05) erros.push(`Os alvos dos blocos somam ${F.pct(soma)}; precisam somar 100%.`);
    for (const b of Object.keys(B)) if (!(B[b].min <= B[b].alvo && B[b].alvo <= B[b].max)) erros.push(`${M.BLOCOS[b]}: o alvo precisa ficar entre o mínimo e o máximo.`);
    if (v.gatilho.vendaMin > v.gatilho.vendaMax) erros.push('Venda parcial: o mínimo passa do máximo.');
    if (!(D[0].de < D[1].de && D[1].de < D[2].de)) erros.push('Os degraus precisam começar em quedas crescentes.');
    if (D.some((d) => d.usoMin > d.usoMax)) erros.push('Degraus: o uso mínimo passa do máximo.');
  }
  const salvar = () => { const n = M.copia(s), x = M.copia(v); x.degraus[0].ate = x.degraus[1].de; x.degraus[1].ate = x.degraus[2].de; n.regras = M.limparRegras(x); setR(null); comitar(n, 'Regras salvas. Alertas e fila recalculados.'); };
  return html`<div><section className="faixa pt-7 pb-10"><div className="miolo"><h1 className="text-[32px] font-extrabold leading-tight mb-5">Checklist e regras</h1><${Checklists} /></div></section>
    <section className="faixa py-9 bg-sup"><div className="miolo"><${Titulo} sub="O motor, os sinais e os alertas usam estes números.">Regras da carteira<//>
      <div className="grid lg:grid-cols-2 gap-x-14 gap-y-9">
        <div className="grid gap-5 content-start">${Object.keys(B).map((b) => html`<fieldset key=${b}><legend className="font-bold flex items-center gap-2 mb-2"><${Ponto} c=${b} />${M.BLOCOS[b]}</legend><div className="grid grid-cols-3 gap-3">${campo(`blocos.${b}.alvo`, 'Alvo')}${campo(`blocos.${b}.min`, b === 'caixa' ? 'Piso' : 'Mínimo')}${campo(`blocos.${b}.max`, b === 'caixa' ? 'Teto' : 'Máximo')}</div></fieldset>`)}
          <fieldset><legend className="font-bold mb-2">Ajustes finos</legend><div className="grid grid-cols-2 gap-3">${campo('empate', 'Empate de déficit até', 'p.p.', 'Dentro desta faixa, decide o maior desconto.')}${campo('diasPreco', 'Avisar preço antigo após', 'dias')}${campo('limiteVendas', 'Limite mensal de vendas', 'R$', 'Vendas de ações no mês para o alerta fiscal.')}</div></fieldset></div>
        <div className="grid gap-6 content-start"><fieldset><legend className="font-bold mb-2">Gatilho duplo de venda, só para ações</legend><div className="grid grid-cols-2 gap-3">${campo('gatilho.lucro', 'Lucro mínimo sobre o PM')}${campo('gatilho.margem', 'Excesso sobre o alvo', 'p.p.')}${campo('gatilho.vendaMin', 'Vender no mínimo')}${campo('gatilho.vendaMax', 'Vender no máximo')}</div></fieldset>
          <fieldset><legend className="font-bold mb-2">Degraus de uso do caixa</legend><div className="grid gap-3">${D.map((d, i) => html`<div key=${i} className="grid grid-cols-3 gap-3">${campo(`degraus.${i}.de`, i === 2 ? 'Queda acima de' : 'Queda a partir de')}${campo(`degraus.${i}.usoMin`, 'Uso mínimo')}${campo(`degraus.${i}.usoMax`, 'Uso máximo')}</div>`)}</div></fieldset></div></div>
      ${erros.length > 0 && html`<ul role="alert" className="mt-6 text-critico font-semibold">${erros.map((x) => html`<li key=${x}>${x}</li>`)}</ul>`}
      <div className="flex flex-wrap gap-2 mt-6"><${Btn} forte disabled=${!mudou || erros.length > 0} onClick=${salvar}>Salvar regras<//>${mudou && html`<${Btn} className="!bg-bg" onClick=${() => setR(null)}>Descartar mudanças<//>`}<${Btn} nu onClick=${() => setR(M.copia(M.REGRAS))}>Preencher com o padrão<//></div>
    </div></section></div>`;
};

const Checklists = () => {
  const { s, comitar } = useApp(), m = M.doMes(s), [novo, setNovo] = useRasc('check-novo', {});
  const nomes = { mensal: 'Mensal', trimestral: 'Trimestral', fiscal: 'Fiscal e DARF' };
  const por = (k, c, msg) => { const n = M.copia(s); n.checklist[k] = c; comitar(n, msg, !msg); };
  return html`<div className="grid lg:grid-cols-3 gap-x-10 gap-y-10">${Object.keys(nomes).map((k) => { const ciclo = M.cicloAtual(k), c = M.virarCiclo(s.checklist[k], ciclo), n = c.itens.filter((i) => c.feitos.includes(i.id)).length;
    return html`<section key=${k}><div className="flex items-baseline justify-between gap-2"><h2 className="text-xl font-bold">${nomes[k]}</h2><span className="text-sm text-fraco">${n} de ${c.itens.length}</span></div><p className="text-sm text-fraco">Ciclo: ${cicloBR(ciclo)}</p>
      <div className="h-1.5 rounded bg-linha mt-2 mb-2 overflow-hidden"><div className="h-full bg-ink rounded" style=${{ width: `${c.itens.length ? (n / c.itens.length) * 100 : 0}%` }} /></div>
      ${k === 'fiscal' && html`<div className="rounded-xl bg-sup px-4 py-3 my-3 text-[15px]"><p>Vendas de ações no mês: <b>${F.r(m.vendas)}</b></p><p>Ganho bruto registrado: <b>${F.r(m.ganho)}</b></p><p className=${m.vendas > s.regras.limiteVendas ? 'text-critico font-semibold' : 'text-fraco'}>${m.vendas > s.regras.limiteVendas ? `Acima de ${F.r(s.regras.limiteVendas)}: em regra, o ganho do mês é tributado a 15%.` : `Até ${F.r(s.regras.limiteVendas)} em vendas comuns no mês, o ganho costuma ser isento.`}</p></div>`}
      <ul>${c.itens.map((i) => { const f = c.feitos.includes(i.id); return html`<li key=${i.id} className="flex items-start gap-1 border-b border-linha"><label className="flex-1 flex items-start gap-3 py-2.5 cursor-pointer"><input type="checkbox" id=${'ck-' + i.id} className="size-5 mt-0.5 shrink-0 accent-[var(--ink)]" checked=${f} onChange=${() => por(k, { ...c, feitos: f ? c.feitos.filter((x) => x !== i.id) : [...c.feitos, i.id] })} /><span className=${f ? 'text-fraco line-through' : ''}>${i.t}</span></label>
        <button type="button" aria-label=${`Remover item: ${i.t}`} title="Remover item" onClick=${() => por(k, { ...c, itens: c.itens.filter((x) => x.id !== i.id) }, 'Item removido do checklist.')} className="size-11 grid place-items-center text-fraco hover:text-ink shrink-0"><${Icone} n="x" c="size-3.5" /></button></li>`; })}</ul>
      <form className="flex gap-2 mt-3" onSubmit=${(e) => { e.preventDefault(); const t = (novo[k] || '').trim(); if (t) { por(k, { ...c, itens: [...c.itens, { id: M.id(), t }] }, 'Item adicionado.'); setNovo({ ...novo, [k]: '' }); } }}><input id=${'novo-' + k} aria-label=${`Novo item, ${nomes[k]}`} placeholder="Novo item" className="campo flex-1" value=${novo[k] || ''} onChange=${(e) => setNovo({ ...novo, [k]: e.target.value })} /><${Btn} type="submit" aria-label="Adicionar item"><${Icone} n="mais" /><//></form>
      <div className="flex flex-wrap items-center justify-between mt-2"><${Btn} mini nu className="!px-0" disabled=${!n} onClick=${() => por(k, { ...c, feitos: [] }, `${nomes[k]}: marcações zeradas.`)}>Zerar ciclo<//>${c.hist.length > 0 && html`<span className="text-[13px] text-fraco">${c.hist.slice(-1).map((h) => `${cicloBR(h.ciclo)}: ${h.n} de ${h.de}`)}</span>`}</div></section>`; })}</div>`;
};

/* ---------- Dados e backup ---------- */
const Dados = () => {
  const { s, comitar, avisar, abrir, nuvem, cot, carregarExemplo, voltar, podeVoltar, zerar } = useApp(), arq = useRef(), [txt, setTxt] = useRasc('imp', ''), [msg, setMsg] = useState(null);
  const nome = (t, x) => `playbook-carteira-${t}-${M.hoje()}.${x}`;
  const salvar = async (filename, data) => {
    if (!window.claude?.use) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
    const d = await usar('downloads'); if (!d) { avisar('O download não está disponível aqui. Use Copiar JSON.', 'erro'); return; }
    try { await d.save({ filename, data }); avisar(`${filename} salvo.`); } catch (e) { if (e?.code !== 'declined') avisar('Não foi possível baixar o arquivo. Use Copiar JSON.', 'erro'); }
  };
  const json = () => JSON.stringify({ app: 'Playbook de Carteira', exportadoEm: new Date().toISOString(), ...s }, null, 2);
  const importar = (t, onde) => { try { t = t.trim(); if (!t) throw new Error('Escolha um arquivo ou cole o conteúdo.');
      if (/^\ufeff?[{[]/.test(t)) { let o; try { o = JSON.parse(t.replace(/^\ufeff/, '')); } catch { throw new Error('O JSON está incompleto ou corrompido. Nada foi alterado.'); } const n = M.limpar(o); abrir('confirmar', { titulo: 'Substituir a carteira atual?', texto: `O backup tem ${n.ativos.length} ativos, ${n.eventos.length} lançamentos e ${n.snapshots.length} fotos. Ele substitui tudo o que está aqui.`, ok: 'Substituir', f: () => { comitar(n, 'Backup importado.'); setTxt(''); } }); }
      else { const l = M.lerCSV(t), r = M.aplicarCSV(s, l); r.s.exemplo = s.exemplo; comitar(r.s, `CSV importado: ${r.novos} novos, ${r.mudou} atualizados.`); setTxt(''); } setMsg(null); } catch (e) { setMsg(e.message); } };
  const T = ({ children }) => html`<h2 className="text-[22px] font-bold">${children}</h2>`;
  return html`<div><section className="faixa pt-7 pb-10"><div className="miolo"><h1 className="text-[32px] font-extrabold leading-tight mb-6">Dados e backup</h1>
    <div className="grid lg:grid-cols-2 gap-x-14 gap-y-10">
      <div className="grid gap-3 content-start"><${T}>Exportar<//><p className="text-fraco">O JSON guarda tudo e serve para restaurar. O CSV abre no Excel com vírgula decimal.</p>
        <div className="flex flex-wrap gap-2"><${Btn} forte onClick=${() => salvar(nome('backup', 'json'), json())}>Exportar JSON<//><${Btn} onClick=${() => salvar(nome('posicoes', 'csv'), M.csvPosicoes(s))}>CSV de posições<//><${Btn} onClick=${() => salvar(nome('lancamentos', 'csv'), M.csvLancamentos(s))}>CSV de lançamentos<//><${Btn} nu onClick=${async () => { try { await navigator.clipboard.writeText(json()); avisar('JSON copiado.'); } catch { avisar('O navegador bloqueou a cópia.', 'erro'); } }}>Copiar JSON<//></div>
        <p className="text-sm text-fraco">${s.ativos.length} ativos, ${s.eventos.length} lançamentos, ${s.snapshots.length} fotos do patrimônio.</p></div>
      <div className="grid gap-3 content-start"><${T}>Importar<//><p className="text-fraco">JSON substitui a carteira. CSV atualiza os tickers que já existem e acrescenta os novos; precisa ao menos das colunas Ticker e Quantidade.</p>
        <input ref=${arq} type="file" accept=".json,.csv,.txt" className="hidden" id="d-arq" onChange=${async (e) => { const f = e.target.files[0]; if (f) importar(await f.text()); e.target.value = ''; }} />
        <${Btn} className="justify-self-start" onClick=${() => arq.current.click()}>Escolher arquivo<//>
        <${Campo} id="d-txt" rotulo="Ou cole o conteúdo aqui" erro=${msg}><textarea id="d-txt" rows="4" className="campo !h-auto py-2 font-mono !text-sm" value=${txt} onChange=${(e) => setTxt(e.target.value)} placeholder="Ticker;Classe;Quantidade;Preço Médio;Preço Atual;Peso Alvo (%)" /><//>
        ${txt.trim() && html`<${Btn} className="justify-self-start" onClick=${() => importar(txt)}>Importar texto<//>`}</div>
      <div className="grid gap-3 content-start"><${T}>Exemplo e recomeço<//><p className="text-fraco">O exemplo traz KLBN4, ITUB4, WEGE3, dois FIIs e Tesouro Selic, com preços ilustrativos. Sua carteira fica guardada e volta com um clique.</p>
        <div className="flex flex-wrap gap-2">${podeVoltar && html`<${Btn} forte onClick=${voltar}>Voltar à minha carteira<//>`}<${Btn} onClick=${carregarExemplo}>Carregar exemplo inicial<//><${Btn} onClick=${() => abrir('confirmar', { titulo: 'Apagar tudo e começar do zero?', texto: 'Ativos, lançamentos, fotos e regras voltam ao início. Exporte um JSON antes se quiser guardar.', ok: 'Apagar e recomeçar', f: zerar })}>Começar do zero<//></div></div>
      <div className="grid gap-3 content-start"><${T}>Onde seus dados ficam<//><p className="text-fraco">${nuvem.texto}</p></div>
      <div className="grid gap-3 content-start"><${T}>Preços automáticos<//><p className="text-fraco">${!cot.existe ? 'Funcionam na versão do site no GitHub. Aqui dentro do Claude a página não pode acessar outros sites, então os preços são manuais.' : cot.ligada ? 'Ligados neste navegador, pela brapi.dev.' : 'Desligados. O app pode buscar os preços de ações e FIIs na brapi.dev.'}</p>${cot.existe && html`<${Btn} className="justify-self-start" onClick=${() => abrir('cotacao')}>${cot.ligada ? 'Ajustar' : 'Ligar'}<//>`}</div>
    </div></div></section>
    <section className="faixa py-9 bg-sup"><div className="miolo"><${Titulo} sub="Uma por dia, usadas no gráfico de evolução.">Fotos do patrimônio<//>${s.snapshots.length ? html`<div className="rolar max-h-96"><table className="t w-full text-[15px]"><thead><tr><th>Data</th><th className="!text-right">Ações</th><th className="!text-right">FIIs</th><th className="!text-right">Caixa</th><th /></tr></thead><tbody>${[...s.snapshots].reverse().map((x) => html`<tr key=${x.d}><td>${dataBR(x.d)}</td>${['a', 'f', 'c'].map((k) => html`<td key=${k} className="text-right">${nf(0, 0)(x[k])}</td>`)}<td className="text-right"><button type="button" aria-label=${`Apagar foto de ${dataBR(x.d)}`} className="size-11 inline-grid place-items-center text-fraco hover:text-ink" onClick=${() => comitar({ ...M.copia(s), snapshots: s.snapshots.filter((y) => y.d !== x.d) }, 'Foto apagada.')}><${Icone} n="lixo" /></button></td></tr>`)}</tbody></table></div>` : html`<p className="text-fraco">Nenhuma foto ainda.</p>`}</div></section></div>`;
};

/* ---------- janelas ---------- */
const JAtivo = ({ alvo, classe, fechar }) => {
  const { s, R, comitar, abrir } = useApp(), a = s.ativos.find((x) => x.id === alvo), [erro, setErro] = useState('');
  const [v, setV] = useRasc('j-ativo', a ? { ...a } : { ticker: '', classe: classe || 'acao', papel: 'nucleo', qtd: null, pm: null, preco: null, max: null, alvo: null, status: 'ok' });
  const m = (o) => setV({ ...v, ...o }), cx = v.classe === 'caixa', b = s.regras.blocos[v.classe], outros = s.ativos.filter((x) => x.classe === v.classe && x.id !== alvo).reduce((t, x) => t + x.alvo, 0);
  const salvar = (e) => { e.preventDefault(); const t = v.ticker.trim().toUpperCase();
    if (!t) return setErro('Informe o ticker ou o nome.'); if (s.ativos.some((x) => x.id !== alvo && x.ticker === t && x.classe === v.classe)) return setErro(`${t} já está na carteira. Edite o existente.`);
    if (!cx && v.qtd > 0 && !(v.pm > 0)) return setErro('Informe o preço médio.'); if (!cx && !(v.preco > 0)) return setErro('Informe o preço atual.');
    const n = M.copia(s), novo = M.limparAtivo({ ...v, id: a?.id, ...(cx ? { pm: 1, preco: 1 } : {}), precoEm: !a || a.preco !== v.preco ? M.hoje() : a.precoEm });
    a ? (n.ativos = n.ativos.map((x) => (x.id === a.id ? novo : x))) : n.ativos.push(novo); fechar(); comitar(M.fotografar(n), a ? `${t} atualizado.` : `${t} adicionado.`); };
  return html`<${Janela} titulo=${a ? `Editar ${a.ticker}` : 'Adicionar ativo'} fechar=${fechar}><form onSubmit=${salvar} className="grid grid-cols-2 gap-4">
    <div className="col-span-2"><${Seg} rotulo="Classe" valor=${v.classe} onValor=${(c) => m({ classe: c })} opcoes=${[['acao', 'Ação'], ['fii', 'FII'], ['caixa', 'Caixa']]} /></div>
    <${Campo} id="a-t" className=${cx ? 'col-span-2' : ''} rotulo=${cx ? 'Nome' : 'Ticker'}><input id="a-t" autoFocus=${!a} className="campo uppercase placeholder:normal-case" value=${v.ticker} placeholder=${cx ? 'Tesouro Selic, CDB…' : v.classe === 'fii' ? 'HGLG11' : 'KLBN4'} onChange=${(e) => m({ ticker: e.target.value })} /><//>
    ${cx ? html`<${Campo} id="a-q" rotulo="Saldo"><${Num} id="a-q" pre="R$" valor=${v.qtd} onValor=${(x) => m({ qtd: x })} casas=${2} /><//>` : html`
    <${Campo} id="a-q" rotulo="Quantidade"><${Num} id="a-q" valor=${v.qtd} onValor=${(x) => m({ qtd: x })} /><//>
    <${Campo} id="a-pm" rotulo="Preço médio"><${Num} id="a-pm" pre="R$" valor=${v.pm} onValor=${(x) => m({ pm: x })} /><//>
    <${Campo} id="a-p" rotulo="Preço atual"><${Num} id="a-p" pre="R$" valor=${v.preco} onValor=${(x) => m({ preco: x })} /><//>
    <${Campo} id="a-m" rotulo="Máxima de referência" dica=${v.maxAuto ? 'Máxima de 52 semanas, atualizada sozinha.' : 'Opcional. Sem ela, o desconto usa o PM.'}><${Num} id="a-m" pre="R$" valor=${v.max} onValor=${(x) => m({ max: x, maxAuto: false })} /><//>`}
    <${Campo} id="a-al" rotulo="Peso alvo" dica=${`Do patrimônio total. Restam ${F.pct(Math.max(0, b.alvo - outros))} do alvo de ${M.BLOCOS[v.classe]}.`}><${Num} id="a-al" suf="%" valor=${v.alvo} onValor=${(x) => m({ alvo: x })} casas=${2} /><//>
    ${!cx && html`<${Campo} id="a-s" rotulo="Status da tese"><select id="a-s" className="campo" value=${v.status} onChange=${(e) => m({ status: e.target.value })}><option value="ok">OK</option><option value="revisar">Revisar</option></select><//>`}
    ${v.classe === 'acao' && html`<${Campo} id="a-pp" rotulo="Papel"><select id="a-pp" className="campo" value=${v.papel || 'nucleo'} onChange=${(e) => m({ papel: e.target.value })}><option value="nucleo">Núcleo</option><option value="tatico">Tático</option></select><//>`}
    ${erro && html`<p role="alert" className="col-span-2 text-critico font-semibold">${erro}</p>`}
    <div className="col-span-2 flex flex-wrap justify-between gap-2 mt-2">${a ? html`<${Btn} nu className="!text-critico !px-0" onClick=${() => { fechar(); comitar(M.fotografar({ ...M.copia(s), ativos: s.ativos.filter((x) => x.id !== a.id) }), `${a.ticker} excluído da carteira.`); }}><${Icone} n="lixo" />Excluir<//>` : html`<span />`}<div className="flex gap-2"><${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte type="submit">Salvar<//></div></div></form><//>`;
};

const JProvento = ({ alvo, fechar }) => {
  const { s, R, comitar } = useApp(), ls = ['fii', 'acao'].flatMap((k) => s.ativos.filter((a) => a.classe === k)), [erro, setErro] = useState('');
  const [v, setV] = useRasc('j-prov', { ativoId: alvo || ls[0]?.id || '', valor: null, data: null }), a = s.ativos.find((x) => x.id === v.ativoId), C = R.blocos.caixa, cx = C.valor + (v.valor || 0), pc = (cx / (R.total + (v.valor || 0) || 1)) * 100;
  const ok = (e) => { e.preventDefault(); try { const n = M.provento(s, { ...v, data: v.data || undefined }); fechar(); comitar(n, `${F.r(v.valor)} de ${a.ticker} lançados no caixa.`); } catch (x) { setErro(x.message); } };
  return html`<${Janela} titulo="Lançar dividendo" sub="O valor vai direto para o caixa e fica no histórico." fechar=${fechar}><form onSubmit=${ok} className="grid gap-4">
    <${Campo} id="p-a" rotulo="Ativo"><select id="p-a" className="campo" value=${v.ativoId} onChange=${(e) => setV({ ...v, ativoId: e.target.value })}>${ls.map((x) => html`<option key=${x.id} value=${x.id}>${x.ticker} (${M.CLASSES[x.classe]})</option>`)}</select><//>
    <div className="grid grid-cols-2 gap-4"><${Campo} id="p-v" rotulo="Valor total recebido" dica=${a?.qtd > 0 && v.valor > 0 ? `${reais.format(v.valor / a.qtd)} por cota` : ''}><${Num} id="p-v" autoFocus pre="R$" valor=${v.valor} onValor=${(x) => setV({ ...v, valor: x })} casas=${2} /><//>
      <${Campo} id="p-d" rotulo="Data"><input id="p-d" type="date" className="campo" value=${v.data || M.hoje()} onChange=${(e) => setV({ ...v, data: e.target.value })} /><//></div>
    ${pc > C.max && html`<p className="rounded-xl bg-avisobg px-4 py-3 text-[15px]">Com este valor o caixa vai a ${F.pct(pc)}, acima do teto de ${F.pct(C.max)}. Se não houver queda relevante, lance pelo Motor de Aporte para redirecionar o excesso.</p>`}
    ${erro && html`<p role="alert" className="text-critico font-semibold">${erro}</p>`}<${Rodape}><${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte type="submit" disabled=${!ls.length}>Lançar no caixa<//><//></form><//>`;
};

const JVenda = ({ alvo, fechar }) => {
  const { s, R, comitar } = useApp(), l = R.por[alvo], g = s.regras.gatilho, [erro, setErro] = useState('');
  const [v, setV] = useRasc('j-venda', { qtd: l?.venda?.qtd || null, preco: l?.preco, custos: null, data: null, fora: false });
  if (!l) return null;
  const x = M.simularVenda(l, { qtd: v.qtd || 0, preco: v.preco || 0, custos: v.custos || 0 }), mes = M.doMes(s, (v.data || M.hoje()).slice(0, 7)), C = R.blocos.caixa, pc = ((C.valor + x.liquido) / R.total) * 100, tot = mes.vendas + x.bruto, revis = l.gatilho && l.status !== 'ok';
  const ok = (e) => { e.preventDefault(); try { const n = M.vender(s, { ativoId: alvo, ...v, custos: v.custos || 0, data: v.data || undefined, nota: l.gatilho ? '' : 'Fora do gatilho duplo' }); fechar(); comitar(n, `Venda de ${F.q(v.qtd)} ${l.ticker} registrada. ${F.r(x.liquido)} no caixa.`); } catch (y) { setErro(y.message); } };
  const Cond = ({ ok, t }) => html`<li className="flex items-center gap-2"><span className=${ok ? 'text-bom' : 'text-critico'}><${Icone} n=${ok ? 'certo' : 'x'} /></span>${t}</li>`;
  return html`<${Janela} titulo=${`Venda parcial de ${l.ticker}`} fechar=${fechar}><form onSubmit=${ok} className="grid gap-4">
    <ul className="rounded-xl bg-sup px-4 py-3 text-[15px] grid gap-1"><${Cond} ok=${l.lp >= g.lucro - 1e-9} t=${`Lucro de ${F.pct(l.lp || 0)}; a regra pede ${F.pct(g.lucro)}`} /><${Cond} ok=${l.peso >= l.alvo + g.margem - 1e-9} t=${`Peso de ${F.pct(l.peso)}; a regra pede ${F.pct(l.alvo + g.margem)}`} />
      ${l.venda && html`<li className="font-semibold mt-1">${l.venda.qtd > 0 ? `Sugestão: ${F.q(l.venda.qtd)} ações, ${F.pct(l.venda.pct)} da posição${l.venda.limitada ? ', limitada pelo teto do caixa' : ''}.` : 'O caixa está no teto. Adie a venda.'}</li>`}</ul>
    <div className="grid grid-cols-2 gap-4"><${Campo} id="v-q" rotulo="Quantidade" dica=${`De ${F.q(l.qtd)}${v.qtd > 0 ? `, ${F.pct((v.qtd / l.qtd) * 100)} da posição` : ''}`}><${Num} id="v-q" valor=${v.qtd} onValor=${(q) => setV({ ...v, qtd: q })} /><//><${Campo} id="v-p" rotulo="Preço de venda"><${Num} id="v-p" pre="R$" valor=${v.preco} onValor=${(q) => setV({ ...v, preco: q })} /><//>
      <${Campo} id="v-c" rotulo="Custos"><${Num} id="v-c" pre="R$" valor=${v.custos} onValor=${(q) => setV({ ...v, custos: q })} casas=${2} placeholder="0,00" /><//><${Campo} id="v-d" rotulo="Data"><input id="v-d" type="date" className="campo" value=${v.data || M.hoje()} onChange=${(e) => setV({ ...v, data: e.target.value })} /><//></div>
    <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-[15px] border-t border-linha pt-3">${[['Entra no caixa', F.r(x.liquido)], ['Ganho bruto estimado', `${F.r(x.ganho)}`], ['Caixa depois', `${F.pct(pc)} do patrimônio`], ['Vendas de ações no mês', F.r(tot)]].map(([t, y]) => html`<div key=${t} className="contents"><dt className="text-fraco">${t}</dt><dd className="font-semibold text-right">${y}</dd></div>`)}</dl>
    ${pc > C.max + 0.005 && html`<p className="text-aviso font-semibold text-[15px]">O caixa passaria do teto de ${F.pct(C.max)}.</p>`}
    ${tot > s.regras.limiteVendas && html`<p className="text-aviso font-semibold text-[15px]">As vendas do mês passam de ${F.r(s.regras.limiteVendas)}. O ganho do mês pode ter DARF a pagar.</p>`}
    ${revis && html`<p className="text-aviso font-semibold text-[15px]">A tese deste ativo está em revisão.</p>`}
    ${!l.gatilho && html`<label className="flex items-start gap-3 cursor-pointer"><input type="checkbox" id="v-f" className="size-5 mt-0.5 accent-[var(--ink)]" checked=${v.fora} onChange=${(e) => setV({ ...v, fora: e.target.checked })} /><span className="text-[15px]">O gatilho duplo não disparou. Quero registrar mesmo assim, fora da regra.</span></label>`}
    ${erro && html`<p role="alert" className="text-critico font-semibold">${erro}</p>`}<${Rodape}><${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte type="submit" disabled=${!l.gatilho && !v.fora}>Registrar venda<//><//></form><//>`;
};

const JPrecos = ({ fechar }) => {
  const { s, comitar } = useApp(), ls = s.ativos.filter((a) => a.classe !== 'caixa'), cx = s.ativos.filter((a) => a.classe === 'caixa'), [v, setV] = useRasc('j-precos', {}), [cola, setCola] = useRasc('j-precos-t', '');
  const colar = (t) => { setCola(t); const p = M.lerPrecos(t), n = { ...v }; for (const a of ls) if (p[a.ticker]) n[a.id] = p[a.ticker]; setV(n); }, achou = Object.keys(M.lerPrecos(cola)).filter((t) => ls.some((a) => a.ticker === t)).length;
  const ok = (e) => { e.preventDefault(); const n = M.copia(s); for (const a of n.ativos) { if (a.classe === 'caixa') { if (v[a.id] != null) a.qtd = M.cent(v[a.id]); } else { if (v[a.id] > 0) { a.preco = v[a.id]; if (a.max && a.preco > a.max) a.max = a.preco; } a.precoEm = M.hoje(); } } fechar(); comitar(M.fotografar(n), 'Preços atualizados e foto do dia guardada.'); };
  const linha = (a, r) => html`<label key=${a.id} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-3 py-1.5"><span className="font-semibold truncate">${a.ticker}<span className="block text-[13px] font-normal text-fraco">${r}</span></span><${Num} aria-label=${a.ticker} pre="R$" valor=${v[a.id] ?? (a.classe === 'caixa' ? a.qtd : a.preco)} onValor=${(x) => setV({ ...v, [a.id]: x })} /></label>`;
  return html`<${Janela} titulo="Atualizar preços" sub="Salvar marca todos como atualizados hoje." fechar=${fechar}><form onSubmit=${ok}><${Campo} id="pr-t" rotulo="Colar uma lista" dica=${cola ? `${achou} ${achou === 1 ? 'ativo reconhecido' : 'ativos reconhecidos'}` : 'Uma linha por ativo: KLBN4 3,92'}><textarea id="pr-t" rows="2" className="campo !h-auto py-2" value=${cola} onChange=${(e) => colar(e.target.value)} /><//>
    <div className="mt-4 divide-y divide-linha">${ls.map((a) => linha(a, `de ${dataBR(a.precoEm)}`))}${cx.map((a) => linha(a, 'saldo'))}</div><${Rodape}><${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte type="submit">Salvar<//><//></form><//>`;
};

const JConfirmar = ({ alvo, fechar }) => html`<${Janela} titulo=${alvo.titulo} fechar=${fechar}><p>${alvo.texto}</p><${Rodape}><${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte onClick=${() => { fechar(); alvo.f(); }}>${alvo.ok}<//><//><//>`;
const JConflito = ({ alvo, escolher }) => html`<${Janela} titulo="Há duas versões da sua carteira" fechar=${() => {}}><p>Outro aparelho salvou mudanças enquanto este também tinha mudanças. Escolha qual vale; a outra será substituída.</p>
  <dl className="grid gap-3 mt-4">${[['Neste aparelho', alvo.aqui], ['Na sua conta', alvo.la]].map(([t, x]) => html`<div key=${t} className="rounded-xl bg-sup px-4 py-3"><dt className="font-semibold">${t}</dt><dd className="text-fraco">${F.r(M.resumo(x).total)}, ${x.ativos.length} ativos, ${x.eventos.length} lançamentos</dd></div>`)}</dl>
  <${Rodape}><${Btn} onClick=${() => escolher('la')}>Usar a da conta<//><${Btn} forte onClick=${() => escolher('aqui')}>Usar a deste aparelho<//><//><//>`;

/* ---------- cópia privada na conta (quando a página roda no Claude) ---------- */
function useNuvem(sRef, trocar) {
  const [est, setEst] = useState('local'), [conf, setConf] = useState(null), [temLa, setTem] = useState(false);
  const x = useRef({ meta: ler(CH_SYNC) || { base: null, sujo: false }, ref: null, remoto: null, pronto: false, ocupado: false, timer: 0 }).current;
  const meta = (o) => { x.meta = { ...x.meta, ...o }; gravar(CH_SYNC, x.meta); };
  const enviar = useCallback(async () => {
    if (!x.pronto || !x.meta.sujo || x.ocupado || x.conflito || sRef.current.exemplo) return;
    x.ocupado = true; setEst('enviando'); const s = sRef.current, rev = M.id(); x.minha = rev;
    try { await x.ref.set({ rev, em: new Date().toISOString(), dados: M.copia(s) }); meta({ base: rev, sujo: sRef.current !== s }); x.remoto = { rev, dados: s }; setTem(true); setEst('salvo'); }
    catch (e) { setEst(e?.code === 'invalid_argument' && JSON.stringify(s).length > 24e4 ? 'cheio' : 'erro'); x.ocupado = false; if (e?.code === 'unavailable' && !x.tentou) { x.tentou = true; setTimeout(enviar, 3000); } return; }
    x.ocupado = false; x.tentou = false; if (x.meta.sujo) agendar();
  }, []);
  const agendar = () => { clearTimeout(x.timer); x.timer = setTimeout(enviar, 700); };
  useEffect(() => { let sair = () => {}, vivo = true; (async () => {
    const [db, user] = await Promise.all([usar('db'), usar('user')]), uid = user && (await user.id().catch(() => null)); if (!db || !uid || !vivo) return;
    x.ref = db.doc(`data/users/${uid}/playbook`); setEst('lendo');
    sair = x.ref.onSnapshot((snap) => { if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return; x.pronto = true;
      const r = snap.exists ? snap.data() : null, s = sRef.current;
      if (!r?.dados) { setEst('salvo'); if (!s.exemplo) { meta({ sujo: true }); agendar(); } return; }
      setTem(true); if (x.ocupado && r.rev === x.minha) return; let la; try { la = M.limpar(JSON.parse(JSON.stringify(r.dados))); } catch { return; } x.remoto = { rev: r.rev, dados: la };
      if (r.rev === x.meta.base) { setEst('salvo'); if (x.meta.sujo) agendar(); return; }
      if (x.ocupado) return;
      if (s.exemplo && x.meta.base) { return; }
      if (x.meta.sujo && !s.exemplo) { x.conflito = true; setConf({ aqui: s, la }); return; }
      meta({ base: r.rev, sujo: false }); trocar(la); setEst('salvo');
    }, () => { x.pronto = false; setEst('erro'); }); })(); return () => { vivo = false; sair(); }; }, []);
  return {
    est, conf, temLa, remoto: () => x.remoto,
    mudou: () => { if (!sRef.current.exemplo) { meta({ sujo: true }); agendar(); } },
    puxar: () => { if (x.remoto) { meta({ base: x.remoto.rev, sujo: false }); trocar(x.remoto.dados); } },
    escolher: (q) => { x.conflito = false; setConf(null); if (q === 'la') { meta({ base: x.remoto.rev, sujo: false }); trocar(x.remoto.dados); } else { meta({ base: x.remoto.rev, sujo: true }); agendar(); } },
  };
}
const TEXTO_NUVEM = {
  local: ['Salvo neste navegador', 'Salvos neste navegador a cada mudança. Limpar os dados do navegador apaga a carteira, então exporte o JSON todo mês.'],
  lendo: ['Conferindo sua conta', 'Salvos neste navegador. Procurando a cópia privada na sua conta do Claude.'],
  enviando: ['Salvando…', 'Salvos neste navegador e em uma cópia privada na sua conta do Claude, que só você lê.'],
  salvo: ['Salvo na sua conta', 'Salvos neste navegador e em uma cópia privada na sua conta do Claude, que só você lê. Abra esta página em outro aparelho para continuar de onde parou.'],
  erro: ['Salvo só neste navegador', 'Salvos neste navegador. A cópia na sua conta falhou agora; a próxima mudança tenta de novo. Exporte o JSON por garantia.'],
  cheio: ['Cópia na conta cheia', 'Salvos neste navegador. O histórico passou do tamanho que a cópia na conta aceita: exporte o JSON e apague lançamentos antigos.'],
};

/* ---------- cotações automáticas (brapi.dev), só na versão hospedada fora do Claude ---------- */
const CH_COT = CH + ':cotacao', TICKER = /^[A-Z]{4}\d{1,2}$/;
class ErroCot extends Error { constructor(tipo, m) { super(m); this.tipo = tipo; } }
/* No plano grátis, a cotação de FII sai pelo endereço geral; a de ação, pelo de ações. */
const enderecoCot = (t, fii) => 'https://brapi.dev/api/' + (fii ? 'quote/' : 'v2/stocks/quote?symbols=') + encodeURIComponent(t);
async function cotar({ ticker, fii }, token, tentou) {
  const corta = new AbortController(), h = setTimeout(() => corta.abort(), 15000); let r;
  try { r = await fetch(enderecoCot(ticker, fii), { headers: { Authorization: 'Bearer ' + token }, signal: corta.signal, cache: 'no-store' }); }
  catch { throw new ErroCot('rede', 'Não consegui falar com a brapi.dev. Confira a internet.'); } finally { clearTimeout(h); }
  if (r.status === 401) throw new ErroCot('token', 'A brapi.dev recusou o token. Copie de novo no painel deles.');
  if (r.status === 429) { const s = +r.headers.get('Retry-After') || 3; if (!tentou && s <= 10) { await new Promise((k) => setTimeout(k, s * 1000)); return cotar({ ticker, fii }, token, true); } throw new ErroCot('cota', 'O limite de consultas da brapi.dev foi atingido.'); }
  if (r.status === 404 || r.status === 400 || r.status === 403) return null;
  if (!r.ok) throw new ErroCot('rede', 'A brapi.dev está fora do ar agora.');
  const j = await r.json().catch(() => null), x = (j?.results || []).find((k) => (k.symbol || k.requestedSymbol) === ticker || k.requestedSymbol === ticker), d = x?.data || x, preco = d?.regularMarketPrice;
  if (typeof preco !== 'number' || !(preco > 0) || (d.currency && d.currency !== 'BRL')) return null;
  const t = Date.parse(d.regularMarketTime);
  return { ticker, preco, max: typeof d.fiftyTwoWeekHigh === 'number' ? d.fiftyTwoWeekHigh : 0, em: t ? M.relogioB3(t).d : M.hoje() };
}

function useCotacoes(sRef, aplicar, avisar) {
  const existe = !window.claude?.use, [c, setC] = useState(() => ler(CH_COT) || {}), [indo, setIndo] = useState(false), trava = useRef(false), fn = useRef();
  const por = (o) => { const n = { ...(ler(CH_COT) || {}), ...o }; gravar(CH_COT, n); setC(n); return n; };
  const lista = () => [...new Map(sRef.current.ativos.filter((a) => a.classe !== 'caixa' && TICKER.test(a.ticker)).map((a) => [a.ticker, { ticker: a.ticker, fii: a.classe === 'fii' }])).values()];
  const buscar = async (manual) => {
    if (trava.current) return; trava.current = true; setIndo(true);
    const mes = M.hoje().slice(0, 7), ini = ler(CH_COT) || {}, ok = [], sem = []; let usadas = ini.mes === mes ? ini.usadas || 0 : 0, erro = null;
    por({ tentativa: Date.now(), mes, usadas });
    for (const t of lista()) { try { usadas++; const q = await cotar(t, ini.token); q ? ok.push(q) : sem.push(t.ticker); } catch (e) { erro = { tipo: e.tipo || 'rede', texto: e.tipo ? e.message : 'A resposta da brapi.dev veio em um formato inesperado.' }; break; } }
    const r = ok.length ? aplicar(ok) : { n: 0, avisos: [] };
    por({ usadas, sem: erro ? ini.sem || [] : sem, erro, ...(ok.length || !erro ? { ultima: Date.now() } : {}), ...(r.avisos.length ? { avisos: r.avisos } : {}) });
    trava.current = false; setIndo(false);
    if (manual) erro ? avisar(erro.texto, 'erro') : avisar(`${r.n} ${r.n === 1 ? 'preço atualizado' : 'preços atualizados'}${sem.length ? `. Sem cotação: ${sem.join(', ')}` : ''}.`, 'ok');
  };
  fn.current = () => { if (!existe || document.hidden || trava.current || sRef.current.exemplo) return;
    const k = ler(CH_COT) || {}, agora = Date.now(), n = lista().length;
    if (!k.token || k.erro?.tipo === 'token' || agora - (k.tentativa || 0) < 10 * 6e4) return;
    if (k.mes === M.hoje().slice(0, 7) && ((k.usadas || 0) + n > M.COTA.mes - 20 || (k.erro?.tipo === 'cota' && agora - k.tentativa < 6 * 36e5))) return;
    if (M.deveCotar(agora, k.ultima, n)) buscar(false); };
  useEffect(() => { if (!existe) return; const f = () => fn.current(), h = setInterval(f, 60000); f(); document.addEventListener('visibilitychange', f); return () => { clearInterval(h); document.removeEventListener('visibilitychange', f); }; }, []);
  return { existe, indo, ligada: existe && !!c.token, c, n: lista().length, buscar, intervalo: M.intervaloCotacao(lista().length),
    ligar: async (token) => { const t = lista()[0] || { ticker: 'ITUB4', fii: false }, q = await cotar(t, token); por({ token, erro: null, ultima: 0, tentativa: 0 }); if (!sRef.current.exemplo) buscar(true); return q; },
    desligar: () => { apagar(CH_COT); setC({}); }, limparAvisos: () => por({ avisos: [] }) };
}

const quando = (t) => { const d = new Date(t), h = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return M.hoje(d) === M.hoje() ? `hoje às ${h}` : `em ${dataBR(M.hoje(d))} às ${h}`; };
const FaixaCotacao = () => {
  const { cot, s, abrir } = useApp(); if (!cot.existe || !cot.n) return null; const c = cot.c, bt = 'min-h-11 text-[15px] font-semibold underline underline-offset-4 whitespace-nowrap disabled:opacity-45';
  if (!cot.ligada) return html`<div className="rounded-xl bg-infobg px-4 py-2 mb-5 flex flex-wrap items-center justify-between gap-x-4"><p className="text-[15px] flex-1 min-w-60 py-1"><b>Preços automáticos da B3.</b> Ligue uma vez e o app atualiza ações e FIIs sozinho.</p><button type="button" className=${bt} onClick=${() => abrir('cotacao')}>Ligar</button></div>`;
  return html`<div className="mb-5 grid gap-2"><div className=${`rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-x-4 ${c.erro ? 'bg-avisobg' : 'bg-sup'}`}><p role="status" className="text-[15px] flex-1 min-w-60 py-1">${cot.indo ? 'Buscando preços da B3…' : s.exemplo ? 'Preços automáticos ligados. Eles valem para a sua carteira, não para o exemplo.' : c.erro ? html`<b>${c.erro.texto}</b> ${c.ultima ? `Preços de ${quando(c.ultima).replace(/^em /, '')}.` : ''}` : `Preços da B3 atualizados ${c.ultima ? quando(c.ultima) : 'em instantes'}.`}${!cot.indo && c.sem?.length ? ` Sem cotação para ${c.sem.join(', ')}: edite à mão.` : ''}</p>
    <div className="flex gap-4"><button type="button" className=${bt} disabled=${cot.indo || s.exemplo} onClick=${() => cot.buscar(true)}>Atualizar agora</button><button type="button" className=${bt} onClick=${() => abrir('cotacao')}>Ajustar</button></div></div>
    ${c.avisos?.length > 0 && html`<div className="rounded-xl bg-avisobg px-4 py-2 flex flex-wrap items-center justify-between gap-x-4"><p className="text-[15px] flex-1 min-w-60 py-1">${c.avisos.map((a) => `${a.ticker} foi de ${F.r(a.de)} para ${F.r(a.para)}`).join('; ')}. Se houve desdobramento ou grupamento, ajuste a quantidade e o preço médio.</p><button type="button" className=${bt} onClick=${cot.limparAvisos}>Entendi</button></div>`}</div>`;
};

const JCotacao = ({ fechar }) => {
  const { cot, avisar } = useApp(), [t, setT] = useState(''), [erro, setErro] = useState(''), [vai, setVai] = useState(false), c = cot.c, link = 'font-semibold underline underline-offset-4';
  const ligar = async (e) => { e.preventDefault(); const k = t.trim().replace(/^Bearer\s+/i, ''); if (!k) return setErro('Cole o token da brapi.dev.'); if (!/^[\x21-\x7e]+$/.test(k)) return setErro('Este token tem espaços ou caracteres inválidos. Copie de novo.'); setVai(true); setErro(''); try { await cot.ligar(k); fechar(); } catch (x) { setErro(x.message); setVai(false); } };
  const h = cot.intervalo >= 90 ? `${nf(0, 1)(cot.intervalo / 60)} horas` : `${cot.intervalo} minutos`;
  return html`<${Janela} titulo="Preços automáticos da B3" sub="Ações e FIIs, pela brapi.dev. O saldo da renda fixa continua manual." fechar=${fechar}><form onSubmit=${ligar} className="grid gap-4">
    <ol className="list-decimal pl-5 grid gap-1.5 text-[15px]"><li>Crie uma conta gratuita em <a className=${link} href="https://brapi.dev/dashboard" target="_blank" rel="noopener noreferrer">brapi.dev/dashboard</a>.</li><li>No painel, copie o token em Chaves de API.</li><li>Cole aqui e ligue. O mesmo token serve para ações e FIIs.</li></ol>
    <${Campo} id="ct-t" rotulo=${cot.ligada ? 'Trocar o token' : 'Token da brapi.dev'} erro=${erro} dica="Fica só neste navegador. Não entra no backup nem no GitHub."><input id="ct-t" type="password" autoComplete="off" className="campo" value=${t} onChange=${(e) => setT(e.target.value)} placeholder=${cot.ligada ? 'Um token já está salvo' : ''} /><//>
    <p className="text-[15px] text-fraco">Com ${cot.n} ${cot.n === 1 ? 'ativo' : 'ativos'}, o app busca a cada ${h} durante o pregão e uma vez após o fechamento, enquanto estiver aberto. Assim o plano gratuito, de ${nf(0, 0)(M.COTA.mes)} consultas por mês, é suficiente. Os preços têm atraso de cerca de 30 minutos.${cot.ligada ? ` Usadas neste mês, neste aparelho: ${c.mes === M.hoje().slice(0, 7) ? c.usadas || 0 : 0}.` : ''}</p>
    <${Rodape}>${cot.ligada && html`<${Btn} nu className="!text-critico mr-auto !px-0" onClick=${() => { cot.desligar(); fechar(); avisar('Preços automáticos desligados.', 'ok'); }}>Desligar<//>`}<${Btn} onClick=${fechar}>Cancelar<//><${Btn} forte type="submit" disabled=${vai}>${vai ? 'Testando…' : cot.ligada ? 'Salvar token' : 'Testar e ligar'}<//><//></form><//>`;
};

/* ---------- aplicativo ---------- */
const ABAS = [['visao', 'Visão geral', 'Visão'], ['aporte', 'Motor de aporte', 'Aporte'], ['carteira', 'Carteira', 'Carteira'], ['regras', 'Regras', 'Regras'], ['dados', 'Dados', 'Dados']];
const abaDoHash = () => { const h = location.hash.slice(1); return ABAS.some((a) => a[0] === h) ? h : null; };

const App = ({ ini }) => {
  const [s, setS] = useState(() => { try { const x = ler(CH); if (x) return M.limpar(x); } catch { /* cai no exemplo */ } return M.exemplo(); });
  const sRef = useRef(s), pilha = useRef([]), [aba, setAba] = useState(() => abaDoHash() || ini.aba || 'visao'), [jan, setJan] = useState(ini.jan || null), [toast, setToast] = useState(null), [, tique] = useState(0);
  rasc.$ui = { aba, jan: jan && jan.tipo !== 'confirmar' ? jan : null };
  const trocar = useCallback((n) => { sRef.current = n; setS(n); gravar(CH, n); }, []);
  const nv = useNuvem(sRef, (n) => { pilha.current = []; trocar(n); });
  const avisar = (t, tipo, desf) => setToast({ t, tipo, desf, k: Date.now() });
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), toast.desf ? 9000 : 6000); return () => clearTimeout(h); }, [toast]);
  const comitar = (n, msg, quieto) => { pilha.current = [...pilha.current.slice(-29), sRef.current]; trocar(n); nv.mudou(); if (!discoOk && nv.est === 'local') avisar('O navegador não deixou salvar. Exporte o JSON antes de fechar.', 'erro'); else if (msg && !quieto) avisar(msg, 'ok', true); };
  const desfazer = () => { const p = pilha.current.pop(); if (!p) return; trocar(p); nv.mudou(); avisar('Desfeito.', 'ok'); };
  const cot = useCotacoes(sRef, (l) => { const r = M.aplicarCotacoes(sRef.current, l); if (r.n) { trocar(r.s); nv.mudou(); } return r; }, avisar);
  const ir = (a) => { setAba(a); if (location.hash.slice(1) !== a) { try { history.pushState(null, '', '#' + a); } catch { location.hash = a; } } window.scrollTo(0, 0); };
  useEffect(() => { const h = () => setAba(abaDoHash() || 'visao'), st = (e) => { if (e.key === CH && e.newValue) { try { const n = M.limpar(JSON.parse(e.newValue)); sRef.current = n; setS(n); } catch { /* ignora */ } } }, v = () => { if (!document.hidden) tique((x) => x + 1); };
    addEventListener('hashchange', h); addEventListener('popstate', h); addEventListener('storage', st); document.addEventListener('visibilitychange', v); return () => { removeEventListener('hashchange', h); removeEventListener('popstate', h); removeEventListener('storage', st); document.removeEventListener('visibilitychange', v); }; }, []);
  const abrir = (tipo, alvo = null, classe) => { limparRasc('j-'); setJan({ tipo, alvo, classe }); }, fechar = () => { limparRasc('j-'); setJan(null); };
  const podeVoltar = s.exemplo && (!!ler(CH_ANT) || nv.temLa);
  const voltar = () => { const a = ler(CH_ANT); if (a) { apagar(CH_ANT); comitar(M.limpar(a), 'Sua carteira voltou.'); } else nv.puxar(); limparRasc('motor'); };
  const carregarExemplo = () => { if (!s.exemplo) gravar(CH_ANT, s); limparRasc('motor'); comitar(M.exemplo(), 'Exemplo carregado.'); ir('visao'); };
  const zerar = () => { apagar(CH_ANT); limparRasc('motor'); comitar(M.vazio(), 'Carteira zerada. Comece pelo primeiro ativo.'); ir('visao'); };
  const R = useMemo(() => M.resumo(s), [s]), als = M.alertas(s, F), txt = TEXTO_NUVEM[nv.est];
  const ctx = { s, R, als, ir, abrir, comitar, avisar, carregarExemplo, voltar, podeVoltar, zerar, cot, nuvem: { rotulo: txt[0], texto: txt[1] } };
  const Tela = { visao: Visao, aporte: Aporte, carteira: Carteira, regras: Regras, dados: Dados }[aba], J = jan && { ativo: JAtivo, provento: JProvento, venda: JVenda, precos: JPrecos, confirmar: JConfirmar, cotacao: JCotacao }[jan.tipo];
  return html`<${App$.Provider} value=${ctx}><div className="min-h-dvh flex flex-col">
    <header className="faixa sticky top-0 z-20 bg-bg border-b border-linha"><div className="miolo flex flex-wrap items-center gap-x-6">
      <button type="button" onClick=${() => ir('visao')} className="flex items-center gap-2.5 font-extrabold text-[17px] min-h-12"><svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><path d="M3 19V9" stroke="var(--caixa)" strokeWidth="5" strokeLinecap="round" /><path d="M12 19V5" stroke="var(--acao)" strokeWidth="5" strokeLinecap="round" /><path d="M21 19v-6" stroke="var(--fii)" strokeWidth="5" strokeLinecap="round" /></svg>Playbook de Carteira</button>
      <div className="ml-auto lg:order-last flex items-center gap-1 text-[13px] text-fraco"><span className="hidden sm:inline" role="status">${s.exemplo ? 'Dados de exemplo' : txt[0]}</span><button type="button" title="Desfazer" aria-label="Desfazer última mudança" disabled=${!pilha.current.length} onClick=${desfazer} className="size-11 grid place-items-center rounded-lg hover:bg-sup hover:text-ink disabled:opacity-35"><${Icone} n="desfazer" /></button></div>
      <nav aria-label="Seções" className="w-full lg:w-auto grid grid-cols-5 lg:flex lg:gap-1">${ABAS.map(([k, t, c]) => html`<button key=${k} type="button" aria-current=${aba === k ? 'page' : undefined} onClick=${() => ir(k)} className=${`min-h-12 lg:px-3 text-sm sm:text-[15px] font-semibold border-b-[3px] whitespace-nowrap ${aba === k ? 'border-ink text-ink' : 'border-transparent text-fraco hover:text-ink'}`}><span className="sm:hidden">${c}</span><span className="hidden sm:inline">${t}</span></button>`)}</nav></div></header>
    ${s.exemplo && html`<div className="faixa bg-sup"><div className="miolo py-2 flex flex-wrap items-center gap-x-4 text-[15px]"><p className="flex-1 min-w-60">Carteira de exemplo, com preços ilustrativos. Mexa à vontade.</p>${podeVoltar ? html`<button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick=${voltar}>Voltar à minha carteira</button>` : html`<button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick=${() => { comitar({ ...M.copia(s), exemplo: false }, 'Agora esta é a sua carteira.'); }}>Usar esta como minha</button><button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick=${zerar}>Começar do zero</button>`}</div></div>`}
    <main className="flex-1"><${Tela} key=${aba} /></main>
    <footer className="faixa py-6 border-t border-linha"><div className="miolo"><p className="text-sm text-fraco max-w-[90ch]">Ferramenta de organização e simulação. Não é recomendação de investimento e não substitui a apuração fiscal oficial nem o seu contador.</p></div></footer>
    ${toast && html`<div role=${toast.tipo === 'erro' ? 'alert' : 'status'} className="fixed z-30 inset-x-3 bottom-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-xl flex items-center gap-3 rounded-xl bg-ink text-bg pl-4 pr-2 py-1.5 shadow-xl"><p className="flex-1 py-2 text-[15px]">${toast.t}</p>${toast.desf && html`<button type="button" onClick=${desfazer} className="min-h-11 px-3 font-bold underline underline-offset-4">Desfazer</button>`}<button type="button" aria-label="Fechar aviso" onClick=${() => setToast(null)} className="size-11 grid place-items-center"><${Icone} n="x" /></button></div>`}
    ${nv.conf ? html`<${JConflito} alvo=${nv.conf} escolher=${nv.escolher} />` : J && html`<${J} key=${jan.tipo + (jan.alvo?.titulo || jan.alvo || '')} alvo=${jan.alvo} classe=${jan.classe} fechar=${fechar} />`}
  </div><//>`;
};

/* Um erro inesperado nunca prende os dados: dá para copiar o backup. */
class Rede extends React.Component {
  constructor(p) { super(p); this.state = { e: null }; }
  static getDerivedStateFromError(e) { return { e }; }
  render() { return this.state.e ? html`<div className="faixa py-14"><h1 className="text-2xl font-bold">Algo quebrou nesta tela</h1><p className="mt-2 max-w-[60ch]">Seus dados continuam salvos neste navegador. Recarregue a página; se voltar a acontecer, copie o backup abaixo.</p><textarea readOnly rows="8" className="campo !h-auto mt-4 font-mono text-sm" value=${JSON.stringify(ler(CH))} /></div>` : this.props.children; }
}

let ligado = false;
const ligar = (d) => { if (ligado) return; ligado = true; Object.assign(rasc, d?.rasc || {}); const ui = rasc.$ui || {}; ReactDOM.createRoot(document.getElementById('app')).render(html`<${Rede}><${App} ini=${ui} /><//>`); };
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ rasc: JSON.parse(JSON.stringify(rasc)) }));
hot?.ready ? hot.ready(ligar) : ligar(hot?.data);
}
