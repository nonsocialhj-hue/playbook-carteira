/* Playbook de Carteira: regras e cálculos puros, sem tela.
   Todo peso é % do patrimônio total. Caixa é guardado como saldo (preço 1). */
(function (raiz) {
  'use strict';

  const CLASSES = { acao: 'Ação', fii: 'FII', caixa: 'Caixa' };
  const BLOCOS = { acao: 'Ações', fii: 'FIIs', caixa: 'Caixa' };
  const FOLGA = 0.05; // p.p. ignorados ao comparar peso com alvo

  const REGRAS = {
    blocos: {
      acao: { alvo: 55, min: 45, max: 62 },
      fii: { alvo: 20, min: 15, max: 25 },
      caixa: { alvo: 25, min: 15, max: 30 },
    },
    gatilho: { lucro: 15, margem: 4, vendaMin: 15, vendaMax: 25 },
    degraus: [
      { de: 10, ate: 15, usoMin: 0, usoMax: 20 },
      { de: 15, ate: 25, usoMin: 20, usoMax: 35 },
      { de: 25, ate: null, usoMin: 35, usoMax: 50 },
    ],
    empate: 0.5,
    limiteVendas: 20000,
    diasPreco: 7,
  };

  const CHECKLIST = {
    mensal: [
      'Atualizar preços e saldo da renda fixa',
      'Lançar no caixa os dividendos de FIIs recebidos',
      'Rodar o Motor de Aporte e registrar a execução',
      'Conferir se alguma ação disparou o gatilho duplo',
      'Conferir se o caixa está dentro da banda',
      'Exportar o backup em JSON',
    ],
    trimestral: [
      'Ler o resultado trimestral de cada ação e revisar a tese',
      'Ler o relatório gerencial dos FIIs: vacância, inadimplência e dívida',
      'Reavaliar o peso alvo de cada ativo',
      'Bater quantidades e preço médio com a corretora',
      'Revisar bandas, gatilho e degraus de queda',
    ],
    fiscal: [
      'Somar as vendas de ações do mês e comparar com o limite de isenção',
      'Apurar o ganho líquido e compensar prejuízos anteriores',
      'Se houver imposto, pagar o DARF (código 6015) até o último dia útil do mês seguinte',
      'Guardar as notas de corretagem do mês',
      'Anotar o prejuízo acumulado a compensar',
    ],
  };

  /* ---------- utilidades ---------- */
  const num = (v, p = 0) => (typeof v === 'number' && isFinite(v) ? v : p);
  const pos = (v, p = 0) => Math.max(0, num(v, p));
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const cent = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const pad = (n) => String(n).padStart(2, '0');
  const hoje = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00') - Date.parse(a + 'T12:00')) / 864e5);

  /* "1.234,56", "R$ 10,5", "10.50" e "1.234" (mil) viram número; vazio ou inválido vira null */
  function lerNumero(txt) {
    let t = String(txt == null ? '' : txt).replace(/[R$\s%\u00a0]/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
  }

  /* ---------- estado ---------- */
  function vazio() {
    return {
      v: 1, exemplo: false,
      ativos: [{ id: id(), ticker: 'RENDA FIXA', classe: 'caixa', papel: '', qtd: 0, pm: 1, preco: 1, max: 0, alvo: 25, status: 'ok', precoEm: hoje() }],
      regras: copia(REGRAS), eventos: [], snapshots: [],
      checklist: Object.fromEntries(Object.entries(CHECKLIST).map(([k, l]) => [k, { itens: l.map((t, i) => ({ id: k + i, t })), ciclo: '', feitos: [], hist: [] }])),
    };
  }

  function limparAtivo(a) {
    const classe = CLASSES[a.classe] ? a.classe : 'acao';
    const x = {
      id: String(a.id || id()), ticker: String(a.ticker || '').trim().toUpperCase().slice(0, 24), classe,
      papel: classe === 'acao' ? (a.papel === 'tatico' ? 'tatico' : 'nucleo') : '',
      qtd: pos(a.qtd), pm: pos(a.pm), preco: pos(a.preco), max: pos(a.max),
      alvo: limitar(num(a.alvo), 0, 100), status: a.status === 'revisar' ? 'revisar' : 'ok',
      precoEm: /^\d{4}-\d\d-\d\d$/.test(a.precoEm) ? a.precoEm : hoje(),
    };
    if (a.maxAuto && x.max > 0 && classe !== 'caixa') x.maxAuto = true; // máxima veio da cotação, segue atualizando
    if (classe === 'caixa') { x.qtd = cent(x.qtd * (x.preco || 1)); x.pm = 1; x.preco = 1; x.max = 0; }
    return x;
  }

  function limparRegras(r) {
    const p = copia(REGRAS); r = r || {};
    for (const b of Object.keys(p.blocos)) for (const k of ['alvo', 'min', 'max']) p.blocos[b][k] = limitar(num(r.blocos?.[b]?.[k], p.blocos[b][k]), 0, 100);
    for (const k of Object.keys(p.gatilho)) p.gatilho[k] = limitar(num(r.gatilho?.[k], p.gatilho[k]), 0, 1000);
    p.gatilho.vendaMax = Math.min(100, p.gatilho.vendaMax);
    p.gatilho.vendaMin = Math.min(p.gatilho.vendaMin, p.gatilho.vendaMax);
    if (Array.isArray(r.degraus) && r.degraus.length === 3) p.degraus = r.degraus.map((d, i) => ({
      de: limitar(num(d.de, p.degraus[i].de), 0, 100), ate: i === 2 ? null : limitar(num(d.ate, p.degraus[i].ate), 0, 100),
      usoMin: limitar(num(d.usoMin, p.degraus[i].usoMin), 0, 100), usoMax: limitar(num(d.usoMax, p.degraus[i].usoMax), 0, 100),
    }));
    p.empate = limitar(num(r.empate, p.empate), 0, 20);
    p.limiteVendas = pos(r.limiteVendas, p.limiteVendas);
    p.diasPreco = limitar(num(r.diasPreco, p.diasPreco), 1, 365);
    return p;
  }

  /* Aceita um backup deste app e devolve um estado sempre válido. Lança erro se não for um backup. */
  function limpar(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.ativos)) throw new Error('Este arquivo não é um backup do Playbook de Carteira.');
    const s = vazio(), usados = new Set();
    s.exemplo = !!raw.exemplo;
    s.ativos = raw.ativos.filter((a) => a && typeof a === 'object' && a.ticker).map(limparAtivo).map((a) => { if (usados.has(a.id)) a.id = id(); usados.add(a.id); return a; });
    s.regras = limparRegras(raw.regras);
    const data = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
    s.eventos = (Array.isArray(raw.eventos) ? raw.eventos : []).filter((e) => e && data(e.data) && ['aporte', 'provento', 'compra', 'venda'].includes(e.tipo)).map((e) => {
      const o = { id: String(e.id || id()), data: e.data, tipo: e.tipo, ticker: String(e.ticker || '').slice(0, 40), valor: num(e.valor) };
      for (const k of ['qtd', 'preco', 'custos', 'ganho']) if (typeof e[k] === 'number' && isFinite(e[k])) o[k] = e[k];
      if (e.ativoId) o.ativoId = String(e.ativoId);
      if (e.nota) o.nota = String(e.nota).slice(0, 200);
      if (CLASSES[e.classe]) o.classe = e.classe;
      return o;
    });
    s.snapshots = (Array.isArray(raw.snapshots) ? raw.snapshots : []).filter((x) => x && data(x.d)).map((x) => ({ d: x.d, a: pos(x.a), f: pos(x.f), c: pos(x.c) })).sort((x, y) => (x.d < y.d ? -1 : 1));
    for (const k of Object.keys(CHECKLIST)) {
      const c = raw.checklist?.[k]; if (!c || !Array.isArray(c.itens)) continue;
      s.checklist[k] = {
        itens: c.itens.filter((i) => i && i.t).map((i) => ({ id: String(i.id || id()), t: String(i.t).slice(0, 200) })),
        ciclo: String(c.ciclo || ''), feitos: (Array.isArray(c.feitos) ? c.feitos : []).map(String),
        hist: (Array.isArray(c.hist) ? c.hist : []).filter((h) => h && h.ciclo).map((h) => ({ ciclo: String(h.ciclo), n: num(h.n), de: num(h.de) })).slice(-12),
      };
    }
    return s;
  }

  /* ---------- leitura da carteira ---------- */
  function resumo(s) {
    const r = s.regras, valor = (a) => a.qtd * a.preco;
    const total = s.ativos.reduce((t, a) => t + valor(a), 0);
    const pct = (v) => (total > 0 ? (v / total) * 100 : 0);
    const blocos = {};
    for (const b of Object.keys(BLOCOS)) {
      const lista = s.ativos.filter((a) => a.classe === b), v = lista.reduce((t, a) => t + valor(a), 0);
      blocos[b] = { id: b, nome: BLOCOS[b], valor: v, peso: pct(v), ...r.blocos[b], somaAlvos: lista.reduce((t, a) => t + a.alvo, 0), n: lista.length };
    }
    const linhas = s.ativos.map((a) => {
      const v = valor(a), peso = pct(v), rv = a.classe !== 'caixa';
      const l = { ...a, valor: v, peso, desvio: peso - a.alvo, lp: rv && a.pm > 0 && a.qtd > 0 ? (a.preco / a.pm - 1) * 100 : null, lpValor: rv ? (a.preco - a.pm) * a.qtd : 0 };
      l.desconto = !rv ? 0 : a.max > 0 ? (1 - a.preco / a.max) * 100 : a.pm > 0 ? (1 - a.preco / a.pm) * 100 : 0;
      l.descontoBase = a.max > 0 ? 'da máxima' : 'do PM';
      l.gatilho = a.classe === 'acao' && l.lp != null && l.lp >= r.gatilho.lucro - 1e-9 && peso >= a.alvo + r.gatilho.margem - 1e-9;
      l.venda = l.gatilho ? sugerirVenda(l, total, blocos.caixa.valor, r) : null;
      l.sinal = sinal(l, blocos);
      return l;
    });
    return { total, blocos, linhas, por: Object.fromEntries(linhas.map((l) => [l.id, l])) };
  }

  function sinal(l, blocos) {
    const b = blocos[l.classe];
    if (l.classe === 'caixa') return b.peso < b.min ? 'aportar' : b.peso > b.max ? 'congelar' : 'manter';
    if (l.status === 'revisar') return 'revisar';
    if (l.gatilho) return 'vender';
    if (b.peso >= b.max) return 'congelar';
    if (l.classe === 'fii' && l.desvio > FOLGA) return 'congelar';
    return l.desvio < -FOLGA ? 'aportar' : 'manter';
  }

  /* Vende o bastante para voltar ao alvo, dentro da faixa da regra e sem passar o teto do caixa. */
  function sugerirVenda(l, total, caixa, r) {
    const g = r.gatilho;
    const pct = limitar(((l.valor - (l.alvo / 100) * total) / l.valor) * 100, g.vendaMin, g.vendaMax);
    const cheia = Math.floor((l.qtd * pct) / 100 + 1e-9);
    const sala = Math.max(0, (r.blocos.caixa.max / 100) * total - caixa);
    const qtd = Math.min(cheia, Math.floor(sala / l.preco + 1e-9));
    return { qtd, pct: l.qtd ? (qtd / l.qtd) * 100 : 0, valor: cent(qtd * l.preco), limitada: qtd < cheia, sala };
  }

  /* ---------- motor de aporte ---------- */
  function degrauDe(queda, degraus) {
    const [a, b, c] = degraus;
    return queda > c.de ? 2 : queda >= b.de ? 1 : queda >= a.de ? 0 : -1;
  }

  /* Maior déficit primeiro. Quem fica a até `empate` p.p. do líder do grupo empata e decide no desconto. */
  function ordenar(lista, empate) {
    const falta = [...lista].sort((a, b) => a.desvio - b.desvio), saida = [];
    while (falta.length) {
      const lider = falta[0], grupo = falta.filter((x) => x.desvio - lider.desvio <= empate + 1e-9);
      falta.splice(0, grupo.length);
      grupo.sort((a, b) => b.desconto - a.desconto);
      saida.push(...grupo.map((x) => ({ ...x, empate: grupo.length > 1 })));
    }
    return saida;
  }

  function plano(s, e) {
    const R = resumo(s), r = s.regras, C = r.blocos.caixa;
    const aporte = pos(e.aporte), div = pos(e.dividendos), queda = pos(e.queda);
    const total = R.total + aporte + div;
    let caixa = R.blocos.caixa.valor + (e.somar ? div : 0);
    const teto = (C.max / 100) * total, piso = (C.min / 100) * total, passos = [];

    const nivel = degrauDe(queda, r.degraus), d = nivel >= 0 ? r.degraus[nivel] : null;

    // 1. Transbordo: dividendo que faria o caixa passar do teto vira compra
    let redirecionado = 0; const passouTeto = total > 0 && caixa > teto + 0.005 && !d;
    if (passouTeto && e.somar) { redirecionado = cent(Math.min(div, caixa - teto)); caixa -= redirecionado; }

    // 2. Piso: antes de comprar, o dinheiro novo recompõe a liquidez mínima
    const fluxo = aporte + (e.somar ? 0 : div) + redirecionado;
    const reserva = cent(Math.min(fluxo, Math.max(0, piso - caixa)));

    // 3. Degrau de queda: libera parte do caixa, sem furar o piso
    let uso = 0, usoPct = 0, usoPedido = 0, parcelas = 1;
    if (d) {
      const maximo = nivel === 2 ? 100 : d.usoMax;
      usoPct = limitar(num(e.usoPct, d.usoMax), d.usoMin, Math.max(d.usoMin, maximo));
      parcelas = nivel === 2 ? limitar(Math.round(num(e.parcelas, 3)), 1, 12) : 1;
      usoPedido = cent((caixa * usoPct) / 100 / parcelas);
      uso = cent(limitar(usoPedido, 0, Math.max(0, caixa - piso)));
    }
    const verba = cent(fluxo - reserva + uso);

    // 4. Fila de compra
    const fora = [], aptos = [];
    for (const l of R.linhas) {
      if (l.classe === 'caixa') continue;
      const b = R.blocos[l.classe], falta = (l.alvo / 100) * total - l.valor;
      const motivo = l.status === 'revisar' ? 'Tese em revisão' : !(l.preco > 0) ? 'Sem preço atual'
        : b.peso >= b.max ? `Bloco ${b.nome} no teto da banda`
        : falta <= 0 || l.desvio > FOLGA && l.classe === 'fii' ? (l.classe === 'fii' ? 'Acima do alvo: aportes congelados' : 'No alvo ou acima') : '';
      motivo ? fora.push({ ...l, motivo }) : aptos.push({ ...l, falta });
    }
    const fila = ordenar(aptos, r.empate).map((l) => ({ ...l, sug: 0 }));
    const sala = { acao: (r.blocos.acao.max / 100) * total - R.blocos.acao.valor, fii: (r.blocos.fii.max / 100) * total - R.blocos.fii.valor };
    let resto = verba;
    const comprar = (l, limite) => {
      const q = Math.floor(Math.min(resto, limite, l.falta - l.sug * l.preco, sala[l.classe]) / l.preco + 1e-9);
      if (q > 0) { l.sug += q; const v = q * l.preco; resto = cent(resto - v); sala[l.classe] -= v; }
    };
    if (e.modo === 'dividir') { const soma = fila.reduce((t, l) => t + l.falta, 0); for (const l of fila) comprar(l, (verba * l.falta) / (soma || 1)); }
    for (const l of fila) comprar(l, Infinity);

    return { R, total, fluxo, verba, resto, reserva, redirecionado, passouTeto, excesso: Math.max(0, R.blocos.caixa.valor + (e.somar ? div : 0) - teto), uso, usoPct, usoPedido, parcelas, nivel, degrau: d, piso, teto, fila, fora, aporte, dividendos: div };
  }

  /* Confere uma execução (sugerida ou editada). O caixa absorve toda diferença. */
  function conferir(s, x) {
    const R = resumo(s), gasto = cent(x.itens.reduce((t, i) => t + i.qtd * i.preco, 0));
    const caixa = cent(R.blocos.caixa.valor + pos(x.aporte) + pos(x.dividendos) - gasto);
    const total = R.total + pos(x.aporte) + pos(x.dividendos);
    const p = (v) => (total > 0 ? (v / total) * 100 : 0), somar = (c) => x.itens.reduce((t, i) => t + (R.por[i.id]?.classe === c ? i.qtd * i.preco : 0), 0);
    const depois = { acao: p(R.blocos.acao.valor + somar('acao')), fii: p(R.blocos.fii.valor + somar('fii')), caixa: p(caixa) };
    return { gasto, caixa, total, depois, erro: caixa < -0.004 ? 'As compras passam do dinheiro disponível.' : '', aviso: depois.caixa < s.regras.blocos.caixa.min - 0.01 ? 'Com esta execução o caixa fica abaixo do piso.' : '' };
  }

  /* ---------- operações: recebem o estado e devolvem um novo ---------- */
  function mexerCaixa(s, delta) {
    delta = cent(delta);
    let cx = s.ativos.filter((a) => a.classe === 'caixa');
    if (!cx.length) { const n = limparAtivo({ ticker: 'RENDA FIXA', classe: 'caixa', qtd: 0, preco: 1, alvo: s.regras.blocos.caixa.alvo }); s.ativos.push(n); cx = [n]; }
    if (delta >= 0) { cx[0].qtd = cent(cx[0].qtd + delta); return; }
    let falta = -delta;
    if (cx.reduce((t, a) => t + a.qtd, 0) < falta - 0.004) throw new Error('Saldo em caixa insuficiente.');
    for (const a of cx) { const q = Math.min(a.qtd, falta); a.qtd = cent(a.qtd - q); falta = cent(falta - q); }
  }

  function fotografar(s, d = hoje()) {
    const R = resumo(s); if (!(R.total > 0)) return s;
    const f = { d, a: cent(R.blocos.acao.valor), f: cent(R.blocos.fii.valor), c: cent(R.blocos.caixa.valor) };
    s.snapshots = [...s.snapshots.filter((x) => x.d !== d), f].sort((x, y) => (x.d < y.d ? -1 : 1));
    return s;
  }

  function executar(s0, x, d = hoje()) {
    const s = copia(s0), c = conferir(s, x); if (c.erro) throw new Error(c.erro);
    const lote = id(), itens = x.itens.filter((i) => i.qtd > 0 && i.preco > 0);
    if (!itens.length && !(x.aporte > 0) && !(x.dividendos > 0)) throw new Error('Nada para registrar: informe um aporte ou uma quantidade.');
    mexerCaixa(s, pos(x.aporte) + pos(x.dividendos) - c.gasto);
    if (x.aporte > 0) s.eventos.push({ id: lote + 'a', data: d, tipo: 'aporte', ticker: 'Aporte novo', valor: cent(x.aporte) });
    if (x.dividendos > 0) s.eventos.push({ id: lote + 'd', data: d, tipo: 'provento', ticker: 'FIIs do mês', classe: 'fii', valor: cent(x.dividendos) });
    itens.forEach((i, n) => {
      const a = s.ativos.find((k) => k.id === i.id); if (!a || a.classe === 'caixa') throw new Error('Ativo não encontrado.');
      a.pm = (a.qtd * a.pm + i.qtd * i.preco) / (a.qtd + i.qtd); a.qtd += i.qtd;
      s.eventos.push({ id: lote + n, data: d, tipo: 'compra', ativoId: a.id, ticker: a.ticker, classe: a.classe, qtd: i.qtd, preco: i.preco, valor: cent(i.qtd * i.preco) });
    });
    return fotografar(s);
  }

  function provento(s0, { ativoId, valor, data = hoje() }) {
    const s = copia(s0), a = s.ativos.find((k) => k.id === ativoId);
    if (!a) throw new Error('Escolha o ativo que pagou.');
    if (!(valor > 0)) throw new Error('Informe o valor recebido.');
    mexerCaixa(s, valor);
    s.eventos.push({ id: id(), data, tipo: 'provento', ativoId, ticker: a.ticker, classe: a.classe, valor: cent(valor) });
    return fotografar(s);
  }

  function simularVenda(a, { qtd, preco, custos = 0 }) {
    const bruto = cent(pos(qtd) * pos(preco)), liquido = cent(bruto - pos(custos));
    return { bruto, liquido, ganho: cent(liquido - pos(qtd) * a.pm), ganhoPct: a.pm > 0 ? (preco / a.pm - 1) * 100 : 0 };
  }

  function vender(s0, { ativoId, qtd, preco, custos = 0, data = hoje(), nota = '' }) {
    const s = copia(s0), a = s.ativos.find((k) => k.id === ativoId);
    if (!a || a.classe !== 'acao') throw new Error('Só ações podem ter venda registrada. FIIs seguem a regra sem venda.');
    if (!(qtd > 0) || qtd > a.qtd + 1e-9) throw new Error('A quantidade precisa ser maior que zero e caber na posição.');
    if (!(preco > 0)) throw new Error('Informe o preço da venda.');
    const v = simularVenda(a, { qtd, preco, custos });
    a.qtd = Math.max(0, a.qtd - qtd); mexerCaixa(s, v.liquido);
    s.eventos.push({ id: id(), data, tipo: 'venda', ativoId, ticker: a.ticker, classe: 'acao', qtd, preco, custos: pos(custos), valor: v.bruto, ganho: v.ganho, ...(nota ? { nota } : {}) });
    return fotografar(s);
  }

  function estornarProvento(s0, evId) {
    const s = copia(s0), e = s.eventos.find((x) => x.id === evId); if (!e || e.tipo !== 'provento') throw new Error('Lançamento não encontrado.');
    mexerCaixa(s, -e.valor); s.eventos = s.eventos.filter((x) => x.id !== evId);
    return fotografar(s);
  }

  /* Reparte o alvo do bloco: proporcional aos alvos atuais, ou igual se todos forem zero. */
  function ajustarAlvos(s0) {
    const s = copia(s0);
    for (const b of Object.keys(BLOCOS)) {
      const l = s.ativos.filter((a) => a.classe === b), soma = l.reduce((t, a) => t + a.alvo, 0), alvo = s.regras.blocos[b].alvo;
      let usado = 0;
      l.forEach((a, i) => { a.alvo = i === l.length - 1 ? cent(alvo - usado) : cent(soma > 0 ? (a.alvo / soma) * alvo : alvo / l.length); usado += a.alvo; });
    }
    return s;
  }

  /* ---------- números do mês e alertas ---------- */
  function doMes(s, mes = hoje().slice(0, 7)) {
    const ev = s.eventos.filter((e) => e.data.startsWith(mes)), soma = (l, k = 'valor') => l.reduce((t, e) => t + num(e[k]), 0);
    const pr = ev.filter((e) => e.tipo === 'provento'), ve = ev.filter((e) => e.tipo === 'venda');
    const [y, m] = mes.split('-').map(Number), ini = hoje(new Date(y, m - 12, 1)).slice(0, 7);
    const ano = s.eventos.filter((e) => e.tipo === 'provento' && e.data.slice(0, 7) >= ini && e.data.slice(0, 7) <= mes);
    return { proventos: soma(pr), proventosFii: soma(pr.filter((e) => e.classe === 'fii')), proventos12: soma(ano), vendas: soma(ve), ganho: soma(ve, 'ganho'), nVendas: ve.length };
  }

  function alertas(s, f) {
    const R = resumo(s), out = [], C = R.blocos.caixa, M = doMes(s);
    const add = (nivel, titulo, texto, ir, ativo) => out.push({ nivel, titulo, texto, ir, ativo });
    if (!(R.total > 0)) return out;
    for (const l of R.linhas) if (l.gatilho && l.status === 'ok') add('critico', `${l.ticker}: gatilho duplo disparado`,
      `Lucro de ${f.pct(l.lp)} e peso ${f.pp(l.desvio)} acima do alvo. ` + (l.venda.qtd > 0 ? `Avalie vender ${f.q(l.venda.qtd)} ações (${f.pct(l.venda.pct)} da posição), cerca de ${f.r(l.venda.valor)} para o caixa${l.venda.limitada ? ', já limitado pelo teto do caixa' : ''}.` : 'O caixa já está no teto: adie a venda ou use o valor direto em ativos com déficit.'), 'venda', l.id);
    if (C.peso > C.max) add('atencao', `Caixa em ${f.pct(C.peso)}, acima do teto de ${f.pct(C.max)}`, 'Sem queda relevante, direcione dividendos e fluxo novo para os ativos com maior déficit.', 'aporte');
    if (C.peso < C.min) add('atencao', `Caixa em ${f.pct(C.peso)}, abaixo do piso de ${f.pct(C.min)}`, 'O próximo dinheiro novo recompõe a liquidez antes de qualquer compra.', 'aporte');
    for (const l of R.linhas) if (l.status === 'revisar') add('atencao', `${l.ticker}: tese em revisão`, 'Fica fora da fila de compra até voltar para OK.' + (l.gatilho ? ' O gatilho duplo também está ativo.' : ''), 'carteira');
    for (const b of [R.blocos.acao, R.blocos.fii]) if (b.peso > b.max || b.peso < b.min) add('atencao', `${b.nome} em ${f.pct(b.peso)}, fora da banda de ${f.pct(b.min)} a ${f.pct(b.max)}`, b.peso > b.max ? 'Novos aportes neste bloco estão congelados.' : 'Este bloco tende a liderar a próxima fila de aporte.', 'aporte');
    if (M.vendas > s.regras.limiteVendas) add('atencao', `Vendas de ações no mês: ${f.r(M.vendas)}`, `Passou de ${f.r(s.regras.limiteVendas)}. Veja o checklist fiscal e apure o DARF.`, 'regras');
    const velhos = R.linhas.filter((l) => l.classe !== 'caixa' && l.qtd > 0 && diasEntre(l.precoEm, hoje()) > s.regras.diasPreco);
    if (velhos.length) add('info', `Preço desatualizado em ${velhos.length} ${velhos.length > 1 ? 'ativos' : 'ativo'}`, `${velhos.map((l) => l.ticker).join(', ')}: mais de ${s.regras.diasPreco} dias sem atualização.`, 'precos');
    const soma = s.ativos.reduce((t, a) => t + a.alvo, 0);
    if (Math.abs(soma - 100) > 0.05) add('info', `Os pesos alvo somam ${f.pct(soma)}`, 'Ajuste para 100% para o motor calcular o déficit certo.', 'carteira');
    return out;
  }

  /* ---------- checklist por ciclo ---------- */
  function cicloAtual(k, d = new Date()) { return k === 'trimestral' ? `${d.getFullYear()}-T${Math.floor(d.getMonth() / 3) + 1}` : hoje(d).slice(0, 7); }
  function virarCiclo(c, atual) {
    if (c.ciclo === atual) return c;
    const n = c.itens.filter((i) => c.feitos.includes(i.id)).length;
    return { ...c, ciclo: atual, feitos: [], hist: c.ciclo && n ? [...c.hist, { ciclo: c.ciclo, n, de: c.itens.length }].slice(-12) : c.hist };
  }

  /* ---------- CSV (padrão do Excel brasileiro: ; e vírgula decimal) ---------- */
  const COLUNAS = ['Ticker', 'Classe', 'Papel', 'Quantidade', 'Preço Médio', 'Preço Atual', 'Máxima', 'Peso Alvo (%)', 'Tese'];
  const br = (v, c = 6) => String(Number(num(v).toFixed(c))).replace('.', ',');
  const cel = (v) => { v = String(v); if (/^[=+@]/.test(v)) v = "'" + v; return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = (l) => '\ufeff' + l.map((r) => r.map(cel).join(';')).join('\r\n');

  function csvPosicoes(s) {
    const nomes = { aportar: 'Aportar', manter: 'Manter', vender: 'Avaliar Venda Parcial', congelar: 'Congelar Aporte', revisar: 'Revisar Tese' };
    return csv([[...COLUNAS, 'Valor Total', 'Peso Atual (%)', 'Desvio (p.p.)', 'Lucro/Prejuízo (%)', 'Sinal'],
      ...resumo(s).linhas.map((l) => [l.ticker, CLASSES[l.classe], l.papel === 'tatico' ? 'Tático' : l.papel ? 'Núcleo' : '', br(l.qtd), br(l.pm), br(l.preco), l.max ? br(l.max) : '', br(l.alvo, 2), l.status === 'ok' ? 'OK' : 'Revisar', br(l.valor, 2), br(l.peso, 2), br(l.desvio, 2), l.lp == null ? '' : br(l.lp, 2), nomes[l.sinal]])]);
  }
  function csvLancamentos(s) {
    return csv([['Data', 'Tipo', 'Ativo', 'Quantidade', 'Preço', 'Custos', 'Valor', 'Ganho'],
      ...[...s.eventos].sort((a, b) => (a.data < b.data ? -1 : 1)).map((e) => [e.data.split('-').reverse().join('/'), e.tipo[0].toUpperCase() + e.tipo.slice(1), e.ticker, e.qtd != null ? br(e.qtd) : '', e.preco != null ? br(e.preco) : '', e.custos ? br(e.custos, 2) : '', br(e.valor, 2), e.ganho != null ? br(e.ganho, 2) : ''])]);
  }

  function lerCSV(texto) {
    texto = texto.replace(/^\ufeff/, '');
    const sep = (texto.split('\n')[0].match(/;/g) || []).length ? ';' : texto.split('\n')[0].includes('\t') ? '\t' : ',';
    const linhas = []; let c = '', l = [], q = false;
    for (let i = 0; i < texto.length; i++) {
      const k = texto[i];
      if (q) { if (k === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += k; }
      else if (k === '"') q = true; else if (k === sep) { l.push(c); c = ''; }
      else if (k === '\n') { l.push(c); linhas.push(l); l = []; c = ''; } else if (k !== '\r') c += k;
    }
    if (c || l.length) { l.push(c); linhas.push(l); }
    const lisa = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const cab = (linhas.shift() || []).map(lisa), col = (...n) => cab.findIndex((h) => n.some((x) => h.startsWith(x)));
    const ix = { ticker: col('ticker', 'ativo', 'codigo'), classe: col('classe', 'tipo'), papel: col('papel'), qtd: col('quantidade', 'qtd'), pm: col('preco medio', 'pm'), preco: col('preco atual', 'cotacao'), max: col('maxima'), alvo: col('peso alvo', 'alvo'), tese: col('tese', 'status') };
    if (ix.ticker < 0 || ix.qtd < 0) throw new Error('O CSV precisa ter pelo menos as colunas Ticker e Quantidade.');
    const erros = [], ativos = [];
    linhas.forEach((r, n) => {
      const g = (k) => (ix[k] < 0 ? '' : (r[ix[k]] || '').trim()), t = g('ticker'); if (!t) return;
      const v = (k) => { const x = g(k); if (!x) return 0; const y = lerNumero(x); if (y == null || y < 0) { erros.push(`linha ${n + 2}, ${t}: "${x}" não é um número válido`); return 0; } return y; };
      const cl = lisa(g('classe')), classe = cl.startsWith('fii') || cl.startsWith('fundo') ? 'fii' : /^(caixa|renda)/.test(cl) ? 'caixa' : cl.startsWith('ac') ? 'acao' : /11B?$/i.test(t) && !cl ? 'fii' : 'acao';
      const pm = v('pm'), preco = v('preco') || pm;
      ativos.push({ ticker: t, classe, papel: lisa(g('papel')).startsWith('tat') ? 'tatico' : 'nucleo', qtd: v('qtd'), pm: pm || preco, preco: classe === 'caixa' ? preco || 1 : preco, max: v('max'), alvo: v('alvo'), status: lisa(g('tese')).match(/revis|alerta/) ? 'revisar' : 'ok' });
    });
    if (erros.length) throw new Error('Nada foi importado. ' + erros.slice(0, 3).join('; ') + (erros.length > 3 ? ` e mais ${erros.length - 3}` : '') + '.');
    if (!ativos.length) throw new Error('Nenhum ativo encontrado no CSV.');
    return ativos;
  }

  /* CSV atualiza quem já existe (pelo ticker e classe) e acrescenta os novos. */
  function aplicarCSV(s0, lista) {
    const s = copia(s0); let novos = 0, mudou = 0;
    for (const n of lista) {
      const i = s.ativos.findIndex((a) => a.ticker === n.ticker.trim().toUpperCase() && a.classe === n.classe);
      if (i >= 0) { s.ativos[i] = limparAtivo({ ...n, id: s.ativos[i].id, precoEm: hoje() }); mudou++; } else { s.ativos.push(limparAtivo({ ...n, precoEm: hoje() })); novos++; }
    }
    return { s: fotografar(s), novos, mudou };
  }

  /* "KLBN4 3,92" por linha. Devolve { TICKER: preço } */
  function lerPrecos(texto) {
    const o = {};
    for (const l of texto.split('\n')) { const m = l.trim().match(/^([A-Za-z]{4}\d{1,2}[A-Za-z]?)[\s;:=\t]+(?:R\$\s*)?([\d.,]+)/); if (m) { const v = lerNumero(m[2]); if (v > 0) o[m[1].toUpperCase()] = v; } }
    return o;
  }

  /* ---------- cotações automáticas ---------- */
  const COTA = { mes: 1000, folga: 60, diasUteis: 22, abre: 10 * 60, fecha: 18 * 60 + 30, minimo: 30 };

  /* Relógio de São Paulo, esteja o aparelho em que fuso estiver. */
  function relogioB3(t) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    const d = `${p.year}-${p.month}-${p.day}`, s = new Date(d + 'T12:00Z').getUTCDay();
    return { d, min: +p.hour * 60 + +p.minute, util: s > 0 && s < 6 };
  }

  /* Com 1 ativo por consulta, espaça as rodadas do pregão para a cota do mês durar. Reserva uma para o fechamento. */
  function intervaloCotacao(n) {
    const porDia = (COTA.mes - COTA.folga) / COTA.diasUteis, rodadas = Math.max(1, Math.floor(porDia / Math.max(1, n)) - 1);
    return Math.max(COTA.minimo, Math.ceil((COTA.fecha - COTA.abre) / rodadas));
  }

  /* Durante o pregão, a cada intervalo. Fora dele, uma vez só, para pegar o último fechamento. */
  function deveCotar(agora, ultima, n) {
    if (!n) return false; if (!ultima) return true;
    const a = relogioB3(agora);
    if (a.util && a.min >= COTA.abre && a.min < COTA.fecha) return agora - ultima >= intervaloCotacao(n) * 6e4;
    let f = agora - (a.min - COTA.fecha) * 6e4; // hoje às 18h30
    if (a.min < COTA.fecha) f -= 864e5;
    while (!relogioB3(f).util) f -= 864e5;
    return ultima < f;
  }

  /* lista: [{ ticker, preco, max, em }]. Só mexe em ações e FIIs que ainda estão na carteira. */
  function aplicarCotacoes(s0, lista) {
    const s = copia(s0), avisos = []; let n = 0;
    for (const c of lista) for (const a of s.ativos) {
      if (a.classe === 'caixa' || a.ticker !== c.ticker || !(c.preco > 0)) continue;
      const var_ = a.preco > 0 ? (c.preco / a.preco - 1) * 100 : 0;
      if (Math.abs(var_) >= 35) avisos.push({ ticker: a.ticker, de: a.preco, para: c.preco });
      a.preco = c.preco; a.precoEm = c.em || hoje(); n++;
      if (c.max > 0 && (!a.max || a.maxAuto)) { a.max = c.max; a.maxAuto = true; }
      if (a.max && a.preco > a.max) a.max = a.preco;
    }
    return { s: n ? fotografar(s) : s0, n, avisos };
  }

  /* ---------- exemplo ---------- */
  function exemplo() {
    const s = vazio(), h = new Date(), mes = (n, dia) => hoje(new Date(h.getFullYear(), h.getMonth() - n, dia));
    s.exemplo = true;
    const A = (ticker, classe, qtd, pm, preco, max, alvo, papel) => limparAtivo({ id: 'ex-' + ticker, ticker, classe, qtd, pm, preco, max, alvo, papel });
    s.ativos = [A('KLBN4', 'acao', 3600, 4.2, 3.95, 4.9, 20, 'nucleo'), A('ITUB4', 'acao', 620, 31, 40, 41.5, 20, 'nucleo'), A('WEGE3', 'acao', 270, 44, 48, 56, 15, 'tatico'),
      A('HGLG11', 'fii', 52, 158, 160, 166, 10), A('KNCR11', 'fii', 100, 101, 104, 106, 10), A('TESOURO SELIC', 'caixa', 21600, 1, 1, 0, 25)];
    [[41200, 14900, 17300], [42700, 15300, 18100], [41600, 16200, 19000], [44100, 16700, 18200], [46500, 17000, 19100], [45300, 17600, 20400], [48900, 18100, 20900], [50700, 18500, 21300]]
      .forEach(([a, f, c], i) => s.snapshots.push({ d: mes(8 - i, 28), a, f, c }));
    for (let n = 6; n >= 0; n--) for (const [t, v] of [['HGLG11', 57.2], ['KNCR11', 104 - n * 1.5]]) {
      const d = mes(n, 14); if (d <= hoje()) s.eventos.push({ id: `ex-${t}-${n}`, data: d, tipo: 'provento', ativoId: 'ex-' + t, ticker: t, classe: 'fii', valor: v });
    }
    return fotografar(s);
  }

  raiz.Motor = { CLASSES, BLOCOS, REGRAS, hoje, id, copia, cent, lerNumero, vazio, limpar, limparAtivo, limparRegras, resumo, plano, conferir, executar, provento, simularVenda, vender, estornarProvento, ajustarAlvos, fotografar, doMes, alertas, cicloAtual, virarCiclo, csvPosicoes, csvLancamentos, lerCSV, aplicarCSV, lerPrecos, exemplo, degrauDe, ordenar, diasEntre, COTA, relogioB3, intervaloCotacao, deveCotar, aplicarCotacoes };
})(typeof window !== 'undefined' ? window : globalThis);
