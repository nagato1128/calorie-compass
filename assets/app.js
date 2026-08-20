/* =========================================================
   カロリーコンパス — アプリ本体
   foods.js / ingredients.js / recipes.js を読み込んだ後に実行される。
   データはすべて端末内(localStorage)。外部送信は一切しない。
   ========================================================= */
'use strict';
(function () {

  var KEY = 'calorie_compass_v1';
  var MEALS = ['朝', '昼', '夕', '間食'];
  var MEAL_ICON = { '朝': '🌅', '昼': '☀️', '夕': '🌙', '間食': '🍪' };
  var SISTER_URL = 'https://nagato1128.github.io/kondate-compass/';

  /* ---------- 状態 ---------- */
  var S = {
    goal: { kcal: 1800, p: 60, weight: null },
    days: {},      /* 'YYYY-MM-DD': {朝:[item], 昼:[], 夕:[], 間食:[]} */
    weights: {},   /* 'YYYY-MM-DD': {w:60.2, fat:null} */
    my: [],        /* マイ食品 */
    recent: [],    /* 最近使った食品名 */
    theme: 'auto',
    tab: 'today'
  };
  var cur = null;              /* 表示中の日付 */
  var addMeal = null, addQuery = '', addCat = '', addMode = 'list', addPick = null, addQty = 1;
  var reviewRange = 7;

  /* ---------- 保存 ---------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function load() {
    try {
      var v = localStorage.getItem(KEY); if (!v) return;
      var o = JSON.parse(v);
      ['goal', 'days', 'weights', 'my', 'recent', 'theme', 'tab'].forEach(function (k) {
        if (o[k] !== undefined) S[k] = o[k];
      });
    } catch (e) { }
  }

  /* ---------- 小物 ---------- */
  var $ = function (s, e) { return (e || document).querySelector(s); };
  var $$ = function (s, e) { return Array.prototype.slice.call((e || document).querySelectorAll(s)); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k) { var a = k.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function shiftKey(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return fmtKey(d); }
  function todayKey() { return fmtKey(new Date()); }
  function r1(n) { return Math.round(n * 10) / 10; }
  function dateLabel(k) {
    var d = parseKey(k), w = ['日', '月', '火', '水', '木', '金', '土'][d.getDay()];
    var t = todayKey();
    var tag = k === t ? '今日' : k === shiftKey(t, -1) ? '昨日' : k === shiftKey(t, 1) ? '明日' : '';
    return { main: (d.getMonth() + 1) + '月' + d.getDate() + '日(' + w + ')', tag: tag };
  }
  var toastT = null;
  function toast(m) {
    var t = $('#toast'); t.textContent = m; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function copyText(text, ok) {
    var done = function () { toast(ok || 'コピーしました'); };
    if (navigator.clipboard && location.protocol !== 'file:') navigator.clipboard.writeText(text).then(done, fb);
    else fb();
    function fb() {
      var ta = document.createElement('textarea'); ta.value = text;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('コピーできませんでした'); }
      document.body.removeChild(ta);
    }
  }

  /* ---------- レシピの栄養を計算(献立コンパスと同じ方式) ---------- */
  var RECIPE_FOODS = [];
  (function () {
    if (typeof RECIPES === 'undefined' || typeof ING === 'undefined') return;
    RECIPES.forEach(function (r) {
      var t = { k: 0, p: 0, f: 0, c: 0, fb: 0, na: 0 };
      r.ing.forEach(function (pair) {
        var d = ING[pair[0]]; if (!d) return;
        var g = pair[1] / 100;
        t.k += d[0] * g; t.p += d[1] * g; t.f += d[2] * g;
        t.c += d[3] * g; t.fb += d[4] * g; t.na += d[5] * g;
      });
      RECIPE_FOODS.push({
        n: r.n, u: '1人前', k: Math.round(t.k), p: r1(t.p), f: r1(t.f),
        c: r1(t.c), fb: r1(t.fb), na: r1(t.na), g: 'レシピ'
      });
    });
  })();

  function allFoods() { return FOODS.concat(S.my).concat(RECIPE_FOODS); }
  function findFood(n) {
    var all = allFoods();
    for (var i = 0; i < all.length; i++) if (all[i].n === n) return all[i];
    return null;
  }

  /* ---------- 集計 ---------- */
  function dayData(k) {
    if (!S.days[k]) S.days[k] = { '朝': [], '昼': [], '夕': [], '間食': [] };
    MEALS.forEach(function (m) { if (!S.days[k][m]) S.days[k][m] = []; });
    return S.days[k];
  }
  function sumItems(items) {
    var t = { k: 0, p: 0, f: 0, c: 0, fb: 0, na: 0 };
    items.forEach(function (it) {
      var q = it.q || 1;
      t.k += it.k * q; t.p += it.p * q; t.f += it.f * q;
      t.c += it.c * q; t.fb += it.fb * q; t.na += it.na * q;
    });
    t.k = Math.round(t.k); t.p = r1(t.p); t.f = r1(t.f);
    t.c = r1(t.c); t.fb = r1(t.fb); t.na = r1(t.na);
    return t;
  }
  function dayTotal(k) {
    var d = S.days[k]; if (!d) return sumItems([]);
    var all = []; MEALS.forEach(function (m) { all = all.concat(d[m] || []); });
    return sumItems(all);
  }
  function hasRecord(k) { var t = dayTotal(k); return t.k > 0; }

  /* ---------- 画面: きょう ---------- */
  function renderToday() {
    var d = dayData(cur), tot = dayTotal(cur), lab = dateLabel(cur);
    var goal = S.goal.kcal || 1800;
    var left = goal - tot.k;
    var pct = Math.min(100, Math.round(tot.k / goal * 100));

    var html = '';
    html += '<div class="datebar">' +
      '<button data-act="day" data-v="-1" aria-label="前の日">‹</button>' +
      '<div class="d">' + lab.main + '<small>' + (lab.tag || '　') + '</small></div>' +
      '<button data-act="day" data-v="1" aria-label="次の日">›</button>' +
      (cur !== todayKey() ? '<button data-act="dayToday" style="width:auto;padding:0 12px;font-size:12px;font-weight:700">今日</button>' : '') +
      '</div>';

    /* ヒーロー */
    html += '<div class="card"><div class="card-body">';
    html += '<div class="hero">' +
      '<div class="big num' + (left < 0 ? ' over' : '') + '">' + (left < 0 ? '+' + (-left) : left) + '</div>' +
      '<div class="cap">' + (left < 0 ? 'kcal オーバー' : '目標まで あと kcal') + '</div>' +
      '<div class="sub num">摂取 ' + tot.k + ' / 目標 ' + goal + ' kcal（' + pct + '%）</div>' +
      '<div class="meter"><i class="' + (left < 0 ? 'over' : '') + '" style="width:' + pct + '%"></i></div>' +
      '</div>';

    var kp = tot.p * 4, kf = tot.f * 9, kc = tot.c * 4, sum = kp + kf + kc || 1;
    html += '<div><div class="pfc">' +
      '<i class="sp" style="width:' + (kp / sum * 100) + '%"></i>' +
      '<i class="sf" style="width:' + (kf / sum * 100) + '%"></i>' +
      '<i class="sc" style="width:' + (kc / sum * 100) + '%"></i></div>' +
      '<div class="legend">' +
      '<span><i class="dot dp"></i>たんぱく質 <b class="num">' + tot.p + '</b>g</span>' +
      '<span><i class="dot df"></i>脂質 <b class="num">' + tot.f + '</b>g</span>' +
      '<span><i class="dot dc"></i>炭水化物 <b class="num">' + tot.c + '</b>g</span>' +
      '</div></div>';

    html += '<div class="stat-row">' +
      '<div><b class="num">' + tot.p + '</b><span>たんぱく質g（目標' + (S.goal.p || 60) + '）</span></div>' +
      '<div><b class="num">' + tot.fb + '</b><span>食物繊維g</span></div>' +
      '<div class="' + (tot.na > 7 ? 'hi' : '') + '"><b class="num">' + tot.na + '</b><span>塩分g</span></div>' +
      '</div>';
    html += '</div></div>';

    /* 食事ごと */
    html += '<div class="card"><div class="card-head"><h2>食べたもの</h2><span class="hint">タップして追加</span></div><div class="card-body">';
    MEALS.forEach(function (m) {
      var items = d[m] || [], t = sumItems(items);
      html += '<div class="meal"><div class="meal-head"><span>' + MEAL_ICON[m] + '</span>' +
        '<span class="t">' + m + '</span><span class="k num">' + t.k + ' kcal</span></div>';
      items.forEach(function (it, i) {
        html += '<div class="food-row"><span class="nm">' + esc(it.n) +
          '<small>' + esc(it.u || '') + (it.q !== 1 ? ' × ' + it.q : '') + '</small></span>' +
          '<span class="kc num">' + Math.round(it.k * (it.q || 1)) + '</span>' +
          '<button class="del" data-act="del" data-m="' + m + '" data-v="' + i + '" aria-label="削除">✕</button></div>';
      });
      html += '<button class="add-btn" data-act="add" data-v="' + m + '">＋ ' + m + 'に追加</button></div>';
    });
    html += '</div></div>';

    html += '<p class="note" style="text-align:center">食べた量が目安と違うときは、追加するときに数量を0.5や1.5に変えてください。</p>';
    $('#view-today').innerHTML = html;
  }

  /* ---------- 画面: 体重 ---------- */
  function weightSeries(days) {
    var out = [], t = todayKey();
    for (var i = days - 1; i >= 0; i--) {
      var k = shiftKey(t, -i);
      if (S.weights[k]) out.push({ k: k, w: S.weights[k].w });
    }
    return out;
  }
  function renderWeight() {
    var t = todayKey(), today = S.weights[t];
    var series = weightSeries(90);
    var html = '';

    html += '<div class="card"><div class="card-head"><h2>体重を記録</h2><span class="hint">' + dateLabel(t).main + '</span></div><div class="card-body">';
    html += '<div class="inline">' +
      '<input class="field" id="wInput" type="number" step="0.1" inputmode="decimal" placeholder="体重 kg" value="' + (today ? today.w : '') + '">' +
      '<input class="field" id="fInput" type="number" step="0.1" inputmode="decimal" placeholder="体脂肪率 %(任意)" value="' + (today && today.fat != null ? today.fat : '') + '">' +
      '</div>';
    html += '<button class="btn btn-primary btn-block" data-act="saveWeight">記録する</button>';
    html += '</div></div>';

    if (series.length >= 2) {
      var first = series[0], last = series[series.length - 1];
      var diff = r1(last.w - first.w);
      html += '<div class="card"><div class="card-head"><h2>体重の推移</h2><span class="hint">' + series.length + '回ぶん</span></div><div class="card-body">';
      html += '<div class="chart">' + weightChartSVG(series) + '</div>';
      html += '<div class="legend"><span><i class="dot dw"></i>体重(kg)</span>' +
        (S.goal.weight ? '<span style="opacity:.8">— — 目標 ' + S.goal.weight + 'kg</span>' : '') + '</div>';
      html += '<div class="stat-row">' +
        '<div><b class="num">' + last.w + '</b><span>いまの体重kg</span></div>' +
        '<div><b class="num">' + (diff > 0 ? '+' : '') + diff + '</b><span>記録開始からkg</span></div>' +
        '<div><b class="num">' + (S.goal.weight ? r1(last.w - S.goal.weight) : '—') + '</b><span>目標まで kg</span></div>' +
        '</div>';
      html += '</div></div>';
    } else {
      html += '<div class="card"><div class="empty"><span class="big">⚖️</span>2回以上記録すると、ここにグラフが出ます。<br>毎朝トイレのあと・同じ服装で測るのがおすすめです。</div></div>';
    }

    if (series.length) {
      html += '<div class="card"><div class="card-head"><h2>記録した日</h2></div><div class="card-body">';
      series.slice().reverse().slice(0, 14).forEach(function (x) {
        var l = dateLabel(x.k);
        html += '<div class="food-row" style="border-top:1px dashed var(--line-soft)">' +
          '<span class="nm">' + l.main + '<small>' + (S.weights[x.k].fat != null ? '体脂肪 ' + S.weights[x.k].fat + '%' : '') + '</small></span>' +
          '<span class="kc num">' + x.w + ' kg</span>' +
          '<button class="del" data-act="delWeight" data-v="' + x.k + '" aria-label="削除">✕</button></div>';
      });
      html += '</div></div>';
    }
    $('#view-weight').innerHTML = html;
  }

  /* 体重の折れ線グラフ */
  function weightChartSVG(series) {
    var W = 340, H = 150, L = 36, R = 14, T = 14, B = 24;
    var iw = W - L - R, ih = H - T - B;
    var ws = series.map(function (s) { return s.w; });
    var min = Math.min.apply(null, ws), max = Math.max.apply(null, ws);
    if (S.goal.weight) { min = Math.min(min, S.goal.weight); max = Math.max(max, S.goal.weight); }
    var span = Math.max(1.5, max - min);
    min = min - span * 0.15; max = max + span * 0.15;
    var x = function (i) { return L + (series.length === 1 ? iw / 2 : iw * i / (series.length - 1)); };
    var y = function (v) { return T + ih - (v - min) / (max - min) * ih; };

    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="体重の推移グラフ">';
    [0, 0.5, 1].forEach(function (p) {
      var v = min + (max - min) * p, yy = y(v);
      s += '<line class="gridline" x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '"/>';
      s += '<text class="axis-t" x="' + (L - 6) + '" y="' + (yy + 3.5) + '" text-anchor="end">' + r1(v) + '</text>';
    });
    if (S.goal.weight) {
      var gy = y(S.goal.weight);
      s += '<line class="refline" x1="' + L + '" y1="' + gy + '" x2="' + (W - R) + '" y2="' + gy + '"/>';
    }
    var pts = series.map(function (d, i) { return x(i) + ',' + y(d.w); }).join(' ');
    s += '<polyline class="wline" points="' + pts + '"/>';
    series.forEach(function (d, i) {
      s += '<circle class="wdot" cx="' + x(i) + '" cy="' + y(d.w) + '" r="4"><title>' + d.k + ' ' + d.w + 'kg</title></circle>';
    });
    var lastI = series.length - 1;
    s += '<text class="val-t" x="' + Math.min(W - R, x(lastI)) + '" y="' + (y(series[lastI].w) - 9) + '" text-anchor="end">' + series[lastI].w + 'kg</text>';
    var f = dateLabel(series[0].k), l = dateLabel(series[lastI].k);
    s += '<text class="axis-t" x="' + L + '" y="' + (H - 6) + '">' + f.main + '</text>';
    s += '<text class="axis-t" x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + l.main + '</text>';
    s += '</svg>';
    return s;
  }

  /* ---------- 画面: ふりかえり ---------- */
  function renderReview() {
    var t = todayKey(), days = [];
    for (var i = reviewRange - 1; i >= 0; i--) {
      var k = shiftKey(t, -i);
      days.push({ k: k, tot: dayTotal(k) });
    }
    var recorded = days.filter(function (d) { return d.tot.k > 0; });
    var goal = S.goal.kcal || 1800;
    var html = '';

    html += '<div class="card"><div class="card-head"><h2>ふりかえり</h2>' +
      '<span class="hint">' + recorded.length + '/' + reviewRange + '日 記録</span></div><div class="card-body">';
    html += '<div class="chips">' +
      '<button class="chip" data-act="range" data-v="7" aria-pressed="' + (reviewRange === 7) + '">7日</button>' +
      '<button class="chip" data-act="range" data-v="14" aria-pressed="' + (reviewRange === 14) + '">14日</button>' +
      '<button class="chip" data-act="range" data-v="30" aria-pressed="' + (reviewRange === 30) + '">30日</button>' +
      '</div>';

    if (!recorded.length) {
      html += '<div class="empty"><span class="big">📊</span>まだ記録がありません。<br>「きょう」から食べたものを入れると、ここにグラフが出ます。</div></div></div>';
      $('#view-review').innerHTML = html;
      return;
    }

    html += '<div class="chart">' + kcalBarsSVG(days, goal) + '</div>';
    html += '<div class="legend"><span><i class="dot dc"></i>摂取カロリー</span>' +
      '<span><i class="dot" style="background:var(--brand)"></i>今日</span>' +
      '<span style="opacity:.8">— — 目標 ' + goal + 'kcal</span></div>';

    var avg = Math.round(recorded.reduce(function (a, b) { return a + b.tot.k; }, 0) / recorded.length);
    var under = recorded.filter(function (d) { return d.tot.k <= goal; }).length;
    var avgP = r1(recorded.reduce(function (a, b) { return a + b.tot.p; }, 0) / recorded.length);
    var avgNa = r1(recorded.reduce(function (a, b) { return a + b.tot.na; }, 0) / recorded.length);
    html += '<div class="stat-row">' +
      '<div><b class="num">' + avg + '</b><span>平均kcal/日</span></div>' +
      '<div><b class="num">' + under + '</b><span>目標内だった日</span></div>' +
      '<div><b class="num">' + avgP + '</b><span>平均たんぱく質g</span></div>' +
      '</div>';

    var msg;
    if (avg <= goal * 0.75) msg = '平均が目標よりかなり少なめです。食べる量が足りないと、体は省エネモードになって減りにくくなります。';
    else if (avg <= goal) msg = '平均は目標の範囲内です。この調子で、記録する日を増やしていきましょう。';
    else msg = '平均が目標を上回っています。まずは飲み物とお菓子の分だけ見直すと、無理なく下がりやすいです。';
    html += '<div class="note-box"><b>' + msg + '</b><br>平均塩分は1日 ' + avgNa + 'g です（目安は6.5g未満）。</div>';
    html += '</div></div>';

    var ws = weightSeries(reviewRange);
    if (ws.length >= 2) {
      html += '<div class="card"><div class="card-head"><h2>同じ期間の体重</h2></div><div class="card-body">';
      html += '<div class="chart">' + weightChartSVG(ws) + '</div>';
      html += '<p class="note">体重は水分や便通で1〜2kg動きます。1日単位ではなく、線の傾きを見てください。</p>';
      html += '</div></div>';
    }
    $('#view-review').innerHTML = html;
  }

  /* 摂取カロリーの棒グラフ */
  function kcalBarsSVG(days, goal) {
    var W = 340, H = 160, L = 34, R = 10, T = 14, B = 30;
    var iw = W - L - R, ih = H - T - B;
    var max = Math.max(goal, Math.max.apply(null, days.map(function (d) { return d.tot.k; }))) * 1.12;
    var n = days.length;
    var bw = Math.max(4, iw / n - (n > 14 ? 2 : 6));
    var y = function (v) { return T + ih - v / max * ih; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="1日の摂取カロリーの棒グラフ">';
    [0, 0.5, 1].forEach(function (p) {
      var v = max * p, yy = y(v);
      s += '<line class="gridline" x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '"/>';
      s += '<text class="axis-t" x="' + (L - 6) + '" y="' + (yy + 3.5) + '" text-anchor="end">' + Math.round(v) + '</text>';
    });
    var gy = y(goal);
    s += '<line class="refline" x1="' + L + '" y1="' + gy + '" x2="' + (W - R) + '" y2="' + gy + '"/>';
    var today = todayKey();
    days.forEach(function (d, i) {
      var cx = L + iw * (i + 0.5) / n, x0 = cx - bw / 2, hgt = d.tot.k / max * ih;
      if (d.tot.k > 0) {
        var yy = y(d.tot.k), rr = Math.min(4, hgt / 2);
        s += '<path class="bar' + (d.k === today ? ' today' : '') + '" d="M' + x0 + ' ' + (T + ih) +
          ' V' + (yy + rr) + ' q0 ' + (-rr) + ' ' + rr + ' ' + (-rr) +
          ' h' + (bw - rr * 2) + ' q' + rr + ' 0 ' + rr + ' ' + rr +
          ' V' + (T + ih) + ' Z"><title>' + d.k + ' ' + d.tot.k + 'kcal</title></path>';
      }
      if (n <= 14) {
        var dd = parseKey(d.k);
        s += '<text class="axis-t" x="' + cx + '" y="' + (H - 14) + '" text-anchor="middle">' + (dd.getMonth() + 1) + '/' + dd.getDate() + '</text>';
        if (d.tot.k > 0) s += '<text class="axis-t" x="' + cx + '" y="' + (H - 3) + '" text-anchor="middle">' + d.tot.k + '</text>';
      }
    });
    s += '<text class="axis-t" x="' + (W - R) + '" y="' + (gy - 4) + '" text-anchor="end">目標</text>';
    s += '</svg>';
    return s;
  }

  /* ---------- 画面: 設定 ---------- */
  function renderSettings() {
    var html = '';
    html += '<div class="card"><div class="card-head"><h2>目標</h2></div><div class="card-body">';
    html += '<div><div class="section-label">1日の目標カロリー</div>' +
      '<div class="inline"><input class="field" id="gKcal" type="number" inputmode="numeric" value="' + (S.goal.kcal || 1800) + '">' +
      '<span class="note">kcal</span></div></div>';
    html += '<div><div class="section-label">1日のたんぱく質の目標</div>' +
      '<div class="inline"><input class="field" id="gP" type="number" inputmode="numeric" value="' + (S.goal.p || 60) + '">' +
      '<span class="note">g</span></div></div>';
    html += '<div><div class="section-label">目標体重（任意）</div>' +
      '<div class="inline"><input class="field" id="gW" type="number" step="0.1" inputmode="decimal" value="' + (S.goal.weight != null ? S.goal.weight : '') + '">' +
      '<span class="note">kg</span></div></div>';
    html += '<button class="btn btn-primary btn-block" data-act="saveGoal">保存する</button>';
    html += '<div class="note-box"><b>目標カロリーがわからないときは</b><br>' +
      '体重(kg) × 25〜30 が1日の目安です。減らしたい場合はそこから200〜300kcal引きます。<br>' +
      '<div class="inline" style="margin-top:8px"><input class="field" id="calcW" type="number" step="0.1" inputmode="decimal" placeholder="体重kg" style="max-width:110px">' +
      '<select class="field" id="calcA" style="max-width:130px"><option value="25">あまり動かない</option><option value="28" selected>ふつう</option><option value="32">よく動く</option></select>' +
      '<button class="btn btn-sm" data-act="calcGoal">計算</button></div>' +
      '<div id="calcOut" style="margin-top:6px"></div></div>';
    html += '</div></div>';

    html += '<div class="card"><div class="card-head"><h2>マイ食品</h2><span class="hint">' + S.my.length + '件</span></div><div class="card-body">';
    if (!S.my.length) html += '<p class="note">よく食べるものを登録しておくと、次から一発で記録できます。追加画面の「自分で入力」から登録できます。</p>';
    S.my.forEach(function (m, i) {
      html += '<div class="food-row" style="border-top:1px dashed var(--line-soft)">' +
        '<span class="nm">' + esc(m.n) + '<small>' + esc(m.u || '') + '</small></span>' +
        '<span class="kc num">' + m.k + ' kcal</span>' +
        '<button class="del" data-act="delMy" data-v="' + i + '" aria-label="削除">✕</button></div>';
    });
    html += '</div></div>';

    html += '<div class="card"><div class="card-head"><h2>データ</h2></div><div class="card-body">';
    html += '<p class="note">記録はこの端末の中だけに保存されています。機種変更のときは、下のバックアップをコピーして新しい端末に貼り付けてください。</p>';
    html += '<div class="btn-row"><button class="btn btn-sm" data-act="backup">📋 バックアップをコピー</button>' +
      '<button class="btn btn-sm btn-ghost" data-act="restoreOpen">復元する</button></div>';
    html += '<div id="restoreBox" hidden><textarea class="field" id="restoreText" rows="4" placeholder="バックアップの文字列を貼り付け"></textarea>' +
      '<button class="btn btn-sm btn-block" data-act="restore" style="margin-top:8px">この内容で復元する</button></div>';
    html += '<button class="btn btn-sm btn-ghost" data-act="reset" style="color:var(--warn)">すべての記録を消す</button>';
    html += '</div></div>';

    html += '<div class="card"><div class="card-head"><h2>このアプリについて</h2></div><div class="card-body">';
    html += '<p class="note">栄養の数値は日本食品標準成分表と一般的な外食の標準量をもとにした<b>概算</b>です。お店や作り方で前後します。' +
      '体調に不安がある方、治療中の方は、医師や管理栄養士の指示を優先してください。</p>';
    html += '<a class="btn btn-block" href="' + SISTER_URL + '" target="_blank" rel="noopener">🧭 献立が決まらない日は「献立コンパス」</a>';
    html += '</div></div>';
    $('#view-settings').innerHTML = html;
  }

  /* ---------- 追加シート ---------- */
  function openAdd(meal) {
    addMeal = meal; addQuery = ''; addCat = ''; addMode = 'list'; addPick = null; addQty = 1;
    renderAdd();
    $('#sheetBg').classList.add('show');
    document.body.style.overflow = 'hidden';
  }
  function closeAdd() {
    $('#sheetBg').classList.remove('show');
    document.body.style.overflow = '';
    addPick = null;
  }
  function renderAdd() {
    $('#sheetTitle').textContent = addMeal + 'に追加';
    var b = $('#sheetBody'), html = '';

    if (addPick) {
      var q = addQty, it = addPick;
      html += '<div class="card" style="margin:0"><div class="card-body">';
      html += '<div style="font-size:16px;font-weight:800">' + esc(it.n) + '</div>';
      html += '<div class="note">' + esc(it.u || '') + ' あたり ' + it.k + 'kcal</div>';
      html += '<div class="inline" style="justify-content:space-between"><span class="section-label" style="margin:0">数量</span>' +
        '<div class="stepper"><button data-act="qty" data-v="-0.5">−</button><span class="num">× ' + q + '</span><button data-act="qty" data-v="0.5">＋</button></div></div>';
      html += '<div class="stat-row">' +
        '<div><b class="num">' + Math.round(it.k * q) + '</b><span>kcal</span></div>' +
        '<div><b class="num">' + r1(it.p * q) + '</b><span>たんぱく質g</span></div>' +
        '<div><b class="num">' + r1(it.f * q) + '</b><span>脂質g</span></div>' +
        '</div>';
      html += '<button class="btn btn-primary btn-block" data-act="doAdd">' + addMeal + 'に追加する</button>';
      html += '<button class="btn btn-ghost btn-block" data-act="unpick">← 選び直す</button>';
      html += '</div></div>';
      b.innerHTML = html;
      return;
    }

    if (addMode === 'custom') {
      html += '<div class="card" style="margin:0"><div class="card-body">';
      html += '<div class="section-label">自分で入力する</div>';
      html += '<input class="field" id="cName" placeholder="名前（例: 母のカレー）">';
      html += '<div class="inline"><input class="field" id="cK" type="number" inputmode="numeric" placeholder="kcal">' +
        '<input class="field" id="cU" placeholder="分量（例: 1皿）"></div>';
      html += '<div class="inline"><input class="field" id="cP" type="number" step="0.1" inputmode="decimal" placeholder="たんぱく質g(任意)">' +
        '<input class="field" id="cF" type="number" step="0.1" inputmode="decimal" placeholder="脂質g(任意)">' +
        '<input class="field" id="cC" type="number" step="0.1" inputmode="decimal" placeholder="炭水化物g(任意)"></div>';
      html += '<label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cSave" checked style="width:18px;height:18px;accent-color:var(--brand)">マイ食品にも保存する（次から一発で選べます）</label>';
      html += '<button class="btn btn-primary btn-block" data-act="addCustom">追加する</button>';
      html += '<button class="btn btn-ghost btn-block" data-act="mode" data-v="list">← 一覧から選ぶ</button>';
      html += '<p class="note">お菓子や飲み物のパッケージにある「栄養成分表示」の数字をそのまま入れると正確です。</p>';
      html += '</div></div>';
      b.innerHTML = html;
      return;
    }

    html += '<input class="field" id="addSearch" type="search" placeholder="食べたものを検索（例: カレー、ごはん）" value="' + esc(addQuery) + '">';
    html += '<div class="chips">' +
      '<button class="chip" data-act="cat" data-v="" aria-pressed="' + (addCat === '') + '">よく使う</button>';
    FOOD_CATS.forEach(function (c) {
      html += '<button class="chip" data-act="cat" data-v="' + c + '" aria-pressed="' + (addCat === c) + '">' + c + '</button>';
    });
    html += '<button class="chip" data-act="cat" data-v="マイ食品" aria-pressed="' + (addCat === 'マイ食品') + '">マイ食品</button>';
    html += '<button class="chip" data-act="cat" data-v="レシピ" aria-pressed="' + (addCat === 'レシピ') + '">レシピ</button>';
    html += '</div>';
    html += '<button class="btn btn-sm btn-block" data-act="mode" data-v="custom">✎ 一覧にないものを自分で入力</button>';

    var list = [];
    var q = addQuery.trim();
    if (q) {
      list = allFoods().filter(function (f) { return f.n.indexOf(q) >= 0; }).slice(0, 60);
    } else if (addCat === '') {
      list = S.recent.map(findFood).filter(Boolean).slice(0, 20);
      if (!list.length) list = FOODS.filter(function (f) { return f.g === '主食' || f.g === '丼・麺・定食'; }).slice(0, 14);
    } else if (addCat === 'マイ食品') {
      list = S.my.slice();
    } else if (addCat === 'レシピ') {
      list = RECIPE_FOODS.slice();
    } else {
      list = FOODS.filter(function (f) { return f.g === addCat; });
    }

    if (!list.length) {
      html += '<div class="empty">見つかりませんでした。<br>「自分で入力」から追加できます。</div>';
    } else {
      list.forEach(function (f) {
        html += '<button class="pick" data-act="pick" data-v="' + esc(f.n) + '">' +
          '<span class="nm">' + esc(f.n) + '<small>' + esc(f.u || '') + '</small></span>' +
          '<span class="kc num">' + f.k + ' kcal</span></button>';
      });
    }
    b.innerHTML = html;
  }

  function addItem(food, q) {
    var d = dayData(cur);
    d[addMeal].push({ n: food.n, u: food.u, k: food.k, p: food.p, f: food.f, c: food.c, fb: food.fb || 0, na: food.na || 0, q: q });
    S.recent = [food.n].concat(S.recent.filter(function (x) { return x !== food.n; })).slice(0, 30);
    save();
  }

  /* ---------- タブ ---------- */
  function setTab(t) {
    S.tab = t; save();
    $$('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.v === t)); });
    $$('.view').forEach(function (v) { v.hidden = v.id !== 'view-' + t; });
    if (t === 'today') renderToday();
    if (t === 'weight') renderWeight();
    if (t === 'review') renderReview();
    if (t === 'settings') renderSettings();
    window.scrollTo(0, 0);
  }
  function applyTheme() {
    var root = document.documentElement;
    if (S.theme === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', S.theme);
    var el = $('#themeBtn'); if (el) el.textContent = { auto: '🌗', light: '☀️', dark: '🌙' }[S.theme];
  }

  /* ---------- イベント ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var a = el.dataset.act, v = el.dataset.v;
    switch (a) {
      case 'tab': setTab(v); break;
      case 'theme':
        S.theme = S.theme === 'auto' ? 'light' : S.theme === 'light' ? 'dark' : 'auto';
        applyTheme(); save(); break;
      case 'day': cur = shiftKey(cur, +v); renderToday(); break;
      case 'dayToday': cur = todayKey(); renderToday(); break;
      case 'add': openAdd(v); break;
      case 'del': {
        var d = dayData(cur); d[el.dataset.m].splice(+v, 1); save(); renderToday(); break;
      }
      case 'closeAdd': closeAdd(); break;
      case 'cat': addCat = v; addQuery = ''; renderAdd(); break;
      case 'mode': addMode = v; renderAdd(); break;
      case 'pick': addPick = findFood(v); addQty = 1; renderAdd(); break;
      case 'unpick': addPick = null; renderAdd(); break;
      case 'qty': addQty = Math.max(0.5, Math.round((addQty + parseFloat(v)) * 2) / 2); renderAdd(); break;
      case 'doAdd': addItem(addPick, addQty); closeAdd(); renderToday(); toast('追加しました'); break;
      case 'addCustom': {
        var n = $('#cName').value.trim(), k = parseFloat($('#cK').value);
        if (!n || !(k >= 0)) { toast('名前とkcalを入れてください'); break; }
        var food = {
          n: n, u: $('#cU').value.trim() || '1回分', k: Math.round(k),
          p: parseFloat($('#cP').value) || 0, f: parseFloat($('#cF').value) || 0,
          c: parseFloat($('#cC').value) || 0, fb: 0, na: 0, g: 'マイ食品'
        };
        if ($('#cSave').checked && !S.my.some(function (m) { return m.n === food.n; })) S.my.push(food);
        addItem(food, 1); closeAdd(); renderToday(); toast('追加しました'); break;
      }
      case 'saveWeight': {
        var w = parseFloat($('#wInput').value), f2 = parseFloat($('#fInput').value);
        if (!(w > 0)) { toast('体重を入れてください'); break; }
        S.weights[todayKey()] = { w: r1(w), fat: isNaN(f2) ? null : r1(f2) };
        save(); renderWeight(); toast('記録しました'); break;
      }
      case 'delWeight': delete S.weights[v]; save(); renderWeight(); break;
      case 'range': reviewRange = +v; renderReview(); break;
      case 'saveGoal': {
        var gk = parseInt($('#gKcal').value, 10), gp = parseInt($('#gP').value, 10), gw = parseFloat($('#gW').value);
        if (gk > 0) S.goal.kcal = gk;
        if (gp > 0) S.goal.p = gp;
        S.goal.weight = gw > 0 ? r1(gw) : null;
        save(); renderSettings(); toast('保存しました'); break;
      }
      case 'calcGoal': {
        var cw = parseFloat($('#calcW').value), ca = parseFloat($('#calcA').value);
        if (!(cw > 0)) { toast('体重を入れてください'); break; }
        var day = Math.round(cw * ca / 10) * 10;
        $('#calcOut').innerHTML = '<b class="num" style="font-size:15px">1日 約' + day + 'kcal</b>' +
          '（減量するなら ' + (day - 300) + '〜' + (day - 200) + 'kcal）' +
          ' <button class="btn btn-sm" data-act="useCalc" data-v="' + (day - 250) + '">この値を使う</button>';
        break;
      }
      case 'useCalc': S.goal.kcal = parseInt(v, 10); save(); renderSettings(); toast('目標を更新しました'); break;
      case 'delMy': S.my.splice(+v, 1); save(); renderSettings(); break;
      case 'backup': copyText(JSON.stringify(S), 'バックアップをコピーしました'); break;
      case 'restoreOpen': $('#restoreBox').hidden = !$('#restoreBox').hidden; break;
      case 'restore': {
        try {
          var o = JSON.parse($('#restoreText').value);
          if (!o || typeof o !== 'object') throw 0;
          ['goal', 'days', 'weights', 'my', 'recent'].forEach(function (k2) { if (o[k2] !== undefined) S[k2] = o[k2]; });
          save(); renderSettings(); toast('復元しました');
        } catch (err) { toast('うまく読み込めませんでした'); }
        break;
      }
      case 'reset':
        if (confirm('すべての記録を消します。元に戻せません。よろしいですか？')) {
          S.days = {}; S.weights = {}; S.recent = []; save(); renderSettings(); toast('消しました');
        }
        break;
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'addSearch') { addQuery = e.target.value; renderAddListOnly(); }
  });
  function renderAddListOnly() {
    var q = addQuery.trim(), list;
    if (q) list = allFoods().filter(function (f) { return f.n.indexOf(q) >= 0; }).slice(0, 60);
    else if (addCat === '') list = S.recent.map(findFood).filter(Boolean).slice(0, 20);
    else if (addCat === 'マイ食品') list = S.my.slice();
    else if (addCat === 'レシピ') list = RECIPE_FOODS.slice();
    else list = FOODS.filter(function (f) { return f.g === addCat; });
    var old = $$('#sheetBody .pick').concat($$('#sheetBody .empty'));
    old.forEach(function (n) { n.remove(); });
    var frag = document.createElement('div');
    if (!list.length) frag.innerHTML = '<div class="empty">見つかりませんでした。<br>「自分で入力」から追加できます。</div>';
    else frag.innerHTML = list.map(function (f) {
      return '<button class="pick" data-act="pick" data-v="' + esc(f.n) + '">' +
        '<span class="nm">' + esc(f.n) + '<small>' + esc(f.u || '') + '</small></span>' +
        '<span class="kc num">' + f.k + ' kcal</span></button>';
    }).join('');
    while (frag.firstChild) $('#sheetBody').appendChild(frag.firstChild);
  }

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAdd(); });
  $('#sheetBg').addEventListener('click', function (e) { if (e.target === this) closeAdd(); });

  /* ---------- 起動 ---------- */
  load();
  cur = todayKey();
  applyTheme();
  setTab(S.tab && ['today', 'weight', 'review', 'settings'].indexOf(S.tab) >= 0 ? S.tab : 'today');

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () { }); });
  }
})();
