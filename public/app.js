'use strict';

const sections = {
  overview: ['Overview', '▦'], stores: ['Store analysis', '▥'],
  promotions: ['Promotion analysis', '↗'], forecast: ['Forecast', '⌁'],
  factors: ['External factors', '◉'], decisions: ['Recommendations', '✓'],
  simulator: ['What-if simulator', '⇄'],
};
const content = document.querySelector('#content');
const nav = document.querySelector('nav');
const number = new Intl.NumberFormat('en', {maximumFractionDigits: 1});
const compact = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 2});
const fmt = v => v == null || !Number.isFinite(v) ? 'Unavailable' : number.format(v);
const pct = v => v == null || !Number.isFinite(v) ? 'Unavailable' : (v > 0 ? '+' : '') + fmt(v) + '%';
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum = (rows, col) => rows.reduce((value, row) => value + row[col], 0);
const divide = (a, b) => b ? a / b : null;
const change = (a, b) => b && a != null ? 100 * (a / b - 1) : null;
const dateLabel = date => new Date(date + (date.length === 7 ? '-01' : '') + 'T00:00:00Z')
  .toLocaleDateString('en', {month: 'short', ...(date.length === 7 ? {year: '2-digit'} : {day: 'numeric'}), timeZone:'UTC'});

let db, storeId = 1, start, end, forecastDate, force = 'flip', sort = 'average', serial = 0;
const cache = new Map();
const charts = new Map();
const loadsStore = ['stores','promotions','forecast','simulator','decisions'];

async function load(path) {
  const response = await fetch('data/' + path);
  if (!response.ok) throw new Error('Data request failed (' + response.status + ').');
  return response.json();
}

function metric(label, value, note = '') {
  return '<article class="metric"><span>' + label + '</span><strong>' + value + '</strong>' +
    (note ? '<small>' + note + '</small>' : '') + '</article>';
}
const metrics = (...cards) => '<div class="kpis">' + cards.join('') + '</div>';
const panel = (title, body) => '<section class="panel"><h2>' + title + '</h2>' + body + '</section>';
const p = text => '<p>' + text + '</p>';
const intro = (title, subtitle) => '<div class="intro"><h1>' + title + '</h1>' + p(subtitle) + '</div>';
const warn = text => '<p class="warning">' + text + '</p>';
const grid = (a,b) => '<div class="grid">' + a + b + '</div>';
function table(headers, rows, label) {
  return '<div class="table-wrap" tabindex="0" role="region" aria-label="' + label + '"><table><thead><tr>' +
    headers.map(h => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}

function filterBar({store=false, dates=false, forecast=false, ranking=false} = {}) {
  const fields = [];
  if (store) fields.push('<label>Store<select id="store">' +
    db.stores.map(s => '<option value="' + s.id + '"' + (s.id === storeId ? ' selected' : '') + '>Store ' + s.id + '</option>').join('') + '</select></label>');
  if (dates) fields.push(...[['From','start',start],['Through','end',end]].map(([label,id,value]) =>
    '<label>' + label + '<input type="date" id="' + id + '" min="' + db.historyStart +
    '" max="' + db.historyEnd + '" value="' + value + '"></label>'));
  if (forecast) fields.push('<label>Forecast date<input type="date" id="forecast-date" min="' + db.forecastStart +
    '" max="' + db.forecastEnd + '" value="' + forecastDate + '"></label>');
  if (ranking) fields.push('<label>Rank stores by<select id="sort">' +
    [['average','Sales per open day'],['sales','Total sales'],['lift','Promotion lift'],['growth','Historical growth']]
      .map(([value,label]) => '<option value="' + value + '"' + (sort === value ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>');
  return '<form class="filters" id="filters">' + fields.join('') + '<button type="submit">Apply filters</button></form>';
}

function monthly(rows, col) {
  const values = new Map();
  for (const row of rows) {
    const key = row[0].slice(0, 7);
    values.set(key, (values.get(key) || 0) + row[col]);
  }
  return [...values];
}

function line(title, points, label, second = []) {
  if (!points.length && !second.length) return panel(title, p('No observations in this selection.'));
  const key = 'chart-' + charts.size;
  charts.set(key, [points, second]);
  const rows = new Map(points.map(([date, value]) => [date, [date, fmt(value), '—']]));
  for (const [date, value] of second) rows.set(date, [date, rows.get(date)?.[1] ?? '—', fmt(value)]);
  return panel(title, '<canvas id="' + key + '" role="img" aria-label="' + title + '. A data table follows."></canvas>' +
    '<p class="chart-note">' + label + '</p><details><summary>View chart data</summary>' +
    table(second.length ? ['Date','Observed','Forecast'] : ['Date','Value'], [...rows.values()].map(row =>
      second.length ? row : row.slice(0,2)), title + ' data') + '</details>');
}

function draw(canvas, [primary, secondary]) {
  const ctx = canvas.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  const data = [...primary, ...secondary], dates = [...new Set(data.map(row => row[0]))].sort();
  const max = Math.max(...data.map(row => row[1]), 1) * 1.08;
  const left = 49, bottom = h - 31, top = 11, right = w - 12;
  const x = i => left + (right - left) * (dates.length === 1 ? .5 : i / (dates.length - 1));
  const y = v => bottom - (bottom - top) * v / max;
  ctx.font = '11px system-ui'; ctx.fillStyle = '#516b61'; ctx.strokeStyle = '#dce6de';
  for (let i=0; i<=4; i++) {
    const v = max * i / 4, py = y(v);
    ctx.beginPath(); ctx.moveTo(left,py); ctx.lineTo(right,py); ctx.stroke();
    ctx.fillText(compact.format(v), 1, py+4);
  }
  ctx.textAlign = 'center';
  const ticks = Math.min(dates.length, w < 450 ? 4 : 7);
  for (let i=0; i<ticks; i++) {
    const index = Math.round(i * (dates.length - 1) / Math.max(1, ticks-1));
    ctx.fillText(dateLabel(dates[index]), Math.max(29, Math.min(w-25,x(index))), h-8);
  }
  for (const [series,color] of [[primary,'#08765f'],[secondary,'#cc642b']]) {
    if (!series.length) continue;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath();
    series.forEach(([date,v],i) => {
      const px=x(dates.indexOf(date)), py=y(v);
      if (i === 0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
    });
    ctx.stroke();
    if (series.length === 1) {
      ctx.beginPath(); ctx.arc(x(dates.indexOf(series[0][0])),y(series[0][1]),4,0,Math.PI*2); ctx.fill();
    }
  }
}
function redraw() {
  for (const [id, series] of charts) {
    const canvas = document.getElementById(id);
    if (canvas) draw(canvas, series);
  }
}

function scorecard(rows, title) {
  return panel(title, p('Full historical period · open-day averages · growth compares Jan–Jul 2015 with Jan–Jul 2014.') +
    table(['Store','Type','Total sales','Sales/open day','Customers','Sales/customer','Promo lift','Growth','Competition'],
      rows.map(s => ['<a data-store="' + s.id + '" href="#stores">Store ' + s.id + '</a>',esc(s.type.toUpperCase()),
        fmt(s.sales),fmt(s.average),fmt(s.customers),fmt(s.basket),pct(s.lift),pct(s.growth),s.distance == null ? 'Unavailable' : fmt(s.distance)+' m']),
      'Store benchmark'));
}

function overview() {
  const rows = db.daily.filter(row => row[0] >= start && row[0] <= end);
  const sales = sum(rows,1), days = sum(rows,3);
  const ranked = [...db.stores].sort((a,b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity) || a.id-b.id);
  return '<section class="hero"><span class="eyebrow">ROSSMANN STORE SALES</span><h1>Retail sales overview</h1>' +
    '<p>Track store performance, compare promotions, and explore model forecasts.</p></section>' +
    filterBar({dates:true,ranking:true}) +
    metrics(metric('Total sales', compact.format(sales), fmt(sales) + ' sales units'), metric('Sales per open day',fmt(divide(sales,days)),'Across recorded store-days'),
      metric('Total customers',compact.format(sum(rows,2)),fmt(sum(rows,2)) + ' customer visits'),
      metric('Stores in dataset',fmt(db.stores.length),'Full historical coverage')) +
    grid(line('Monthly sales',monthly(rows,1),'Sales units · selected period'),
      panel('Leading stores',table(['Store','Sales per open day','Promo lift'],
        ranked.slice(0,6).map(s=>['<a data-store="' + s.id + '" href="#stores">Store ' + s.id + '</a>',fmt(s.average),pct(s.lift)]),'Leading stores') +
        p('Ranked using the selected scorecard metric across the full history.'))) +
    scorecard(ranked,'Store benchmarking scorecard');
}

function storeAnalysis(store, data) {
  const rows = data.daily.filter(row => row[0] >= start && row[0] <= end);
  const sales = sum(rows,1), customers = sum(rows,2);
  return intro('Store ' + store.id + ' performance','Type ' + esc(store.type.toUpperCase()) + ' · Assortment ' + esc(store.assortment.toUpperCase())) +
    filterBar({store:true,dates:true}) +
    metrics(metric('Total sales',fmt(sales),'Selected dates'),metric('Customer visits',fmt(customers),'Selected dates'),
      metric('Sales per customer',fmt(divide(sales,customers)),'Selected dates'),metric('Sales per open day',fmt(divide(sales,sum(rows,3))),'Selected dates')) +
    grid(line('Monthly store sales',monthly(rows,1),'Sales units · selected period'),line('Monthly customer visits',monthly(rows,2),'Recorded customer visits · selected period')) +
    grid(panel('Same-type peer benchmark',table(['Metric','Value'],[
      ['Store sales per open day',fmt(store.average)],['Peer sales per open day',fmt(store.peerAverage)],
      ['Historical sales growth',pct(store.growth)],['Nearest competition',store.distance == null?'Unavailable':fmt(store.distance)+' m']], 'Peer metrics') +
      p('Full-history peers exclude the selected store. Growth compares total sales for Jan–Jul 2015 against Jan–Jul 2014.')),
      panel('Promotion history',table(['Condition','Open days','Sales per open day'],[
        ['Promotion',fmt(sum(rows,6)),fmt(divide(sum(rows,4),sum(rows,6)))],
        ['No promotion',fmt(sum(rows,9)),fmt(divide(sum(rows,7),sum(rows,9)))]],'Store promotion history')));
}

function promotions(store,data) {
  const rows = data.daily.filter(row => row[0] >= start && row[0] <= end);
  const chain = db.daily.filter(row => row[0] >= start && row[0] <= end);
  function cohort(label,r) {
    const a = sum(r,6), b = sum(r,9), ps = divide(sum(r,4),a), bs = divide(sum(r,7),b),
      pc = divide(sum(r,5),a), bc = divide(sum(r,8),b);
    return [label,fmt(a),fmt(b),fmt(ps),fmt(bs),pct(change(ps,bs)),fmt(pc),fmt(bc),pct(change(pc,bc))];
  }
  return intro('Promotion analysis','Compare sales and customer visits per open day.') + filterBar({store:true,dates:true}) +
    panel('Sales and customer response',table(['Scope','Promo days','Other days','Promo sales','Other sales','Sales lift','Promo customers','Other customers','Traffic lift'],
      [cohort('Store '+store.id,rows),cohort('All stores',chain)],'Promotion cohorts') +
      p('Lift compares the two historical means. Day-of-week, season, and promotion scheduling can influence these differences.') +
      (Math.min(sum(rows,6),sum(rows,9)) < 20 ? warn('Fewer than 20 open observations in at least one store cohort for these dates.') : '')) +
    line('Promotion sales by month',monthly(rows,4),'Sales on promotion days · selected period') +
    panel('Promotion guidance',p('Review the full-history decision rules for this store, then compare forecasts for the same date with and without promotion.') +
      '<a class="button" href="#decisions">View recommendations</a> <a class="button" href="#simulator">Open simulator</a>');
}

function forecast(store,data) {
  const future = data.forecast;
  const prior = data.daily.slice(-30).map(row=>[row[0],row[1]]);
  const validation = db.validation;
  const selected = future.find(row=>row[0]===forecastDate);
  return intro('Sales forecast','Random Forest · prepared Rossmann competition dates') + filterBar({store:true,forecast:true}) +
    (selected ? metrics(metric('Forecast on '+selected[0],fmt(selected[1]),selected[3]?'Open store':'Closed store'),
      metric('Validation MAE',fmt(validation.MAE),'Sales units'),metric('Validation RMSE',fmt(validation.RMSE),'Sales units'),
      metric('Validation P90 error',fmt(validation['90th_Percentile_Absolute_Error']),'Absolute error across validation rows')) :
      warn(future.length ? 'No prepared forecast row for that date.' : 'This store is absent from the competition forecast split.')) +
    line('Observed and predicted daily sales',prior,'Green · last 30 observed rows. Orange · model predictions regenerated with consistent holiday encoding.',future.map(r=>[r[0],r[1]])) +
    grid(panel('Chronological validation',table(['Model','MAE','RMSE','MAPE','R²'],
      db.models.map(([model,mae,rmse,mape,r2])=>[esc(model),fmt(mae),fmt(rmse),fmt(mape)+'%',r2.toFixed(4)]),'Model comparison') +
      p('20 Jun–31 Jul 2015. MAPE uses positive actuals. Validation P90 is an aggregate error statistic. Future labels and calibrated prediction intervals are unavailable.')),
      panel('Global SHAP importance',db.shap.map(([,feature,value])=>'<div class="bar"><div class="bar-head"><span>' +
        esc(feature.replace(/^(num|cat)__/,'')) + '</span><strong>' + fmt(value) +
        '</strong></div><div class="bar-track"><i style="width:'+(100*value/db.shap[0][2])+'%"></i></div></div>').join('') +
        p('Mean absolute contribution across 500 validation rows. SHAP describes model behaviour.') +
        '<details><summary>View supplied Store 1 example</summary><p>This illustration shows one validation record.</p><img class="fig" src="data/local_shap_store1.png" alt="Member 2 local SHAP waterfall for a Store 1 validation record"></details>'));
}

function factors() {
  const names = {StateHoliday:{0:'No state holiday',a:'Public holiday',b:'Easter holiday',c:'Christmas holiday'}, SchoolHoliday:{0:'Outside school holiday',1:'School holiday'}};
  return intro('External factors','Holiday and seasonal patterns in historical Rossmann sales.') +
    panel('Holiday cohorts',table(['Source flag','Group','Recorded days','Open days','Sales per open day','Customer visits'],
      db.holidays.map(([field,code,total,open,avg,customers])=>[field === 'StateHoliday'?'State holiday':'School holiday',
        names[field][code] ?? esc(code),fmt(total),fmt(open),fmt(avg),fmt(customers)]),'Holiday sales') +
      p('State and school holiday flags are separate comparisons. Holiday closures reduce the open-day sample.')) +
    line('Seasonal sales',monthly(db.daily,1),'Monthly total sales · all stores · the series ends in July 2015');
}

function decisions(store) {
  const d = store.decision;
  return intro('Store recommendations','Traceable rules for historical performance, promotion response and forecast demand.') + filterBar({store:true}) +
    metrics(metric('Recent sales change',pct(d.salesChange),'Latest 28 days vs prior 28'),metric('Recent customer change',pct(d.trafficChange),'Latest 28 days vs prior 28'),
      metric('Same-type peer lift',pct(d.peerLift),'Full history'),metric('Peak forecast vs recent sales',pct(d.demandChange),'Peak vs 28-day open-day mean')) +
    panel('Signals for store '+store.id,d.signals.map(([title,message,level])=>'<article class="signal ' + esc(level) + '"><small>' +
      esc(level) + '</small><h3>' + esc(title) + '</h3>' + p(esc(message)) + '</article>').join('')) +
    panel('Rule thresholds',table(['Signal','Threshold'],[['Low sales','Sales per open day falls by at least 15%'],
      ['Low traffic','Customers per open day falls by at least 10%'],['Sales increase','Sales per open day rises by at least 20%'],
      ['Low promotion response','At least 15 percentage points below same-type peers'],
      ['High demand','Peak open-day forecast at least 30% above recent mean'],
      ['Promotion opportunity','Sales lift at least 10% with positive traffic lift']],'Decision rules') +
      p('Recent changes require at least 10 open days in both periods. Promotion rules require at least 20 open days in each historical promotion cohort.'));
}

function simulator(store,data) {
  const row = data.forecast.find(r => r[0] === forecastDate);
  const effective = row ? (force === 'flip' ? 1-row[2] : Number(force)) : 0;
  const scenario = row ? (effective === row[2] ? row[1] : row[4]) : null;
  return intro('What-if simulator','Change the promotion flag for a prepared store and date. The model holds all other features fixed.') +
    filterBar({store:true,forecast:true}) +
    (!row ? warn('No prepared model features for this store and date. Choose a store and date in the forecast split.') :
      panel('Promotion setting','<div class="filters"><label>Scenario promotion<select id="force">' +
        [['flip','Reverse baseline'],['1','Promotion on'],['0','Promotion off']].map(([v,l])=>'<option value="'+v+'"'+(force===v?' selected':'')+'>'+l+'</option>').join('') +
        '</select></label></div>' + p('Store '+store.id+' · '+row[0]+' · '+(row[3]?'Open':'Closed')+
          ' · baseline promotion '+(row[2]?'on':'off')+' · scenario promotion '+(effective?'on':'off')) +
        metrics(metric('Baseline forecast',fmt(row[1])),metric('Scenario forecast',fmt(scenario)),
          metric('Absolute difference',fmt(scenario-row[1])),metric('Percentage difference',pct(change(scenario,row[1])),row[1]?'Relative to baseline':'Zero baseline')) +
        p('This is a model-based comparison of expected sales. Profit, discount costs, and causal lift are outside the model.')));
}

async function render() {
  const token = ++serial, requested = location.hash.slice(1);
  const page = Object.hasOwn(sections,requested) ? requested : 'overview';
  nav.querySelectorAll('a').forEach(a=>a.hash==='#'+page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if (!db) return;
  charts.clear();
  try {
    let data;
    const store = db.stores.find(s=>s.id===storeId);
    if (loadsStore.includes(page)) {
      if (!cache.has(storeId)) {
        content.innerHTML = p('Loading store ' + storeId + '…');
        const loaded = await load('stores/'+store.id+'.json');
        cache.set(store.id,loaded);
      }
      if (token!==serial) return;
      data = cache.get(storeId);
    }
    const pages = {overview,stores:storeAnalysis,promotions,forecast,factors,decisions,simulator};
    content.innerHTML = pages[page](store,data) + '<footer class="footer">Historical actuals through ' +
      db.historyEnd + ' · forecasts '+db.forecastStart+' to '+db.forecastEnd+' · sales units as supplied</footer>';
    redraw();
    document.querySelector('#filters')?.addEventListener('submit', event => {
      event.preventDefault();
      const from = document.querySelector('#start')?.value ?? start;
      const through = document.querySelector('#end')?.value ?? end;
      const date = document.querySelector('#forecast-date')?.value ?? forecastDate;
      if (!from || !through || from > through || !date) {
        document.querySelector('#filter-error')?.remove();
        const error = document.createElement('p');
        error.id='filter-error'; error.role='alert'; error.className='warning';
        error.textContent='Enter a valid date range and forecast date.';
        event.currentTarget.after(error);
        return;
      }
      start=from; end=through; forecastDate=date;
      storeId=Number(document.querySelector('#store')?.value ?? storeId);
      sort=document.querySelector('#sort')?.value ?? sort;
      render();
    });
    document.querySelector('#force')?.addEventListener('change', event => {
      force=event.target.value; render().then(()=>document.querySelector('#force')?.focus());
    });
  } catch (error) {
    if (token===serial) showError(error,render);
  }
}
function showError(error,retry) {
  content.innerHTML = intro('Data unavailable',esc(error.message)) + '<button id="retry">Retry</button>';
  document.querySelector('#retry').addEventListener('click',retry);
}
async function init() {
  try {
    db = await load('index.json');
    start=db.historyStart; end=db.historyEnd; forecastDate=db.forecastStart;
    render();
  } catch (error) { showError(error,init); }
}
nav.innerHTML = Object.entries(sections).map(([id,[label,glyph]]) =>
  '<a href="#'+id+'"><span class="glyph" aria-hidden="true">'+glyph+'</span>'+label+'</a>').join('');
content.addEventListener('click', event => {
  const link=event.target.closest('[data-store]');
  if (!link) return;
  storeId=Number(link.dataset.store);
  if (location.hash==='#stores') render();
});
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();});
window.addEventListener('resize',redraw);
init();
