/* B4 레슨 노트 — 앱 화면 (학생 · 선생님)
 * 주소 규칙
 *   학생:   index.html?k=학생키
 *   선생님: index.html?admin=관리자키
 *   미리보기: config.js 의 API_URL 이 비어 있거나 ?demo=1
 */
(function () {
  'use strict';

  var CFG = window.B4_CONFIG || {};
  var API = String(CFG.API_URL || '').trim();
  var params = new URLSearchParams(location.search);
  var DEMO = !API || params.get('demo') === '1';
  var $app = document.getElementById('app');
  var $toast = document.getElementById('toast');

  /* ---------- 공통 유틸 ---------- */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var toastTimer = null;
  function toast(msg, ms) {
    $toast.textContent = msg;
    $toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $toast.hidden = true; }, ms || 2600);
  }
  function fmtTime(s) {
    if (!isFinite(s) || s < 0) s = 0;
    var m = Math.floor(s / 60), r = Math.floor(s % 60);
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function safeUrl(u) { return /^(https?:\/\/|\?)/.test(String(u || '')) ? u : '#'; }

  var ICON = {
    play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5B5F68" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    vid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
  };

  /* ---------- 서버 통신 ---------- */
  function apiGet(q) {
    if (DEMO) return Demo.get(q);
    return fetch(API + '?' + new URLSearchParams(q).toString(), { redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || '오류가 발생했습니다'); return j; });
  }
  function apiPost(body) {
    if (DEMO) return Demo.post(body);
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 사전 요청(CORS preflight) 없이 보내기 위함
      body: JSON.stringify(body),
      redirect: 'follow'
    })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || '저장하지 못했습니다'); return j; });
  }

  /* ---------- 공통 화면 조각 ---------- */
  function header(right) {
    return '<header class="top">' +
      '<div class="brand"><div class="logo">B4</div><div class="brand-name"><b>B4 Music Lab</b><span>레슨 노트</span></div></div>' +
      right + '</header>' +
      (DEMO ? '<div class="demo-banner">미리보기 모드 · 예시 데이터입니다</div>' : '');
  }
  function message(title, body, extra) {
    $app.innerHTML = '<div class="center-msg">' +
      '<div class="logo">B4</div><h1>' + esc(title) + '</h1><p>' + body + '</p>' + (extra || '') + '</div>';
  }
  function loading() {
    $app.innerHTML = '<div class="center-msg"><div class="spinner" aria-hidden="true"></div><p>불러오는 중…</p></div>';
  }

  // 지난번 화면 먼저 보여주기: 받은 내용을 이 기기에만 저장해 두었다가 다음에 열 때 바로 보여줌
  function cacheGet(k) { try { var v = localStorage.getItem('b4c_' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function cacheSet(k, d) { try { localStorage.setItem('b4c_' + k, JSON.stringify(d)); } catch (e) {} }
  var $sync = document.createElement('div');
  $sync.className = 'sync-pill'; $sync.setAttribute('role', 'status'); $sync.hidden = true;
  document.body.appendChild($sync);
  var syncErr = null, syncRetry = null;
  function syncPill(text, err, retry) {
    syncErr = err || null; syncRetry = retry || null;
    $sync.classList.toggle('tap', !!err);
    if (text) { $sync.textContent = text + (err ? ' ›' : ''); $sync.hidden = false; } else $sync.hidden = true;
  }
  // '연결 확인 필요'를 누르면: 실제 오류 내용을 보여주고 다시 시도
  $sync.addEventListener('click', function () {
    if (!syncErr) return;
    var msg = syncErr.message || String(syncErr);
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) msg = '서버에 연결하지 못했어요 (인터넷 연결 또는 Apps Script 배포 확인)';
    else if (/JSON|Unexpected token|SyntaxError/i.test(msg)) msg = 'Apps Script 응답이 올바르지 않아요 (배포 · 권한 확인)';
    toast('오류: ' + msg, 8000);
    if (syncRetry) { syncPill('다시 불러오는 중…'); syncRetry(); }
  });

  /* =========================================================
   * 학생 화면
   * ======================================================= */
  var S = { key: '', data: null, tab: 'home', showAll: false, bpm: null, pct: 100, track: 0, playing: false, loadingAudio: false, loop: false, openRow: null, ctx: 'none' };
  var audio = new Audio();
  audio.preload = 'auto';
  var audioUrls = {};
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

  function setPitchLock() {
    try { audio.preservesPitch = true; audio.mozPreservesPitch = true; audio.webkitPreservesPitch = true; } catch (e) {}
  }
  setPitchLock();
  audio.addEventListener('timeupdate', updateProgress);
  audio.addEventListener('loadedmetadata', updateProgress);
  audio.addEventListener('ended', function () { S.playing = false; renderStudent(); });

  function startStudent(key) {
    S.key = key;
    var cached = cacheGet('s_' + key);
    if (cached) {
      S.data = cached; S.stale = true;
      S.bpm = (cached.materials || {}).bpm || null;
      renderStudent(); syncPill('업데이트 중…');
    } else loading();
    apiGet({ action: 'student', k: key }).then(function (d) {
      S.data = d; S.stale = false;
      var m = d.materials || {};
      if (!cached || S.bpm === null) S.bpm = m.bpm || null;
      cacheSet('s_' + key, d);
      renderStudent(); syncPill('');
    }).catch(function (err) {
      if (cached) { syncPill('지난 내용 · 연결 확인 필요', err, function () { startStudent(key); }); return; }
      message('열 수 없어요', esc(err.message) + '<br>선생님께 받은 링크로 다시 열어주세요.',
        '<button class="primary" style="padding:0 24px" data-act="retry">다시 시도</button>');
    });
  }

  function renderStudent() {
    var d = S.data;
    if (!d) return;
    var html = header('<span class="pill">' + esc(d.name) + ' 님</span>');
    html += S.tab === 'home' ? studentHome(d) : studentLog(d);
    html += '<p class="guide-foot"><a href="guide.html">레슨 노트 안내</a></p>';
    html += '<nav class="tabbar" aria-label="화면 전환">' +
      '<button type="button" data-act="tab" data-tab="home" aria-pressed="' + (S.tab === 'home') + '">이번 주</button>' +
      '<button type="button" data-act="tab" data-tab="log" aria-pressed="' + (S.tab === 'log') + '">내 기록</button></nav>';
    $app.innerHTML = html;
    updateProgress();
  }

  function studentHome(d) {
    var L = d.latest;
    var h = '<div class="stack">';
    var cur = L ? String(L.dateLabel || '').replace(/^\d{4}\.0?(\d+)\.0?(\d+)/, '$1/$2') : '';
    var nx = !d.ended && d.next ? [d.next.isToday ? '오늘' : String(d.next.label || ''), d.next.time || ''].filter(Boolean).join(' ') : '';
    h += '<section class="lt-head"><h1>' + (L ? esc(L.no + '회 레슨 노트') : '레슨 노트') + '</h1>' +
      '<div class="lt-row"><span class="lt-when">' + (L ? esc([cur, d.next && d.next.time || ''].filter(Boolean).join(' ')) : '아직 레슨 기록이 없어요') + '</span>' +
      (nx ? '<span class="lt-next">&gt; ' + esc(nx) + '</span>' : '') + '</div></section>';
    // 맨 위 알림: 선생님 공지(노란색) · 업데이트 소식(파란색, 누르면 안내 페이지)
    var NT = d.notices || [];
    if (NT.length) {
      h += '<div class="ntc">' + NT.map(function (n) {
        var txt = esc(n.text).replace(/\n/g, '<br>');
        if (n.kind === 'update') {
          var md = n.from ? Number(n.from.slice(5, 7)) + '/' + Number(n.from.slice(8, 10)) : '';
          return '<a class="n up" href="guide.html"><span class="ic">✨</span><span class="tx">' + txt + '<small>업데이트 소식' + (md ? ' · ' + md : '') + '</small></span><span class="go">자세히 ›</span></a>';
        }
        return '<div class="n"><span class="ic">📢</span><span class="tx">' + txt + '</span></div>';
      }).join('') + '</div>';
    }
    // 홀드(방학) 중: 복귀일 안내
    if (!d.ended && d.hold && d.hold.active) {
      h += '<section class="card hold-note"><span><b>방학 중</b> · ' + esc(d.hold.toLabel.replace(/\s*\(.*\)/, '')) + '부터 다시 시작해요</span></section>';
    }

    // 수업 종료된 학생: 안내만 띄우고 다음 수업·연습 체크는 숨김 (기록·자료는 그대로 볼 수 있음)
    if (d.ended) {
      h += '<section class="card ended-note"><b>수업이 종료되었습니다</b><span class="small">지난 레슨 기록과 자료는 계속 볼 수 있어요.</span></section>';
    }

    if (L) {
      h += '<section class="hero">' +
        '<div class="block"><span class="label">이번 곡</span><span class="song">' + esc(L.song || '—') + '</span>' +
        (L.tech ? '<span class="sub">' + esc(L.tech) + '</span>' : '') + '</div>' +
        '</section>';
    }

    // from 새봄: 최근 회차에 남긴 한마디
    // 연습 과제 + 한마디를 한 칸에
    if (L && (L.msg || L.task)) {
      h += '<section class="card from-note"><span class="label">from 새봄</span>' +
        (L.task ? '<p class="fn-task">' + esc(L.task).replace(/\n/g, '<br>') + '</p>' : '') +
        (L.msg ? '<p>' + esc(L.msg).replace(/\n/g, '<br>') + '</p>' : '') + '</section>';
    }

    // 연습 체크
    var w = d.week;
    var gp = pStats(d).gift;
    if (d.ended) {
      h += '<section class="card timer-card"><a class="res" href="https://bigbabydriver.github.io/repeat-timer/" target="_blank" rel="noopener">' +
        '<span class="ic timer">반복</span><span class="txt"><b>반복연습 타이머</b>' +
        '<span class="small">준비·연습·휴식 세트 반복 + 메트로놈</span></span>' + ICON.chev + '</a></section>';
    } else {
    if (gp.pending) {
      var isNow = gp.pendingList.some(function (e) { return e.start === gp.curStart; });
      h += '<section class="card gift-banner"><div class="gb-t">🎁 ' + (isNow && gp.pendingList.length === 1 ? '이번' : '지난') + ' 레슨 기간 6일 연습 달성!</div>' +
        '<div class="small">' + gp.pendingList.map(function (e) { return esc(e.label); }).join(' · ') + ' · 선생님이 작은 선물을 드려요</div></section>';
    }
    var goalN = d.practice && d.practice.goal;
    h += '<section class="card"><div class="card-head"><h2>다음 레슨까지 연습</h2>' +
      '<span class="count">' + w.count + '<small> / ' + 7 + '일</small></span></div><div class="days">';
    w.days.forEach(function (x) {
      var isToday = x.date === d.today;
      h += '<button type="button" class="day' + (x.done ? ' on' : '') + (isToday ? ' today' : '') + (S.pop === x.date ? ' pop' : '') + '"' +
        ' data-act="practice" data-date="' + x.date + '" aria-pressed="' + x.done + '"' +
        ' aria-label="' + x.label + '요일 ' + (x.done ? '연습함' : '연습 안 함') + '"' + (x.date !== d.today ? ' disabled' : '') + '>' +
        '<span class="w">' + x.label + '</span><span class="d">' + esc(x.day) + '</span></button>';
    });
    h += '</div><a class="plog-link" href="practice.html?k=' + encodeURIComponent(S.key || '') + (DEMO ? '&demo=1' : '') + '">연습 기록 · 통계 보기 ›</a></section>';
    // 반복연습 타이머 (별도 앱: bigbabydriver.github.io/repeat-timer) — 따로 한 칸
    h += '<section class="card timer-card"><a class="res" href="https://bigbabydriver.github.io/repeat-timer/" target="_blank" rel="noopener">' +
      '<span class="ic timer">반복</span><span class="txt"><b>반복연습 타이머</b>' +
      '<span class="small">준비·연습·휴식 세트 반복 + 메트로놈</span></span>' + ICON.chev + '</a></section>';
    }
    S.pop = null;

    // 자료
    var m = d.materials || { sheets: [], videos: [], audio: [] };
    h += '<section class="card"><div class="card-head"><h2>레슨 자료</h2></div>';
    if (!m.sheets.length && !m.videos.length && !m.audio.length) {
      h += '<p class="empty">아직 등록된 자료가 없어요.</p>';
    }
    h += fileRows(m);
    var P = d.ended ? null : d.prep, prepAudio = S.prepOpen && P && P.mat && P.mat.audio.length;
    if (m.audio.length) {
      h += '<div class="subhead"><b>연습 음원</b><span class="small">음정은 그대로, 속도만 조절</span></div>';
      if (prepAudio) {
        // 다음 회차 음원을 듣는 중에는 플레이어를 하나만 둠
        h += '<button type="button" class="more" data-act="prep">다음 회차 미리 보기 닫고 이번 음원 듣기</button>';
      } else { useCtx(m); h += playerHTML(m); }
    }
    h += '</section>';

    // 다음 회차 미리 보기: 출석 완료 뒤, 다음 회차에 곡·자료를 미리 넣어둔 경우만 (날짜는 맨 위에 표시)
    if (P) {
      h += '<section class="card prep"><div class="card-head"><h2>다음 회차 미리 보기</h2>' +
        (P.no !== null && P.no !== undefined ? '<span class="small">' + esc(P.no + '회') + '</span>' : '') + '</div>';
      if (S.prepOpen) {
        h += rowDetail(P) + '<button type="button" class="more" data-act="prep">접기</button>';
      } else {
        h += '<button type="button" class="list-row prep-open" data-act="prep"><span class="txt"><b>' + esc(P.song || '다음 회차 자료') + '</b>' +
          '<span class="small">' + (P.mat ? '자료가 준비되어 있어요 · 눌러서 보기' : '눌러서 보기') + '</span></span><span class="chev">▾</span></button>';
      }
      h += '</section>';
    }

    // 레슨 진행
    var p = d.ended ? null : d.pass;
    if (p) {
      h += '<section class="card"><div class="card-head"><h2>레슨 진행</h2>' +
        '<span class="big">' + p.done + '<small> / ' + p.total + '</small></span></div><div class="bars">';
      for (var i = 0; i < p.total; i++) h += '<i class="' + (i < p.done ? 'on' : '') + '"></i>';
      h += '</div><div class="card-head small"><span>' + p.from + '–' + p.to + '회차</span>' +
        (p.payDue && !p.paidLabel ? '<span class="due">' + (p.done >= 2 ? '수강료 미납' : '수강료') + '</span>' : '<span>수강료 납부완료 · ' + esc(p.paidLabel) + '</span>') +
        '</div></section>';
    }
    return h + '</div>';
  }

  // 지금 플레이어가 어느 회차 음원을 다루는지 맞추기 (바뀌면 정지 후 초기화)
  function useCtx(m) {
    var key = String(m && m.audioRow || 'none');
    if (S.ctx === key) return;
    audio.pause(); S.playing = false; S.track = 0;
    S.ctx = key; S.bpm = (m && m.bpm) || null; S.pct = 100;
  }

  function rateInfo(m) {
    if (m.bpm) {
      var min = Math.round(m.bpm * 0.5), max = Math.round(m.bpm * 1.2);
      var v = Math.min(max, Math.max(min, S.bpm || m.bpm));
      return { mode: 'bpm', value: v, min: min, max: max, rate: v / m.bpm, pct: Math.round(v / m.bpm * 100) };
    }
    var p = Math.min(120, Math.max(50, S.pct));
    return { mode: 'pct', value: p, min: 50, max: 120, rate: p / 100, pct: p };
  }

  function playerHTML(m) {
    var r = rateInfo(m);
    var cur = m.audio[S.track] || m.audio[0];
    var h = '<div class="player">';
    if (m.audio.length > 1) {
      h += '<div class="track-select">';
      m.audio.forEach(function (a, i) {
        h += '<button type="button" class="chip' + (i === S.track ? ' on' : '') + '" data-act="track" data-i="' + i + '" aria-pressed="' + (i === S.track) + '">' + esc(a.label) + '</button>';
      });
      h += '</div>';
    }
    h += '<div class="row"><button type="button" class="play" data-act="play"' + (S.loadingAudio ? ' disabled' : '') +
      ' aria-label="' + (S.playing ? '일시정지' : '재생') + '">' +
      (S.loadingAudio ? '<div class="spinner" style="width:20px;height:20px;border-width:2px"></div>' : (S.playing ? ICON.pause : ICON.play)) +
      '</button><span class="meta"><b>' + esc(cur && cur.label && !/^연습 음원/.test(cur.label) ? cur.label : (m.audioSong || (cur ? cur.label : ''))) + '</b>' +
      '<span>' + (m.bpm ? '원곡 ' + m.bpm + ' BPM' : '원곡 속도 기준') + '</span></span>' +
      '<button type="button" class="chip' + (S.loop ? ' on' : '') + '" style="flex-shrink:0;white-space:nowrap" data-act="loop" aria-pressed="' + S.loop + '" aria-label="반복 재생">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px;margin-right:4px"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>' +
      '반복</button></div>';
    h += '<div><input class="seek" type="range" min="0" max="1000" value="0" step="1" data-act="seek" aria-label="재생 위치">' +
      '<div class="times"><span data-t="cur">0:00</span><span data-t="dur">' + (audioUrls[tkey(S.track)] ? '' : '--:--') + '</span></div></div>';
    h += '<div class="bpmbox"><button type="button" class="step" data-act="dec" aria-label="느리게">−</button>' +
      '<span class="bpm"><span class="v">' + r.value + '<small>' + (r.mode === 'bpm' ? ' BPM' : '%') + '</small></span>' +
      '<span>' + (r.mode === 'bpm' ? '원곡 대비 ' + r.pct + '%' : '재생 속도') + '</span></span>' +
      '<button type="button" class="step" data-act="inc" aria-label="빠르게">+</button></div>';
    var quick = (m.bpm && m.quick && m.quick.length) ? m.quick.slice() : [];
    if (m.bpm && quick.indexOf(m.bpm) < 0) quick.push(m.bpm);
    if (!m.bpm) quick = [70, 85, 100];
    if (quick.length) {
      h += '<div class="chips"><span>빠른 선택</span>';
      quick.forEach(function (q) {
        var on = q === r.value;
        var label = m.bpm ? (q === m.bpm ? q + ' 원곡' : String(q)) : q + '%';
        h += '<button type="button" class="chip' + (on ? ' on' : '') + '" data-act="quick" data-v="' + q + '" aria-pressed="' + on + '">' + label + '</button>';
      });
      h += '</div>';
    }
    return h + '</div>';
  }

  function curMat() {
    if (S.tab === 'home' && S.prepOpen && S.data && S.data.prep && S.data.prep.mat) return S.data.prep.mat;
    if (S.tab === 'log' && S.openRow) {
      var r = (S.data.sessions || []).filter(function (x) { return x.row === S.openRow; })[0];
      if (r && r.mat) return r.mat;
    }
    return S.data && S.data.materials;
  }

  function applyRate() {
    var m = curMat();
    if (!m) return;
    audio.loop = S.loop;
    setPitchLock();
    audio.playbackRate = rateInfo(m).rate;
  }

  function updateProgress() {
    var seek = $app.querySelector('.seek');
    if (!seek) return;
    var dur = audio.duration;
    if (isFinite(dur) && dur > 0 && audioUrls[tkey(S.track)]) {
      seek.value = Math.round(audio.currentTime / dur * 1000);
      var c = $app.querySelector('[data-t="cur"]'), t = $app.querySelector('[data-t="dur"]');
      if (c) c.textContent = fmtTime(audio.currentTime);
      if (t) t.textContent = fmtTime(dur);
    }
  }

  function tkey(i) { return S.ctx + ':' + i; }
  function loadTrack(i) {
    var key = tkey(i);
    if (audioUrls[key]) return Promise.resolve(audioUrls[key]);
    return apiGet({ action: 'audio', k: S.key, i: i, row: S.ctx === 'none' ? '' : S.ctx }).then(function (j) {
      var bin = atob(j.data), arr = new Uint8Array(bin.length);
      for (var n = 0; n < bin.length; n++) arr[n] = bin.charCodeAt(n);
      audioUrls[key] = URL.createObjectURL(new Blob([arr], { type: j.mime || 'audio/mpeg' }));
      return audioUrls[key];
    });
  }

  function togglePlay() {
    if (S.playing) { audio.pause(); S.playing = false; renderStudent(); return; }
    if (audioUrls[tkey(S.track)]) {
      if (audio.src !== audioUrls[tkey(S.track)]) audio.src = audioUrls[tkey(S.track)];
      applyRate();
      audio.play().then(function () { S.playing = true; renderStudent(); })
        .catch(function () { toast('재생 버튼을 한 번 더 눌러주세요'); });
      return;
    }
    // iOS: 사용자가 누른 순간에 재생을 한 번 시작해 둬야 이후 자동 재생이 허용됨
    audio.src = SILENT;
    audio.play().catch(function () {});
    S.loadingAudio = true; renderStudent();
    loadTrack(S.track).then(function (url) {
      audio.src = url;
      applyRate();
      return audio.play().then(function () { S.playing = true; })
        .catch(function () { S.playing = false; toast('준비됐어요. 재생 버튼을 눌러주세요'); });
    }).catch(function (err) {
      toast(err.message || '음원을 불러오지 못했어요');
    }).then(function () { S.loadingAudio = false; renderStudent(); });
  }

  function changeRate(delta, absolute) {
    var m = curMat(), r = rateInfo(m);
    var v = absolute !== undefined ? absolute : r.value + delta * (r.mode === 'bpm' ? 1 : 5);
    v = Math.min(r.max, Math.max(r.min, v));
    if (r.mode === 'bpm') S.bpm = v; else S.pct = v;
    applyRate();
    renderStudent();
  }

  /* ---------- 연습 기록: 연속·누적·목표·배지·선물 ---------- */
  function dAdd(ds, n) { var d = new Date(ds + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function monOf(ds) { var d = new Date(ds + 'T12:00:00Z'); return dAdd(ds, -((d.getUTCDay() + 6) % 7)); }
  var WEEK_GIFT_N = 6;
  var DEFAULT_CHEERS = ['오늘도 한 걸음!', '좋아요, 손이 기억하고 있어요', '꾸준함이 제일 큰 힘', '어제보다 조금 더 편해졌을 거예요',
    '이 리듬 그대로!', '연습한 만큼 소리가 달라져요', '멋지다!', '짧게라도 매일이 최고예요'];
  function pStats(d) {
    var P = d.practice || { days: [], goal: 0, giftEvery: 24, giftGiven: 0 };
    var set = {}; (P.days || []).forEach(function (x) { set[x] = true; });
    var days = Object.keys(set).sort();
    var today = d.today;
    var K = P.weekStart || 0;                                   // 한 주 시작 = 레슨 요일 (0=월 … 6=일)
    var monOf = function (ds) { var x = new Date(ds + 'T12:00:00Z'); return dAdd(ds, -(((x.getUTCDay() + 6) % 7 - K + 7) % 7)); };
    // 연속: 오늘 체크했으면 오늘부터, 아니면 어제부터 거꾸로
    var cur = set[today] ? today : dAdd(today, -1), streak = 0;
    while (set[cur]) { streak++; cur = dAdd(cur, -1); }
    var best = 0, run = 0, prev = null;
    days.forEach(function (x) { run = (prev && dAdd(prev, 1) === x) ? run + 1 : 1; if (run > best) best = run; prev = x; });
    var weekCount = days.filter(function (x) { return monOf(x) === monOf(today); }).length;
    var goal = P.goal || 0, goalWeeks = 0;
    if (goal) {
      var byWeek = {};
      days.forEach(function (x) { var m = monOf(x); byWeek[m] = (byWeek[m] || 0) + 1; });
      Object.keys(byWeek).forEach(function (m) { if (byWeek[m] >= goal) goalWeeks++; });
    }
    // 선생님의 작은 랜덤 선물: ① 한 주(월~일) 6일 이상 연습 ② 한 달에 기준일(기본 24) 이상 연습 — 각각 1번
    var WEEK_GIFT = 6;
    var every = P.giftEvery || 24, given = P.giftGiven || 0, total = days.length;
    var wk = {}, mo = {};
    days.forEach(function (x) { var m = monOf(x); wk[m] = (wk[m] || 0) + 1; mo[x.slice(0, 7)] = (mo[x.slice(0, 7)] || 0) + 1; });
    var fullWeeks = Object.keys(wk).filter(function (k) { return wk[k] >= WEEK_GIFT; }).length;
    var goodMonths = Object.keys(mo).filter(function (k) { return mo[k] >= every; }).length;
    var dayIdx = Math.round((new Date(today + 'T12:00:00Z') - new Date(monOf(today) + 'T12:00:00Z')) / 86400000);   // 한 주 시작일부터 며칠째
    var beforeToday = days.filter(function (x) { return monOf(x) === monOf(today) && x < today; }).length;
    var monthCount = mo[today.slice(0, 7)] || 0;
    var earned = fullWeeks;   // 한 달 기준은 쓰지 않음
    // 달성 순서대로 목록 (선생님 화면과 같은 방식) → 아직 안 받은 것 = given 이후
    var ev = [], cw = {}, cm = {};
    days.forEach(function (x) {
      var m = monOf(x); cw[m] = (cw[m] || 0) + 1;
      if (cw[m] === WEEK_GIFT) ev.push({ start: m, label: Number(m.slice(5, 7)) + '/' + Number(m.slice(8)) + '~' + Number(dAdd(m, 6).slice(5, 7)) + '/' + Number(dAdd(m, 6).slice(8)) });
    });
    var gift = { every: every, given: given, earned: earned, pending: earned > given, pendingList: ev.slice(given), curStart: monOf(today),
      weekDone: weekCount >= WEEK_GIFT, weekAlive: dayIdx - beforeToday <= 7 - WEEK_GIFT, weekLeft: WEEK_GIFT - weekCount,
      monthCount: monthCount, monthDone: monthCount >= every, monthLeft: Math.max(0, every - monthCount),
      fullWeeks: fullWeeks, goodMonths: goodMonths };
    return { set: set, days: days, total: total, streak: streak, best: best, weekCount: weekCount, goal: goal, goalWeeks: goalWeeks, gift: gift };
  }
  function badgeList(ps) {
    var B = [
      { k: 't1', name: '첫 연습', ok: ps.total >= 1 },
      { k: 't10', name: '연습 10일', ok: ps.total >= 10 },
      { k: 't30', name: '연습 30일', ok: ps.total >= 30 },
      { k: 't50', name: '연습 50일', ok: ps.total >= 50 },
      { k: 't100', name: '연습 100일', ok: ps.total >= 100 },
      { k: 's3', name: '3일 연속', ok: ps.best >= 3 },
      { k: 's7', name: '7일 연속', ok: ps.best >= 7 },
      { k: 's14', name: '14일 연속', ok: ps.best >= 14 },
      { k: 's30', name: '30일 연속', ok: ps.best >= 30 }
    ];
    if (ps.goal) B.push({ k: 'g1', name: '주간 목표 첫 달성', ok: ps.goalWeeks >= 1 }, { k: 'g4', name: '목표 달성 4주', ok: ps.goalWeeks >= 4 }, { k: 'g12', name: '목표 달성 12주', ok: ps.goalWeeks >= 12 });
    return B;
  }
  function practiceLogCard(d) {
    var ps = pStats(d), today = d.today, WEEKS = 16;
    var start = dAdd(monOf(today), -7 * (WEEKS - 1));
    var h = '<section class="card"><div class="card-head"><h2>연습 기록</h2><span class="small">최근 ' + WEEKS + '주</span></div>';
    h += '<div class="pnums"><div><b>' + ps.total + '</b><span>누적 연습일</span></div><div><b>' + ps.streak + '</b><span>지금 연속</span></div><div><b>' + ps.best + '</b><span>최고 연속</span></div></div>';
    h += '<div class="heat" aria-label="최근 ' + WEEKS + '주 연습한 날">';
    for (var w = 0; w < WEEKS; w++) {
      h += '<div class="hcol">';
      for (var i = 0; i < 7; i++) {
        var ds = dAdd(start, w * 7 + i);
        h += '<i class="' + (ps.set[ds] ? 'on' : '') + (ds > today ? ' fut' : '') + (ds === today ? ' now' : '') + '" title="' + ds + '"></i>';
      }
      h += '</div>';
    }
    h += '</div>';
    var g = ps.gift;
    h += '<div class="badges">' + badgeList(ps).map(function (b) {
      return '<span class="badge' + (b.ok ? ' on' : '') + '">' + (b.ok ? '★ ' : '') + esc(b.name) + '</span>';
    }).join('') + '</div></section>';
    return h;
  }

  function togglePractice(date) {
    var w = S.data.week;
    var day = w.days.filter(function (x) { return x.date === date; })[0];
    if (S.stale) { toast('새 내용을 불러오는 중이에요. 잠시 후 눌러주세요'); return; }
    if (!day || day.date !== S.data.today) return;   // 연습 체크는 그날만
    var d = S.data;
    if (!d.practice) d.practice = { days: [], goal: 0, giftEvery: 24, giftGiven: 0 };
    var before = pStats(d), beforeBadges = badgeList(before);
    function setDay(on) {
      day.done = on;
      w.count = w.days.filter(function (x) { return x.done; }).length;
      d.practice.days = d.practice.days.filter(function (x) { return x !== date; });
      if (on) d.practice.days.push(date);
    }
    setDay(!day.done);
    S.pop = day.done ? date : null;
    renderStudent();
    if (day.done) {
      var after = pStats(d);
      var newBadge = badgeList(after).filter(function (b, i) { return b.ok && !(beforeBadges[i] && beforeBadges[i].ok); })[0];
      var list = (d.cheers && d.cheers.length) ? d.cheers : DEFAULT_CHEERS;
      var msg = after.gift.pending && !before.gift.pending ? '🎁 6일 연습 달성! 선생님이 작은 선물을 드려요'
        : list[Math.floor(Math.random() * list.length)];
      toast(msg);
    }
    apiPost({ action: 'practice', k: S.key, date: date, done: day.done }).catch(function (err) {
      setDay(!day.done);
      S.pop = null;
      renderStudent();
      toast(err.message || '저장하지 못했어요. 다시 눌러주세요');
    });
  }

  // 악보·영상 칸의 자료 → 파일 형식(확장자)만 표시
  var VIDEO_EXT = ['YouTube', 'MP4', 'MOV', 'M4V', 'AVI', 'MKV', 'WEBM'];
  function fileRows(m) {
    var h = '';
    (m.sheets || []).concat(m.videos || []).forEach(function (x) {
      var ext = x.ext || '';
      var isVid = VIDEO_EXT.indexOf(ext) >= 0;
      var icon = ext === 'YouTube' ? ICON.vid : (ext ? esc(ext) : '링크');
      var cls = 'ic ' + (isVid ? 'vid' : 'pdf') + (ext.length > 3 && ext !== 'YouTube' ? ' long' : '');
      h += '<a class="res" href="' + esc(safeUrl(x.url)) + '" target="_blank" rel="noopener">' +
        '<span class="' + cls + '">' + icon + '</span><span class="txt"><b>' + esc(x.label) + '</b>' +
        (ext ? '<span class="small">' + esc(ext) + '</span>' : '') + '</span>' + ICON.chev + '</a>';
    });
    return h;
  }

  function rowDetail(r) {
    var h = '<div class="row-detail">';
    if (r.song) h += '<div class="kv"><span>곡</span><b>' + esc(r.song) + '</b></div>';
    if (r.tech) h += '<div class="kv"><span>테크닉·이론</span><b>' + esc(r.tech) + '</b></div>';
    if (r.task) h += '<div class="kv"><span>연습 과제</span><b>' + esc(r.task) + '</b></div>';
    if (r.msg) h += '<div class="kv from"><span>from 새봄</span><b>' + esc(r.msg).replace(/\n/g, '<br>') + '</b></div>';
    var m = r.mat;
    if (!m) {
      h += '<p class="empty">이 회차에 등록된 자료가 없어요.</p>';
    } else {
      h += fileRows(m);
      if (m.audio.length) { useCtx(m); h += playerHTML(m); }
    }
    return h + '</div>';
  }

  // 레슨 기록 한 줄 (누르면 그 회차 자료가 펼쳐짐)
  function logRow(r, src) {
      if (r.isBreak) return '<div class="break-row">' + (r.dateLabel ? '<span class="bdate">' + esc(r.dateLabel) + '</span>' : '') + '<span>휴강</span></div>';
      // 납부 완료 묶음은 색(주황·초록·파랑 순환), 납부 전 묶음은 회색 점선
      var tone = r.trial ? 'trial' : (r.block === undefined ? 'none' : (r.paid ? 'b' + (r.block % 3) : 'unpaid'));
      var tag = r.trial ? '<span class="pos trial">시범</span>' :
        (r.pos ? '<span class="pos">' + r.pos + '/4</span>' + (r.paid ? '' : '<span class="pos unpaid">납부 전</span>') : '');
      var open = S.openRow === r.row && (S.openSrc || 'list') === (src || 'list');
      var h = '<button type="button" class="list-row tone-' + tone + (open ? ' open' : '') + '" data-act="openrow" data-row="' + r.row + '" aria-expanded="' + open + '">' +
        '<span class="no"><b>' + r.no + '</b><span>회차</span></span>' +
        '<span class="txt"><span class="when">' + esc(r.dateLabel) + ' ' + tag + (r.mat ? '<span class="pos has-mat">자료</span>' : '') + '</span>' +
        '<span class="what">' + esc(r.content || '—') + '</span>' +
        (r.pay ? '<span class="paid">수강료 납부 · ' + esc(r.pay.date) + (r.pay.fee ? ' · ' + esc(r.pay.fee) : '') + '</span>' : '') +
        '</span><span class="chev" aria-hidden="true">' + (open ? '▴' : '▾') + '</span></button>';
      if (open) h += rowDetail(r);
      return h;
  }

  // 레슨 기록 검색: 곡·테크닉·과제·날짜·회차 번호에서 찾기
  function searchHits(rows, q) {
    q = (q || '').trim().toLowerCase();
    if (!q) return null;
    var words = q.split(/\s+/);
    return rows.filter(function (r) {
      if (r.isBreak) return false;
      var hay = [r.no + '회차', r.no, r.dateLabel, r.content, r.song, r.tech, r.task].join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }
  function searchResultsHTML(rows) {
    var hits = searchHits(rows, S.q);
    if (!hits) return '<p class="small muted-hint">곡 이름, 테크닉, 과제, 회차 번호로 지난 레슨을 찾을 수 있어요.</p>';
    if (!hits.length) return '<p class="small muted-hint">찾는 레슨이 없어요.</p>';
    var h = '<p class="small muted-hint">' + hits.length + '개 회차' + (hits.length > 30 ? ' · 최근 30개만 표시' : '') + '</p>';
    hits.slice(0, 30).forEach(function (r) { h += logRow(r, 'search'); });
    return h;
  }

  function studentLog(d) {
    var st = d.stats || {};
    var h = '<div class="stack">';
    h += '<section class="title"><span class="eyebrow">' + esc(st.since ? st.since + '부터' : '') + '</span><h1>내 기록</h1></section>';
    h += '<div class="stats"><div class="stat dark"><span class="small">총 레슨</span><span class="num">' + (st.total || 0) + '<small> 회</small></span></div>' +
      '<div class="stat"><span class="small">레슨 기간</span><span class="num">' +
      (st.years >= 1 ? st.years + '<small> 년+</small>' : '1<small> 년 미만</small>') + '</span></div></div>';

    var rows = d.sessions || [];
    var shown = S.showAll ? rows : rows.slice(0, 5);
    h += '<section class="card" style="gap:0"><div class="card-head" style="margin-bottom:8px"><h2>레슨 기록</h2><span class="small">최근순</span></div>';
    shown.forEach(function (r) { h += logRow(r); });
    if (rows.length > 5) {
      h += '<button type="button" class="btn-soft" style="margin-top:8px" data-act="more">' +
        (S.showAll ? '접기' : '이전 기록 더 보기 (전체 ' + (st.total || rows.length) + '회)') + '</button>';
    }
    h += '</section>';

    // 레슨 기록 검색 (레슨 기록 바로 아래)
    h += '<section class="card" style="gap:0"><div class="card-head" style="margin-bottom:10px"><h2>레슨 기록 검색</h2></div>' +
      '<input type="search" class="search-input" data-act="search" placeholder="예: 스윗아모르, 16비트, 52" value="' + esc(S.q || '') + '" autocomplete="off">' +
      '<div class="search-results">' + searchResultsHTML(rows) + '</div></section>';

    var pays = d.payments || [];
    if (pays.length) {
      var shownPays = S.showAllPays ? pays : pays.slice(0, 5);
      h += '<section class="card" style="gap:0"><div class="card-head" style="margin-bottom:8px"><h2>수강료 납부 내역</h2><span class="small">' + pays.length + '회</span></div>';
      shownPays.forEach(function (p, i) {
        h += '<div class="pay-row tone-b' + ((p.block !== undefined ? p.block : pays.length - 1 - i) % 3) + '"><span class="txt"><span class="when">' + esc(p.date) + '</span>' +
          '<span class="what">' + p.from + '–' + p.to + '회차</span></span><span class="fee">' + esc(p.fee || '') + '</span></div>';
      });
      if (pays.length > 5) {
        h += '<button type="button" class="btn-soft" style="margin-top:8px" data-act="morepays">' + (S.showAllPays ? '접기' : '전체 보기') + '</button>';
      }
      h += '</section>';
    }


    return h + '</div>';
  }

  /* =========================================================
   * 선생님 화면
   * ======================================================= */
  var T = { key: '', data: null, scope: 'today', open: null, busy: null };

  function startTeacher(key) {
    T.key = key;
    loadTeacher();
  }

  function loadTeacher(keepScreen) {
    var ck = 't_' + T.scope, cached = keepScreen ? null : cacheGet(ck);
    if (cached) { T.data = cached; T.stale = true; renderTeacher(); syncPill('업데이트 중…'); }
    else if (!keepScreen) loading();
    var scope = T.scope;
    return apiGet({ action: 'admin', admin: T.key, scope: scope }).then(function (d) {
      cacheSet('t_' + scope, d);
      if (scope !== T.scope) return;          // 그 사이 보기를 바꿨으면 무시
      T.data = d; T.stale = false; renderTeacher(); syncPill('');
    }).catch(function (err) {
      if (cached) { syncPill('지난 내용 · 연결 확인 필요', err, function () { loadTeacher(); }); return; }
      message('열 수 없어요', esc(err.message), '<button class="primary" style="padding:0 24px" data-act="retry">다시 시도</button>');
    });
  }

  function renderTeacher() {
    var d = T.data;
    $app.classList.toggle('wide', T.view === 'hist');
    if (T.view === 'hist' && T.hist) { $app.innerHTML = header('<span class="pill dark">선생님</span>') + historyView(); return; }
    var list = d.students || [];
    var attended = list.filter(function (s) { return s.attended; }).length;
    var h = header('<span class="pill dark">선생님</span>') + '<div class="stack">';
    h += '<section class="title"><span class="eyebrow">' + esc(d.todayLabel) + '</span><h1>' +
      (T.view === 'lib' ? '곡별 자료' : T.view === 'notice' ? '공지' : T.scope === 'today' ? '오늘 레슨 <span class="num" style="color:#5B5F68">' + attended + '/' + list.length + '</span>' : '전체 학생 <span class="num" style="color:#5B5F68">' + list.length + '</span>') +
      '</h1></section>';
    h += '<div class="seg" role="group" aria-label="보기">' +
      '<button type="button" data-act="scope" data-v="today" aria-pressed="' + (T.scope === 'today' && !T.view) + '">오늘 레슨</button>' +
      '<button type="button" data-act="scope" data-v="all" aria-pressed="' + (T.scope === 'all' && !T.view) + '">전체 학생</button>' +
      '<button type="button" data-act="libview" aria-pressed="' + (T.view === 'lib') + '">곡별 자료</button>' +
      '<button type="button" data-act="noticeview" aria-pressed="' + (T.view === 'notice') + '">공지</button></div>';
    if (T.view === 'lib') { $app.innerHTML = h + libraryView() + '</div>'; return; }
    if (T.view === 'notice') { $app.innerHTML = h + noticeView() + '</div>'; return; }

    var ga = d.giftAlerts || [];
    if (ga.length) {
      h += '<section class="card gift-banner"><div class="gb-t">🎁 작은 랜덤 선물 차례 ' + ga.length + '명</div>' +
        ga.map(function (g) {
          return '<div class="ga-row"><span><b>' + esc(g.name) + '</b><span class="small"> ' + g.items.map(esc).join(' · ') + '</span></span>' +
            '<button type="button" class="linkbtn" data-act="gift" data-key="' + esc(g.key) + '"' + (T.busy === g.key ? ' disabled' : '') + '>선물 줌</button></div>';
        }).join('') + '</section>';
    }

    // 시범레슨·특강 등 [일정] 탭에 적은 오늘 일정 (표시만)
    var ev = d.events || [];
    if (ev.length) {
      var allV = T.scope !== 'today', dw = ['일', '월', '화', '수', '목', '금', '토'];
      var dl = function (s) { return s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8)) + ' (' + dw[new Date(s + 'T12:00:00').getDay()] + ')' : ''; };
      h += '<section class="card events"><div class="ev-t">' + (allV ? '예정된 일정' : '오늘 일정') + '</div>' + ev.map(function (e) {
        return '<div class="ev-row"><b class="ev-time">' + (allV ? esc(dl(e.date)) + ' ' : '') + esc(e.time || '') + '</b><span><b>' + esc(e.name) + '</b>' +
          (e.memo ? '<span class="small"> ' + esc(e.memo) + '</span>' : '') + '</span></div>';
      }).join('') + '</section>';
    }

    if (!list.length && !ev.length) {
      h += '<section class="card"><p class="empty">' + (T.scope === 'today'
        ? '오늘 요일로 등록된 학생이 없어요. 보강 레슨은 "전체 학생"에서 출석 처리하세요.'
        : '[학생] 탭에 사용 체크된 학생이 없어요.') + '</p></section>';
    }
    list.forEach(function (s) { h += teacherCard(s); });
    $app.innerHTML = h + '</div>';
  }

  /* ---------- 선생님 화면 '곡별 자료': 앱에서 곡별 자료 목록 고치기·추가 ---------- */
  // 선생님 '공지': 학생 화면 맨 위 알림 목록 + 쓰기/고치기/지우기
  function noticeView() {
    var list = (T.data && T.data.notices) || [], today = todayISO(), E = T.noticeEdit;
    var md = function (s) { return s ? Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)) : '?'; };
    var h = '<section class="card"><div class="card-head"><h2>학생 화면 맨 위 알림</h2></div>';
    if (!list.length) h += '<p class="empty">아직 올린 공지가 없어요.</p>';
    h += '<div class="nlist">' + list.slice().sort(function (a, b) { return a.to < b.to ? 1 : -1; }).map(function (n) {
      var st = n.to && n.to < today ? '<span class="nst end">끝남</span>' : n.from && n.from > today ? '<span class="nst wait">예정</span>' : '<span class="nst">보이는 중</span>';
      return '<button type="button" class="nrow' + (E && String(E.row) === String(n.row) ? ' on' : '') + '" data-act="noticeedit" data-row="' + n.row + '"><span>' + (n.kind === 'update' ? '✨' : '📢') + '</span>' +
        '<span class="tx">' + esc(n.text) + '<small>' + md(n.from) + ' ~ ' + md(n.to) + (n.kind === 'update' ? ' · 업데이트 소식' : '') + '</small></span>' + st + '</button>';
    }).join('') + '</div>';
    var f = E || { row: 'new', text: '', from: today, to: '', kind: 'notice' };
    var busy = T.busy === 'notice';
    h += '<div class="nform" data-row="' + esc(f.row) + '" data-text="' + esc(f.text) + '">' +
      '<div class="nform-h">' + (f.row === 'new' ? '새 공지' : '공지 고치기') + '</div>' +
      '<label>내용<textarea name="ntext" rows="2" placeholder="예: 1/1은 레슨을 쉽니다">' + esc(f.text) + '</textarea></label>' +
      '<div class="two"><label>보이기 시작<input type="date" name="nfrom" value="' + esc(f.from) + '"></label>' +
      '<label>이날까지 보임<input type="date" name="nto" value="' + esc(f.to) + '"></label></div>' +
      '<label class="ck"><input type="checkbox" name="nkind"' + (f.kind === 'update' ? ' checked' : '') + '> 업데이트 소식 (누르면 안내 페이지로)</label>' +
      '<button type="button" class="primary" data-act="noticesave"' + (busy ? ' disabled' : '') + '>' + (f.row === 'new' ? '공지 올리기' : '고친 내용 저장') + '</button>' +
      (f.row !== 'new' ? '<div class="nform-btns"><button type="button" class="linkbtn" data-act="noticedel"' + (busy ? ' disabled' : '') + '>이 공지 지우기</button>' +
        '<button type="button" class="linkbtn" data-act="noticenew">새 공지 쓰기</button></div>' : '') + '</div></section>';
    return h;
  }
  function saveNotice(del) {
    var box = $app.querySelector('.nform');
    var body = { action: 'notice', admin: T.key, row: box.getAttribute('data-row') };
    if (body.row !== 'new') body.expectText = box.getAttribute('data-text');
    if (del) body.del = true;
    else {
      body.text = box.querySelector('[name="ntext"]').value.trim();
      body.from = box.querySelector('[name="nfrom"]').value;
      body.to = box.querySelector('[name="nto"]').value;
      body.kind = box.querySelector('[name="nkind"]').checked ? 'update' : 'notice';
      if (!body.text) { toast('내용을 넣어주세요'); return; }
      if (!body.to) { toast('마지막 날을 넣어주세요'); return; }
      if (body.from && body.to < body.from) { toast('마지막 날은 시작일과 같거나 뒤여야 해요'); return; }
    }
    T.busy = 'notice'; renderTeacher();
    apiPost(body).then(function () {
      toast(del ? '공지를 지웠어요' : body.row === 'new' ? '공지를 올렸어요' : '공지를 고쳤어요');
      T.busy = null; T.noticeEdit = null; return loadTeacher(true);
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  function libraryView() {
    if (!T.lib) return '<section class="card"><p class="empty">곡별 자료 목록을 불러오는 중…</p></section>';
    var q = (T.libQ || '').trim().toLowerCase();
    var items = T.lib.filter(function (x) { return !q || x.song.toLowerCase().indexOf(q) >= 0; });
    var h = '<section class="card lib">' +
      '<div class="libtop"><input class="search-input" name="libsearch" placeholder="곡 이름 검색 (예: Beatles)" value="' + esc(T.libQ || '') + '" autocomplete="off">' +
      '<button type="button" class="linkbtn" data-act="libnew">+ 새 곡</button></div>' +
      '<p class="small">' + items.length + '곡' + (q ? ' 찾음' : '') + ' · 곡을 누르면 고칠 수 있어요</p>';
    if (T.libEdit === 'new') h += libForm({ row: 'new', song: T.libQ || '', sheets: '', videos: '', audio: '', bpm: '', quick: '' });
    items.slice(0, 80).forEach(function (x) {
      if (String(T.libEdit) === String(x.row)) { h += libForm(x); return; }
      var n = (x.sheets ? 1 : 0) + (x.videos ? 1 : 0) + (x.audio ? 1 : 0);
      h += '<button type="button" class="lib-row" data-act="libedit" data-row="' + x.row + '"><span>' + esc(x.song) + '</span>' +
        '<span class="small">' + ['악보', '영상', '음원'].filter(function (k, i) { return [x.sheets, x.videos, x.audio][i]; }).join('·') + (n ? '' : '자료 없음') + (x.bpm ? ' · ' + esc(x.bpm) : '') + '</span></button>';
    });
    if (items.length > 80) h += '<p class="small">검색어를 넣으면 나머지 곡도 찾을 수 있어요</p>';
    return h + '</section>';
  }
  function libForm(x) {
    function f(name, label, val, area, hint) {
      return '<label>' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') +
        (area ? '<textarea name="' + name + '" rows="2">' + esc(val) + '</textarea>'
              : '<input name="' + name + '" value="' + esc(val === null || val === undefined ? '' : val) + '"' + (name === 'bpm' ? ' inputmode="numeric"' : '') + '>') + '</label>';
    }
    return '<form class="form libform" data-row="' + esc(x.row) + '" data-song="' + esc(x.row === 'new' ? '' : x.song) + '">' +
      f('song', '곡', x.song, false, '아티스트 - 곡 제목') +
      f('sheets', '악보 링크', x.sheets, true, '한 줄에 하나 · "제목 | 주소" 가능') +
      f('videos', '영상 링크', x.videos, true, '한 줄에 하나') +
      f('audio', '음원 링크', x.audio, true, '드라이브 MP3 · 한 줄에 하나') +
      '<div class="two">' + f('bpm', '원곡 BPM', x.bpm) + f('quick', '빠른 선택 BPM', x.quick, false, '예: 60,72') + '</div>' +
      '<div class="two"><button type="submit" class="primary"' + (T.busy === 'lib' ? ' disabled' : '') + '>' + (x.row === 'new' ? '새 곡 저장' : '저장') + '</button>' +
      '<button type="button" class="ghost" data-act="libcancel">닫기</button></div></form>';
  }
  function loadLibrary() {
    return apiGet({ action: 'library', admin: T.key }).then(function (j) {
      T.lib = j.items || []; if (T.view === 'lib') renderTeacher();
    }).catch(function (err) { toast(err.message); });
  }
  function saveLibrary(form) {
    var f = form.elements, row = form.getAttribute('data-row');
    var body = { action: 'libsave', admin: T.key, row: row, song: f.song.value, sheets: f.sheets.value, videos: f.videos.value,
      audio: f.audio.value, bpm: f.bpm.value, quick: f.quick.value };
    if (row !== 'new') body.expectSong = form.getAttribute('data-song');
    T.busy = 'lib'; renderTeacher();
    apiPost(body).then(function () {
      toast('곡별 자료 목록에 저장했어요');
      T.busy = null; T.libEdit = null;
      // 레슨 기록 '불러오기' 목록에도 바로 반영
      var it = { song: body.song.trim(), sheets: body.sheets.trim(), videos: body.videos.trim(), audio: body.audio.trim(), bpm: body.bpm, quick: body.quick.trim() };
      if (T.data) {
        var L = (T.data.library || []).filter(function (x) { return x.song !== form.getAttribute('data-song') && x.song !== it.song; });
        L.push(it); L.sort(function (a, b) { return a.song.localeCompare(b.song); }); T.data.library = L;
      }
      return loadLibrary();
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  // 학생 카드 이름 아래: 다음 수업 날짜·요일·시간·회차
  function nextLine(s) {
    var U = s.upcoming;
    if (!U) return [s.time, s.next ? s.next + '회차' : ''].filter(Boolean).join(' · ');
    return [(U.isToday ? '오늘 ' : '다음 ') + U.label, U.time, (U.no !== null && U.no !== undefined) ? U.no + '회차' : '']
      .filter(Boolean).join(' · ');
  }

  // 출석 / 휴강 버튼. 출석 완료면 출석만, 휴강이면 휴강(누르면 취소)만
  function attendButtons(s, busy) {
    if (busy) return '<button type="button" class="attend" disabled>처리 중…</button>';
    if (s.attended) return '<button type="button" class="attend on" disabled aria-pressed="true">출석 완료</button>';
    if (s.breakToday) return '<button type="button" class="attend skip on" data-act="skip" data-key="' + esc(s.key) + '" aria-pressed="true" aria-label="휴강 취소">휴강</button>';
    // 휴강은 누른 날이 아니라 그 학생의 '다음 수업일'에 적용. 오늘 수업이 아니면 날짜를 붙여 보여줌
    var U = s.upcoming, sd = U && U.date ? U.date : '';
    if (T.scope === 'all' && !(U && U.isToday)) return '';   // 전체 학생 탭: 오늘 수업이 아닌 학생은 버튼 없음 (출석·휴강은 레슨 기록에서)
    var sl = '휴강';   // 누르면 다음 수업일이 휴강 (날짜는 알림으로 안내)
    return '<div class="attend-pair"><button type="button" class="attend skip" data-act="skip" data-key="' + esc(s.key) + '" data-date="' + esc(sd) + '">' + esc(sl) + '</button>' +
      '<button type="button" class="attend" data-act="attend" data-key="' + esc(s.key) + '">출석</button></div>';
  }

  // 선생님 화면: 주 6일 연습으로 받은(받을) 랜덤 선물 기록만. 최근 것부터
  function teacherPractice(s) {
    var g = s.gift; if (!g || !g.all || !g.all.length) return '';
    var rows = g.all.map(function (label, i) { return { label: label, given: i < g.given }; }).reverse();
    var shown = T.giftOpen === s.key ? rows : rows.slice(0, 4);
    var h = '<div class="tprac"><div class="tp-head"><b>🎁 랜덤 선물 기록</b><span class="small">총 ' + rows.length + '번 · 준 것 ' + Math.min(g.given, rows.length) + '번</span></div>';
    shown.forEach(function (r) {
      h += '<div class="tp-row"><span>' + esc(r.label) + '</span><span class="tp-st' + (r.given ? '' : ' wait') + '">' + (r.given ? '줌' : '줄 차례') + '</span></div>';
    });
    if (rows.length > 4) h += '<button type="button" class="linkbtn" data-act="giftmore" data-key="' + esc(s.key) + '">' + (T.giftOpen === s.key ? '접기' : '전체 보기') + '</button>';
    return h + '</div>';
  }

  function teacherCard(s) {
    if (s.error) {
      return '<section class="card"><b>' + esc(s.name) + '</b><p class="empty">시트를 읽지 못했어요: ' + esc(s.error) + '</p></section>';
    }
    var busy = T.busy === s.key;
    var h = '<section class="card stu"><div class="stu-top"><div class="who"><span class="avatar">' + esc(String(s.name).charAt(0)) + '</span>' +
      '<span class="txt"><b>' + esc(s.name) + '</b><span class="small">' + esc(nextLine(s)) + '</span></span></div>' +
      attendButtons(s, busy) + '</div>';
    h += teacherPractice(s);
    h += '<div class="tags">' +
      (s.pass ? '<span class="tag">레슨 진행 ' + s.pass.done + '/' + s.pass.total + '</span>' : '') +
      (s.gift && s.gift.due ? '<span class="due gift">🎁 랜덤 선물 차례 (' + (s.gift.pending ? s.gift.pending.length : s.gift.weeks + s.gift.months - s.gift.given) + '개)</span>' : '') +
      (s.breaksAhead || []).map(function (x) { return '<button type="button" class="tag brk" data-act="skip" data-key="' + esc(s.key) + '" data-date="' + esc(x.date) + '" aria-label="' + esc(x.label) + ' 휴강 취소">' + esc(x.label) + ' 휴강 ✕</button>'; }).join('') +
      (s.hold ? '<span class="tag hold">' + (s.hold.active ? '홀드 · ' + esc(s.hold.toLabel) + ' 복귀' : esc(s.hold.fromLabel) + '부터 홀드 · ' + esc(s.hold.toLabel) + ' 복귀') + '</span>' : '') +
      (s.pass && s.pass.payDue && !s.pass.paidLabel ? '<span class="due">' + (s.pass.done >= 2 ? '수강료 미납' : '수강료') + '</span>'
        : (T.scope === 'all' && s.pass && s.pass.payDue && s.pass.done >= s.pass.total ? '<span class="due">수강료</span>' : ''))   // 전체 학생 탭: 4/4면 다음 수강료 알림 + '</div>';
    h += '<div class="links"><button type="button" class="linkbtn" data-act="form" data-key="' + esc(s.key) + '">' + (T.open === s.key ? '닫기' : '레슨 기록') + '</button>' +
      '<button type="button" class="linkbtn" data-act="hist" data-key="' + esc(s.key) + '">전체 기록</button>' +
      '<button type="button" class="linkbtn" data-act="holdopen" data-key="' + esc(s.key) + '">' + '홀드' + '</button>' +
      (s.gift && s.gift.due ? '<button type="button" class="linkbtn" data-act="gift" data-key="' + esc(s.key) + '">선물 줌</button>' : '') +
      (s.link ? '<a class="linkbtn" href="' + esc(safeUrl(s.link)) + '" target="_blank" rel="noopener">학생 화면</a>' +
        '<button type="button" class="linkbtn" data-act="copy" data-link="' + esc(s.link) + '">학생 링크</button>' : '') + '</div>';
    if (T.holdOpen === s.key) h += holdForm(s);
    if (T.open === s.key) h += recordForm(s);
    return h + '</section>';
  }

  // 홀드(방학 등 몇 주 쉬기): 시작일 ~ 복귀일. 복귀일이 지나면 저절로 풀림
  function holdForm(s) {
    var H = s.hold || {}, busy = T.busy === s.key;
    return '<div class="holdform" data-key="' + esc(s.key) + '">' +
      '<p class="small" style="margin:0 0 8px">홀드 기간에는 오늘 레슨에서 빠지고, 다음 수업은 복귀일부터 계산해요. 학생 화면에는 \'방학 중\' 안내가 떠요. 연습 체크는 그대로 할 수 있어요.</p>' +
      '<div class="two"><label>시작일<input type="date" name="holdFrom" value="' + esc(H.from || todayISO()) + '"></label>' +
      '<label>복귀일 (이날부터 수업)<input type="date" name="holdTo" value="' + esc(H.to || '') + '"></label></div>' +
      '<div class="hold-btns"><button type="button" class="primary" data-act="holdsave" data-key="' + esc(s.key) + '"' + (busy ? ' disabled' : '') + '>' + (s.hold ? '홀드 고치기' : '홀드 걸기') + '</button>' +
      (s.hold ? '<button type="button" class="linkbtn" data-act="holdclear" data-key="' + esc(s.key) + '"' + (busy ? ' disabled' : '') + '>홀드 풀기</button>' : '') + '</div></div>';
  }
  function saveHold(key, clear) {
    var box = $app.querySelector('.holdform[data-key="' + key + '"]');
    var body = { action: 'hold', admin: T.key, k: key };
    if (clear) body.clear = true;
    else {
      body.from = box.querySelector('[name="holdFrom"]').value; body.to = box.querySelector('[name="holdTo"]').value;
      if (!body.to) { toast('복귀일을 넣어주세요'); return; }
      if (body.from && body.to <= body.from) { toast('복귀일은 시작일보다 뒤여야 해요'); return; }
    }
    T.busy = key; renderTeacher();
    apiPost(body).then(function () {
      toast(clear ? '홀드를 풀었어요' : '홀드를 걸었어요');
      T.busy = null; T.holdOpen = null; return loadTeacher(true);
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  // 입력 화면: 회차 고르기(최근 8개 + 예정 + 새 회차) · 곡별 자료 불러오기 · 이전 회차 복사 · 날짜/휴강/수강료
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function formRows(s) {
    var rows = (s.rows || []).slice();
    if (!rows.length && s.latest) rows.push(Object.assign({ row: '', kind: 'session', date: '', pay: '', fee: '' }, s.latest));
    return rows;
  }
  function rowLabel(r) {
    var d = r.date ? Number(r.date.slice(5, 7)) + '/' + Number(r.date.slice(8, 10)) + ' (' + ['일', '월', '화', '수', '목', '금', '토'][new Date(r.date + 'T12:00:00').getDay()] + ')' : '날짜 없음';
    if (r.kind === 'break') return d + ' · 휴강';
    return (r.no !== null && r.no !== undefined && r.no !== '' ? r.no + '회차' : '회차 없음') + ' · ' + d + (r.kind === 'planned' ? ' · 예정' : '') + (r.date === todayISO() ? ' · 오늘' : '');
  }
  function selectedRow(s) {
    var rows = formRows(s);
    if (!T.sel) T.sel = {};
    var v = T.sel[s.key];
    if (v === 'new') return { row: 'new', kind: 'planned', no: '', date: '', pay: '', fee: '' };
    var hit = rows.filter(function (r) { return String(r.row) === String(v); })[0];
    if (hit) return hit;
    // 기본: 오늘 날짜 줄 → 없으면 가장 최근 수업
    var today = rows.filter(function (r) { return r.date === todayISO(); })[0];
    var sessions = rows.filter(function (r) { return r.kind === 'session'; });
    return today || sessions[sessions.length - 1] || rows[rows.length - 1] || { row: '', kind: 'session', no: '', date: '', pay: '', fee: '' };
  }

  function recordForm(s) {
    var rows = formRows(s);
    var L = selectedRow(s);
    var isNew = L.row === 'new';
    var isBreak = L.kind === 'break';
    var lib = (T.data && T.data.library) || [];
    var warn = (s.upcoming && s.upcoming.isToday && !s.attended && !s.breakToday && L.date !== todayISO())
      ? '<p class="small" style="margin:0">오늘 레슨 기록이면 먼저 출석을 누르세요. 출석하면 오늘 회차가 목록에 생깁니다.</p>' : '';
    function field(name, label, val, type, hint, area) {
      var input = area
        ? '<textarea name="' + name + '" rows="2">' + esc(val) + '</textarea>'
        : '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(val === null || val === undefined ? '' : val) + '"' + (type === 'number' ? ' inputmode="numeric"' : '') + (name === 'quick' ? ' placeholder="예: 60,72"' : '') + (name === 'fee' ? ' placeholder="예: 130000"' : '') + '>';
      return '<label>' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + input + '</label>';
    }
    var opts = rows.map(function (r) {
      return '<option value="' + esc(r.row) + '"' + (String(r.row) === String(L.row) ? ' selected' : '') + '>' + esc(rowLabel(r)) + '</option>';
    }).join('') + '<option value="new"' + (isNew ? ' selected' : '') + '>+ 새 회차 추가</option>';
    var libOpts = lib.map(function (x, i) { return '<option value="' + esc(x.song) + '"></option>'; }).join('');
    var idx = rows.indexOf(L);
    var prev = isNew ? rows.filter(function (r) { return r.kind !== 'break' && (r.song || r.sheets || r.videos || r.audio); }).slice(-1)[0] : rows.slice(0, idx < 0 ? 0 : idx).filter(function (r) { return r.kind !== 'break' && (r.song || r.sheets || r.videos || r.audio); }).slice(-1)[0];

    return '<form class="form" data-key="' + esc(s.key) + '" data-row="' + esc(L.row) + '" data-no="' + esc(L.no === null || L.no === undefined ? '' : L.no) + '"' + (L.lite ? ' data-lite="1"' : '') + '>' +
      '<label>회차 고르기<select name="rowpick" data-key="' + esc(s.key) + '">' + opts + '</select></label>' + warn +
      '<div class="three">' + field('no', '회차', isBreak ? '' : L.no, 'number', isNew ? '비우면 자동' : '') + field('date', '날짜', L.date, 'date') +
      '<label class="check"><input type="checkbox" name="isBreak"' + (isBreak ? ' checked' : '') + '> 휴강</label></div>' +
      '<div class="tools">' +
        (prev ? '<button type="button" class="linkbtn" data-act="copyprev" data-prev="' + esc(JSON.stringify({ song: prev.song, tech: prev.tech, sheets: prev.sheets, videos: prev.videos, audio: prev.audio, bpm: prev.bpm, quick: prev.quick })) + '">이전 회차(' + esc(prev.no !== null && prev.no !== undefined ? prev.no + '회차' : '') + ') 곡·자료 가져오기</button>' : '') +
      '</div>' +
      (lib.length ? '<label>곡별 자료 목록에서 불러오기 <span class="hint">곡 이름을 치고 고른 뒤 \'불러오기\'</span>' +
        '<div class="libpick"><input name="libq" list="lib-' + esc(s.key) + '" placeholder="예: Beatles - Blackbird" autocomplete="off">' +
        '<button type="button" class="linkbtn" data-act="libfill">불러오기</button></div>' +
        '<datalist id="lib-' + esc(s.key) + '">' + libOpts + '</datalist></label>' : '') +
      field('song', '곡', L.song) +
      field('tech', '테크닉 · 이론', L.tech) +
      field('task', '연습 과제', L.task, '', '', true) +
      field('msg', 'from 새봄', L.msg, '', '학생에게 보이는 한마디', true) +
      field('sheets', '악보 링크', L.sheets, '', '한 줄에 하나 · "제목 | 주소" 가능', true) +
      field('videos', '영상 링크', L.videos, '', '한 줄에 하나', true) +
      field('audio', '음원 링크', L.audio, '', '드라이브 MP3 · 한 줄에 하나', true) +
      '<div class="two">' + field('bpm', '원곡 BPM', L.bpm, 'number') + field('quick', '빠른 선택 BPM', L.quick, 'text') + '</div>' +
      '<div class="two"><label>수강료 받은 날 <span class="hint">비우면 없음</span><span class="payrow"><input name="payDate" type="date" value="' + esc(L.pay || '') + '">' +
        '<button type="button" class="linkbtn" data-act="paytoday">오늘</button></span></label>' +
      field('fee', '수강료(원)', L.fee, 'number') + '</div>' +
      '<button type="submit" class="primary"' + (T.busy === s.key ? ' disabled' : '') + '>' + (isNew ? '새 회차로 저장' : '이 회차에 저장') + '</button>' +
      (!isNew && !(L.kind === 'session' && L.done) ? '<button type="button" class="linkbtn clearrow" data-act="clearrow" data-key="' + esc(s.key) + '">' + (T.clearArm === s.key + ':' + L.row ? '한 번 더 누르면 이 줄이 비워져요' : '이 줄 비우기 (잘못 만든 줄일 때)') + '</button>' : '') +
      '</form>';
  }

  // 링크 칸: 이미 있는 줄은 두고 없는 줄만 덧붙임
  function addLines(el, text) {
    if (!el || !text) return;
    var have = el.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    String(text).split('\n').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x) { if (have.indexOf(x) < 0) have.push(x); });
    el.value = have.join('\n');
  }
  function fillFromItem(form, it, mode) {
    var f = form.elements;
    if (mode === 'lib') {
      var cur = f.song.value.trim();
      if (cur.toLowerCase().indexOf(it.song.toLowerCase()) < 0) f.song.value = cur ? cur + ' / ' + it.song : it.song;
    } else {
      if (!f.song.value.trim()) f.song.value = it.song || '';
      if (!f.tech.value.trim()) f.tech.value = it.tech || '';
    }
    addLines(f.sheets, it.sheets); addLines(f.videos, it.videos); addLines(f.audio, it.audio);
    if (!String(f.bpm.value).trim() && it.bpm) f.bpm.value = it.bpm;
    if (!f.quick.value.trim() && it.quick) f.quick.value = it.quick;
  }

  function doSkip(key, date) {
    T.busy = key; renderTeacher();
    apiPost({ action: 'skip', admin: T.key, k: key, date: date || '' }).then(function (j) {
      var d = j.date && j.date !== todayISO() ? Number(j.date.slice(5, 7)) + '/' + Number(j.date.slice(8, 10)) + ' ' : '오늘 ';
      toast(j.breakOn ? d + '수업을 휴강으로 표시했어요' : d + '휴강을 취소했어요');
      T.busy = null;
      return loadTeacher(true);
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  function doAttend(key) {
    T.busy = key; renderTeacher();
    apiPost({ action: 'attend', admin: T.key, k: key }).then(function (j) {
      toast(j.already ? '이미 오늘 출석 처리됐어요' : j.no + '회차 출석 처리했어요');
      T.busy = null;
      return loadTeacher(true);
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  /* =========================================================
   * 선생님: 학생 전체 기록 (0회차부터 전부 보기 + 바로 고치기)
   * 아이패드처럼 넓은 화면: 왼쪽 표 + 오른쪽 고치기 / 폰: 카드 목록 → 누르면 고치기 화면
   * ======================================================= */
  function isWide() { return window.innerWidth >= 820; }
  function openHistory(key) {
    T.view = 'hist'; T.open = null;
    T.hist = { key: key, data: null, q: '', missing: false };
    if (!T.sel) T.sel = {};
    delete T.sel[key];
    renderTeacher(); window.scrollTo(0, 0);
    return loadHistory();
  }
  function loadHistory() {
    var H = T.hist; if (!H) return;
    return apiGet({ action: 'history', admin: T.key, k: H.key }).then(function (d) {
      if (T.hist !== H) return;
      H.data = d; renderTeacher();
    }).catch(function (err) { if (T.hist === H) { H.error = err.message; renderTeacher(); } });
  }
  function hDate(ds, full) {
    if (!ds) return '날짜 없음';
    var w = ['일', '월', '화', '수', '목', '금', '토'][new Date(ds + 'T12:00:00').getDay()];
    return (full ? ds.slice(0, 4) + '.' : '') + ds.slice(5, 7) + '.' + ds.slice(8, 10) + ' (' + w + ')';
  }
  function hMat(r) {
    return '<span class="hmat"><i class="' + (r.sheets ? 'y' : '') + '">악보</i><i class="' + (r.videos ? 'y' : '') + '">영상</i><i class="' + (r.audio ? 'y' : '') + '">음원</i></span>';
  }
  function hFee(r) {
    if (!r.pay) return '';
    var fee = r.fee ? ' · ' + String(r.fee).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원' : '';
    return '<span class="hfee">' + Number(r.pay.slice(5, 7)) + '/' + Number(r.pay.slice(8, 10)) + fee + '</span>';
  }
  function hFiltered(H) {
    var q = (H.q || '').trim().toLowerCase();
    return (H.data.rows || []).slice().reverse().filter(function (r) {
      if (H.missing && (r.kind !== 'session' || r.sheets || r.videos || r.audio)) return false;
      if (!q) return true;
      return [r.no, r.date, r.song, r.tech, r.task, r.msg].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function hGroupHead(g, H) {
    if (!g) return '';
    var size = H.data.passSize || 4;
    var label = g.from === g.to ? g.from + '회' : g.from + '–' + (g.count >= size ? g.to : g.from + size - 1) + '회';
    var pay = g.pay ? ' · ' + [g.pay.md, g.pay.fee].filter(Boolean).join(' ') : '';
    return '<span>' + label + '</span><span class="' + (g.paid ? 'hpaid' : 'hdue') + '">수강료 ' + (g.paid ? '납부 완료' + pay : (g.planned ? '받을 차례' : '미납')) + '</span>';
  }
  // 4회 묶음 색: 묶음마다 바탕을 번갈아 칠하고, 묶음 첫 회차(수강료 받는 회차)는 노란색. 아직 안 냈으면 붉은색
  function hBlockCls(r, groups) {
    if (typeof r.block !== 'number') return '';
    var g = groups[r.block], c = ' hb' + (r.block % 2);
    if (g && r.no === g.from) c += g.paid ? ' hstart' : (g.planned ? ' hnext' : ' hstart hunpaid');
    return c;
  }
  // 4회 묶음: 수업한 회차는 서버가 정한 묶음 그대로, 예정 회차는 이어서 4개씩, 휴강은 그 사이 묶음에 넣어 같이 보여줌
  function hAssignBlocks(d) {
    if (d._groups) return d._groups;
    var size = d.passSize || 4, groups = {}, last = null;
    (d.groups || []).forEach(function (g) { groups[g.block] = Object.assign({}, g); });
    var pending = d.pendingPay;
    (d.rows || []).forEach(function (r) {
      if (r.trial) return;
      if (r.kind === 'break') { r.block = last; return; }
      if (typeof r.block === 'number') { last = r.block; return; }
      if (r.kind !== 'planned') return;
      // 회차 번호도 내용도 없는 빈 예정 줄은 묶음 계산에서 뺌
      if ((r.no === null || r.no === '') && !r.song && !r.tech && !r.task && !r.msg && !r.sheets && !r.videos && !r.audio) return;
      var g = last !== null ? groups[last] : null;
      if (g && g.count < size) { r.block = last; g.count++; if (g.to === null || r.no > g.to) g.to = r.no; return; }
      // 새 묶음 시작 (아직 수업 전)
      var nb = last === null ? 0 : last + 1;
      var pay = r.pay ? { md: Number(r.pay.slice(5, 7)) + '/' + Number(r.pay.slice(8, 10)), fee: r.fee ? String(r.fee).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원' : '' } : (pending || null);
      pending = null;
      groups[nb] = { block: nb, from: r.no !== null && r.no !== '' ? r.no : (g ? g.from + size : 1), to: r.no, paid: !!pay, count: 1, pay: pay, planned: true };
      r.block = nb; last = nb;
    });
    d._groups = groups;
    return groups;
  }
  function hStartTag(r, groups) {
    var g = typeof r.block === 'number' ? groups[r.block] : null;
    if (!g || r.no !== g.from) return '';
    return g.paid ? '<span class="hstag">납부</span>' : (g.planned ? '<span class="hstag next">받을 차례</span>' : '<span class="hstag due">미납</span>');
  }
  function historyView() {
    var H = T.hist, d = H.data;
    var h = '<div class="hx">';
    h += '<div class="hx-top"><button type="button" class="hx-back" data-act="histback">← 학생 목록</button>' +
      '<div class="hx-title"><h1>' + esc(d ? d.name : '') + ' 전체 기록</h1>' +
      (d ? '<div class="sum">총 ' + d.total + '회' + (d.breaks ? ' · 휴강 ' + d.breaks + '회' : '') + (d.day ? ' · ' + esc(d.day) + '요일' : '') + (d.time ? ' ' + esc(d.time) : '') + '</div>' : '') +
      '</div><button type="button" class="hx-new" data-act="histpick" data-row="new">+ 새 회차</button></div>';
    if (H.error) return h + '<p class="empty">불러오지 못했어요: ' + esc(H.error) + '</p></div>';
    if (!d) return h + '<p class="empty">전체 기록을 불러오는 중이에요…</p></div>';

    var sel = T.sel && T.sel[H.key];
    var wide = isWide();
    // 폰에서 회차를 고르면 고치기 화면만
    if (!wide && sel) return h.replace('data-act="histback">← 학생 목록', 'data-act="histlist">← 전체 기록') + histEdit() + '</div>';

    h += '<div class="hx-tools"><input name="histq" placeholder="곡·과제·메모 검색" value="' + esc(H.q) + '" autocomplete="off">' +
      '<button type="button" class="chip' + (H.missing ? ' on' : '') + '" data-act="histmissing">자료 빠진 회차</button></div>';
    var groups = hAssignBlocks(d);
    var rows = hFiltered(H);
    var list = '', last = null;
    if (!rows.length) list = '<p class="empty">해당하는 회차가 없어요.</p>';
    if (wide) {
      list += '<table class="htable"><thead><tr><th>회차</th><th>날짜</th><th>곡 · 테크닉</th><th>연습 과제</th><th>from 새봄</th><th>자료</th><th>수강료</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        var gk = typeof r.block === 'number' ? r.block : (r.trial ? 't' : null);
        if (gk !== null && gk !== last) {
          list += '<tr class="hgrow"><td colspan="7"><div class="hgrp">' + (r.trial ? '<span>0회 · 시범 수업</span><span></span>' : hGroupHead(groups[r.block], H)) + '</div></td></tr>';
          last = gk;
        }
        var on = String(sel) === String(r.row);
        if (r.kind === 'break') {
          list += '<tr class="hbrk' + (on ? ' sel' : '') + '" data-act="histpick" data-row="' + r.row + '"><td class="hno">—</td><td class="hdt">' + hDate(r.date, true) + '</td><td colspan="5"><span class="hbtag">휴강</span></td></tr>';
          return;
        }
        list += '<tr class="' + (on ? 'sel' : '') + (r.kind === 'planned' ? ' hplan' : '') + hBlockCls(r, groups) + '" data-act="histpick" data-row="' + r.row + '">' +
          '<td class="hno">' + (r.no !== null && r.no !== '' ? esc(r.no) + '회' : '—') + (r.kind === 'planned' ? '<span class="hptag">예정</span>' : '') + hStartTag(r, groups) + '</td>' +
          '<td class="hdt">' + hDate(r.date, true) + '</td>' +
          '<td class="hsong"><b>' + (r.song ? esc(r.song) : '<span class="hnone">비어 있음</span>') + '</b>' + (r.tech ? '<span class="sub">' + esc(r.tech) + '</span>' : '') + '</td>' +
          '<td>' + esc(r.task) + '</td><td class="hmsg"><span class="clamp">' + esc(r.msg) + '</span></td>' +
          '<td class="hmt">' + hMat(r) + '</td><td>' + hFee(r) + '</td></tr>';
      });
      list += '</tbody></table>';
      return h + '<div class="hsplit"><div>' + list + '</div><div class="hpanel">' + (sel ? histEdit() : '<p class="empty">왼쪽에서 회차를 누르면 여기서 고칠 수 있어요.</p>') + '</div></div></div>';
    }
    list += '<div class="hcards">';
    rows.forEach(function (r) {
      var gk = typeof r.block === 'number' ? r.block : (r.trial ? 't' : null);
      if (gk !== null && gk !== last) {
        list += '<div class="hgrp">' + (r.trial ? '<span>0회 · 시범 수업</span><span></span>' : hGroupHead(groups[r.block], H)) + '</div>';
        last = gk;
      }
      if (r.kind === 'break') {
        list += '<button type="button" class="hc hbrk" data-act="histpick" data-row="' + r.row + '"><div class="hh"><b>—</b><span class="d">' + hDate(r.date) + '</span><span class="r"><span class="hbtag">휴강</span></span></div></button>';
        return;
      }
      list += '<button type="button" class="hc' + (r.kind === 'planned' ? ' hplan' : '') + hBlockCls(r, groups) + '" data-act="histpick" data-row="' + r.row + '">' +
        '<div class="hh"><b>' + (r.no !== null && r.no !== '' ? esc(r.no) + '회' : '—') + '</b><span class="d">' + hDate(r.date) + '</span>' + (r.kind === 'planned' ? '<span class="hptag">예정</span>' : '') + hStartTag(r, groups) +
        '<span class="r">' + (r.pay ? '<span class="hfee">수강료</span>' : '') + hMat(r) + '</span></div>' +
        '<div class="hs">' + (r.song ? esc(r.song) : '<span class="hnone">곡 비어 있음</span>') + (r.tech ? ' <span class="ht">· ' + esc(r.tech) + '</span>' : '') + '</div>' +
        (r.task ? '<div class="htk"><span class="hl">과제</span>' + esc(r.task) + '</div>' : '') +
        (r.msg ? '<div class="hm clamp"><span class="hl">from 새봄</span>' + esc(r.msg) + '</div>' : '') +
        (r.pay ? '<div class="htk"><span class="hl">수강료</span>' + hFee(r) + '</div>' : '') + '</button>';
    });
    return h + list + '</div></div>';
  }
  // 고치기: 레슨 기록 입력 화면을 그대로 씀 (회차 목록 = 전체 기록)
  function histEdit() {
    var H = T.hist, rows = H.data.rows || [];
    var s = { key: H.key, rows: rows };
    var L = selectedRow(s);
    var i = rows.indexOf(L);
    var prev = i > 0 ? rows[i - 1] : null, next = i >= 0 && i < rows.length - 1 ? rows[i + 1] : null;
    var title = L.row === 'new' ? '새 회차' : (L.kind === 'break' ? '휴강 ' + hDate(L.date) : (L.no !== null && L.no !== '' ? L.no + '회' : '회차') + ' 고치기');
    return '<div class="hedit"><div class="hedit-h"><h2>' + esc(title) + '</h2>' + (L.date ? '<span class="small">' + hDate(L.date, true) + '</span>' : '') + '</div>' +
      (L.row !== 'new' ? '<div class="hnav"><button type="button" class="linkbtn" data-act="histpick" data-row="' + (prev ? prev.row : '') + '"' + (prev ? '' : ' disabled') + '>‹ 이전 회차</button>' +
        '<button type="button" class="linkbtn" data-act="histpick" data-row="' + (next ? next.row : '') + '"' + (next ? '' : ' disabled') + '>다음 회차 ›</button></div>' : '') +
      recordForm(s) + '</div>';
  }

  function doRecord(form) {
    var key = form.getAttribute('data-key');
    var f = form.elements;
    var row = form.getAttribute('data-row');
    if (form.getAttribute('data-lite') === '1') { toast('회차 내용을 불러오는 중이에요. 잠시 후 저장해주세요'); return; }
    var body = {
      action: 'record', admin: T.key, k: key,
      song: f.song.value, tech: f.tech.value, task: f.task.value,
      sheets: f.sheets.value, videos: f.videos.value, audio: f.audio.value,
      bpm: f.bpm.value, quick: f.quick.value, msg: f.msg.value,
      no: f.no.value, date: f.date.value, isBreak: f.isBreak.checked,
      payDate: f.payDate.value, fee: f.fee.value
    };
    if (row) { body.row = row; if (row !== 'new') body.expectNo = form.getAttribute('data-no'); }
    if (row === 'new' && !f.date.value) { toast('새 회차는 날짜를 넣어주세요'); return; }
    T.busy = key; renderTeacher();
    apiPost(body).then(function (j) {
      toast(j.isBreak ? '휴강으로 저장했어요' : (j.no !== null && j.no !== undefined ? j.no + '회차에 저장했어요' : '저장했어요'));
      T.busy = null;
      if (T.view === 'hist' && T.hist && T.hist.key === key) {
        // 전체 기록에서 저장: 목록을 새로 불러오고, 새 회차였으면 목록으로
        if (row === 'new' && T.sel) delete T.sel[key];
        loadTeacher(true);
        return loadHistory();
      }
      T.open = null; if (T.sel) delete T.sel[key];
      return loadTeacher(true);
    }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
  }

  /* =========================================================
   * 이벤트
   * ======================================================= */
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    var act = b.getAttribute('data-act');
    if (T.stale && ['attend', 'skip', 'gift', 'form', 'libnew', 'libedit', 'holdopen'].indexOf(act) >= 0) { toast('새 내용을 불러오는 중이에요. 잠시 후 눌러주세요'); return; }
    switch (act) {
      case 'retry': location.reload(); break;
      case 'tab': S.tab = b.getAttribute('data-tab'); S.openRow = null; S.prepOpen = false; renderStudent(); window.scrollTo(0, 0); break;
      case 'more': S.showAll = !S.showAll; renderStudent(); break;
      case 'prep': S.prepOpen = !S.prepOpen; audio.pause(); S.playing = false; renderStudent(); break;
      case 'morepays': S.showAllPays = !S.showAllPays; renderStudent(); break;
      case 'openrow':
        var row = Number(b.getAttribute('data-row'));
        var src = b.closest('.search-results') ? 'search' : 'list'; // 검색 결과에서 연 것인지
        S.openRow = (S.openRow === row && S.openSrc === src) ? null : row;
        S.openSrc = src;
        if (!S.openRow) { audio.pause(); S.playing = false; }
        renderStudent();
        break;
      case 'practice': togglePractice(b.getAttribute('data-date')); break;
      case 'play': togglePlay(); break;
      case 'loop': S.loop = !S.loop; audio.loop = S.loop; renderStudent(); break;
      case 'dec': changeRate(-1); break;
      case 'inc': changeRate(1); break;
      case 'quick': changeRate(0, Number(b.getAttribute('data-v'))); break;
      case 'track':
        var i = Number(b.getAttribute('data-i'));
        if (i !== S.track) { audio.pause(); S.playing = false; S.track = i; if (audioUrls[tkey(i)]) audio.src = audioUrls[tkey(i)]; renderStudent(); }
        break;
      case 'scope': T.scope = b.getAttribute('data-v'); T.open = null; T.view = null; loadTeacher(); break;
      case 'libview': T.view = 'lib'; T.libEdit = null; renderTeacher(); loadLibrary(); break;
      case 'libedit': T.libEdit = b.getAttribute('data-row'); renderTeacher(); break;
      case 'libnew': T.libEdit = 'new'; renderTeacher(); break;
      case 'libcancel': T.libEdit = null; renderTeacher(); break;
      case 'attend': doAttend(b.getAttribute('data-key')); break;
      case 'skip': doSkip(b.getAttribute('data-key'), b.getAttribute('data-date') || ''); break;
      case 'giftmore': var gm = b.getAttribute('data-key'); T.giftOpen = T.giftOpen === gm ? null : gm; renderTeacher(); break;
      case 'gift':
        var gk = b.getAttribute('data-key');
        T.busy = gk; renderTeacher();
        apiPost({ action: 'gift', admin: T.key, k: gk }).then(function (j) {
          toast('선물 준 것으로 기록했어요 (총 ' + j.given + '번). 마스터 시트 [학생] J열에서 고칠 수 있어요');
          T.busy = null; return loadTeacher(true);
        }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
        break;
      case 'hist': openHistory(b.getAttribute('data-key')); break;
      case 'clearrow':
        var cf = b.closest('form'), ck = b.getAttribute('data-key'), crow = cf.getAttribute('data-row'), arm = ck + ':' + crow;
        if (T.clearArm !== arm) { T.clearArm = arm; renderTeacher(); break; }
        T.clearArm = null; T.busy = ck; renderTeacher();
        apiPost({ action: 'clearrow', admin: T.key, k: ck, row: crow, expectNo: cf.getAttribute('data-no') }).then(function () {
          toast('그 줄을 비웠어요'); T.busy = null; if (T.sel) delete T.sel[ck];
          loadTeacher(true); if (T.view === 'hist' && T.hist && T.hist.key === ck) return loadHistory();
        }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
        break;
      case 'noticeview': T.view = 'notice'; T.noticeEdit = null; renderTeacher(); break;
      case 'noticeedit':
        var nr = b.getAttribute('data-row');
        T.noticeEdit = ((T.data && T.data.notices) || []).filter(function (x) { return String(x.row) === nr; })[0] || null;
        renderTeacher(); var nf = $app.querySelector('.nform'); if (nf) nf.scrollIntoView({ block: 'center' });
        break;
      case 'noticenew': T.noticeEdit = null; renderTeacher(); break;
      case 'noticesave': saveNotice(false); break;
      case 'noticedel': saveNotice(true); break;
      case 'holdopen': var hk = b.getAttribute('data-key'); T.holdOpen = T.holdOpen === hk ? null : hk; renderTeacher(); break;
      case 'holdsave': saveHold(b.getAttribute('data-key'), false); break;
      case 'holdclear': saveHold(b.getAttribute('data-key'), true); break;
      case 'histback': T.view = null; T.hist = null; renderTeacher(); window.scrollTo(0, 0); break;
      case 'histlist': if (T.sel && T.hist) delete T.sel[T.hist.key]; renderTeacher(); window.scrollTo(0, 0); break;
      case 'histmissing': T.hist.missing = !T.hist.missing; renderTeacher(); break;
      case 'histpick':
        var hr = b.getAttribute('data-row'); if (!hr) break;
        if (!T.sel) T.sel = {};
        T.sel[T.hist.key] = hr; renderTeacher();
        if (!isWide()) window.scrollTo(0, 0);
        else { var pn = $app.querySelector('.hpanel'); if (pn && pn.getBoundingClientRect().top < 0) pn.scrollIntoView({ block: 'start' }); }
        break;
      case 'form': var k = b.getAttribute('data-key'); T.open = T.open === k ? null : k; renderTeacher(); break;
      case 'paytoday': var pf = b.closest('form'); pf.elements.payDate.value = todayISO(); break;
      case 'copyprev':
        try { fillFromItem(b.closest('form'), JSON.parse(b.getAttribute('data-prev')), 'prev'); toast('이전 회차 곡·자료를 넣었어요 (빈칸·없는 링크만)'); } catch (er) {}
        break;
      case 'libfill':
        var lf = b.closest('form'), q = lf.elements.libq.value.trim().toLowerCase();
        var item = ((T.data && T.data.library) || []).filter(function (x) { return x.song.toLowerCase() === q; })[0];
        if (!item) { toast('목록에 있는 곡 이름을 골라주세요'); break; }
        fillFromItem(lf, item, 'lib'); lf.elements.libq.value = ''; toast(item.song + ' 자료를 넣었어요');
        break;
      case 'copy':
        var link = b.getAttribute('data-link');
        if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { toast('학생 링크를 복사했어요'); }, function () { toast(link); });
        else toast(link);
        break;
      case 'demo': location.href = '?demo=1&view=' + b.getAttribute('data-v'); break;
      case 'savekey':
        var inp = document.getElementById('keyinput');
        var v = (inp && inp.value || '').trim();
        var ad = v.match(/[?&]admin=([A-Za-z0-9]+)/); // 선생님 링크를 붙여넣은 경우
        if (ad) { store.set('b4admin', ad[1]); location.href = './?admin=' + encodeURIComponent(ad[1]); return; }
        var m = v.match(/[?&]k=([A-Za-z0-9]+)/);
        var key = m ? m[1] : v;
        if (key.length < 12) { toast('링크를 다시 확인해주세요'); return; }
        store.set('b4k', key);
        location.href = './?k=' + encodeURIComponent(key);
        break;
    }
  });

  $app.addEventListener('input', function (e) {
    if (e.target.classList.contains('search-input')) {
      S.q = e.target.value;
      var box = $app.querySelector('.search-results');
      if (box && S.data) box.innerHTML = searchResultsHTML(S.data.sessions || []);
      return;
    }
    if (e.target.classList.contains('seek') && isFinite(audio.duration) && audioUrls[tkey(S.track)]) {
      audio.currentTime = e.target.value / 1000 * audio.duration;
    }
  });

  $app.addEventListener('input', function (e) {
    if (e.target.name === 'histq' && T.hist) {
      T.hist.q = e.target.value;
      var hp = e.target.selectionStart;
      renderTeacher();
      var he = $app.querySelector('input[name="histq"]');
      if (he) { he.focus(); try { he.setSelectionRange(hp, hp); } catch (er) {} }
      return;
    }
    if (e.target.name === 'libsearch') {
      T.libQ = e.target.value;
      var pos = e.target.selectionStart;
      renderTeacher();
      var el = $app.querySelector('input[name="libsearch"]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (er) {} }
    }
  });

  $app.addEventListener('change', function (e) {
    if (e.target.name === 'rowpick') {
      if (!T.sel) T.sel = {};
      var pk = e.target.getAttribute('data-key'), pv = e.target.value;
      T.sel[pk] = pv;
      var st = ((T.data && T.data.students) || []).filter(function (x) { return x.key === pk; })[0];
      var hit = st && (st.rows || []).filter(function (r) { return String(r.row) === pv; })[0];
      if (hit && hit.lite) {
        // 예전 회차: 고를 때 그 줄 내용을 따로 불러옴
        T.busy = pk; renderTeacher();
        apiGet({ action: 'row', admin: T.key, k: pk, row: pv }).then(function (full) {
          var i = st.rows.indexOf(hit); if (i >= 0) st.rows[i] = full;
          T.busy = null; renderTeacher();
        }).catch(function (err) { T.busy = null; renderTeacher(); toast(err.message); });
        return;
      }
      renderTeacher();
    }
  });

  // 아이패드를 돌리면(화면 폭이 바뀌면) 전체 기록 배치를 다시 그림
  var lastWide = null;
  window.addEventListener('resize', function () {
    if (T.view !== 'hist') return;
    var w = isWide(); if (w === lastWide) return; lastWide = w;
    if (!$app.querySelector(':focus')) renderTeacher();
  });

  $app.addEventListener('submit', function (e) {
    var form = e.target.closest('form.form');
    if (!form) return;
    e.preventDefault();
    if (form.classList.contains('libform')) { saveLibrary(form); return; }
    doRecord(form);
  });

  /* =========================================================
   * 미리보기(데모) 데이터 — config.js 의 API_URL 이 비어 있을 때만 사용
   * ======================================================= */
  var Demo = (function () {
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function ds(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    var now = new Date(), todayS = ds(now);
    var dow = (now.getDay() + 6) % 7; // 0=월
    var practice = {};
    function week() {
      // 예시 학생 레슨 요일 = 수요일 → 수요일부터 다음 화요일까지가 한 주
      var labels = ['일', '월', '화', '수', '목', '금', '토'], days = [], K = 2, back = (dow - K + 7) % 7;
      for (var i = 0; i < 7; i++) {
        var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + i);
        var s = ds(d);
        days.push({ date: s, label: labels[d.getDay()], day: String(d.getDate()), done: !!practice[s], future: s > todayS });
      }
      return { days: days, count: days.filter(function (x) { return x.done; }).length };
    }
    // 예시: 이번 주 첫날·둘째 날 연습한 것으로 표시
    (function () { var w = week().days; if (!w[0].future) practice[w[0].date] = true; if (!w[1].future) practice[w[1].date] = true; })();

    var sessionsRaw = [
      { no: 107, dateLabel: '2026.02.25 (수)', content: '밤양갱 코러스부터' },
      { no: 106, dateLabel: '2026.02.11 (수)', content: '밤양갱' },
      { no: 105, dateLabel: '2026.01.28 (수)', content: "We're Going to Be Friends / Stand by Me · Settling the Spirit 쳐보기" },
      { no: 104, dateLabel: '2026.01.21 (수)', content: "Settling the Spirit 복습 / We're Going to Be Friends" },
      { no: 103, dateLabel: '2026.01.14 (수)', content: 'Settling the Spirit 복습 / Sea of Love' },
      { no: 102, dateLabel: '2026.01.07 (수)', content: 'Settling the Spirit 마지막 / Baby One More Time · Essentials Fingerstyles' },
      { no: 101, dateLabel: '2025.12.31 (수)', content: 'Settling the Spirit / 작은 자유' },
      { no: 100, dateLabel: '2025.12.24 (수)', content: 'Settling the Spirit / Santa Baby' },
      { no: 99, dateLabel: '2025.12.17 (수)', content: 'Settling the Spirit / Last Christmas' },
      { no: 98, dateLabel: '2025.12.03 (수)', content: 'Settling the Spirit' }
    ];
    // 미리보기: 105회차에 결제, 101회차에 결제 → 4회 묶음 표시
    var sessions = sessionsRaw.map(function (r, i) {
      var x = Object.assign({}, r);
      x.row = 200 - i; x.song = r.content; x.tech = ''; x.task = '';
      if (r.no === 107) x.mat = { sheets: [{ label: '밤양갱_TAB', url: '#', ext: 'PDF' }, { label: '밤양갱_코드표', url: '#', ext: 'PDF' }], videos: [], audio: [{ index: 0, label: '메트로놈 예시' }], audioSong: '밤양갱', audioRow: x.row, bpm: 84, quick: [60, 72] };
      if (r.no === 103) x.mat = { sheets: [{ label: 'Settling the Spirit', url: '#', ext: 'PDF' }], videos: [{ label: 'Sea of Love', url: '#', ext: 'YouTube' }], audio: [{ index: 0, label: '메트로놈 예시' }], audioSong: 'Settling the Spirit', audioRow: x.row, bpm: 70, quick: [] };
      if (r.no >= 105) { x.block = 2; x.pos = r.no - 104; x.paid = true; }
      else if (r.no >= 101) { x.block = 1; x.pos = r.no - 100; x.paid = true; }
      else { x.block = 0; x.pos = r.no - 96; x.paid = false; }
      if (r.no === 105) x.pay = { date: '2026.03.04', fee: '130,000원' };
      if (r.no === 101) x.pay = { date: '2026.01.21', fee: '130,000원' };
      return x;
    });
    // 예시 날짜: 오늘 기준 가장 최근 수요일 = 이번 회차, 그다음 수요일 = 다음 회차
    var dW = '일월화수목금토', dT = new Date(todayS + 'T12:00:00');
    var dLast = new Date(dT.getTime() - ((dT.getDay() - 3 + 7) % 7) * 86400000), dNext = new Date(dLast.getTime() + 7 * 86400000);
    var dLbl = function (x, y) { return (y ? x.getFullYear() + '.' + ('0' + (x.getMonth() + 1)).slice(-2) + '.' + ('0' + x.getDate()).slice(-2) : (x.getMonth() + 1) + '/' + x.getDate()) + ' (' + dW[x.getDay()] + ')'; };
    var student = {
      ok: true, name: 'ㄱ', today: todayS,
      latest: { no: 107, dateLabel: dLbl(dLast, 1), song: '밤양갱', tech: '코러스부터', task: '핑거스타일 기본 연습 구간', msg: '오늘 리듬 정말 좋아졌어요! 코러스 넘어갈 때 손목 힘만 조금 더 빼봐요.' },
      materials: {
        sheets: [{ label: '밤양갱_TAB', url: '#', ext: 'PDF' }, { label: '밤양갱_코드표', url: '#', ext: 'PDF' }],
        videos: [{ label: '핑거스타일 기본 연습', url: '#', ext: 'MP4' }],
        audio: [{ index: 0, label: '메트로놈 예시' }, { index: 1, label: '반주만' }],
        audioSong: '밤양갱', audioRow: 200, bpm: 84, quick: [60, 72]
      },
      pass: { done: 3, total: 4, from: 105, to: 108, paidLabel: '3/4', payDue: false },
      next: params.get('hold') ? { date: '2027-01-13', label: '1/13 (수)', time: '19:00', no: 108, isToday: false } : { date: '', label: dLbl(dNext), time: '19:00', no: 108, isToday: false },
      hold: params.get('hold') ? { from: todayS, to: '2027-01-13', fromLabel: '', toLabel: '1/13 (수)', active: true } : null,
      prep: { row: 999, no: 108, dateLabel: dLbl(dNext, 1), song: '비비 - 밤양갱', tech: '16비트 스트로크', task: '코러스 리듬 반복', msg: '',
        mat: { sheets: [{ label: '밤양갱_TAB', url: '#', ext: 'PDF' }], videos: [], audio: [{ index: 0, label: '반주' }], audioSong: '비비 - 밤양갱', audioRow: 999, bpm: 92, quick: [70, 80] } },
      sessions: sessions,
      payments: [
        { date: '2026.03.04', fee: '130,000원', from: 105, to: 108, block: 2 },
        { date: '2026.01.21', fee: '130,000원', from: 101, to: 104, block: 1 }
      ],
      repertoire: [
        { when: '26.02', title: '밤양갱', meta: '2회 레슨 · 마지막 107회차' },
        { when: '26.01', title: "We're Going to Be Friends", meta: '2회 레슨 · 마지막 105회차' },
        { when: '26.01', title: 'Stand by Me', meta: '105회차' },
        { when: '25.11', title: 'Settling the Spirit', meta: '8회 레슨 · 마지막 105회차' },
        { when: '25.10', title: 'Simon and Garfunkel - 59th', meta: '3회 레슨 · 마지막 97회차' },
        { when: '25.09', title: '가을아침', meta: '2회 레슨 · 마지막 94회차' }
      ],
      stats: { total: 108, since: '2023.01.07', years: 3 }
    };
    var teacherStudents = [
      { key: 'demo-g', name: 'ㄱ', time: '14:00', next: 108, attended: false, practice: 2, upcoming: { date: '2026-12-31', label: '12/31 (목)', time: '14:00', no: 108, isToday: false }, breaksAhead: params.get('brk') ? [{ date: '2026-12-24', label: '12/24 (목)' }] : [],
        pass: { done: 3, total: 4, payDue: false }, link: '?demo=1&view=student', gift: { weeks: 3, months: 0, every: 24, given: 2, due: true, pending: ['11/23~11/29 6일 연습'], all: ['10/26~11/1 6일 연습', '11/9~11/15 6일 연습', '11/23~11/29 6일 연습'] }, pdays: (function () { var o = [], t = new Date(); for (var i = 0; i < 35; i++) { if (i % 4 !== 2) { var x = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i); o.push(x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2)); } } return o.sort(); })(), ptotal: 88,
        latest: { no: 107, song: '밤양갱', tech: '코러스부터', task: '핑거스타일 기본 연습 구간', sheets: '', videos: '', audio: '', bpm: 84, quick: '60,72' },
        rows: [
          { row: 2, no: 0, kind: 'session', date: '2024-03-02', lite: true },
          { row: 3, no: 1, kind: 'session', date: '2024-03-09', lite: true },
          { row: 10, no: 105, kind: 'session', date: '2026-10-26', pay: '2026-10-26', fee: 130000, song: 'Stand by Me', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '', msg: '' },
          { row: 11, no: null, kind: 'break', date: '2026-11-02', pay: '', fee: '', song: '', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '', msg: '' },
          { row: 12, no: 106, kind: 'session', date: '2026-11-09', pay: '', fee: '', song: '밤양갱', tech: '', task: '', sheets: 'https://example.com/a', videos: '', audio: '', bpm: 84, quick: '', msg: '' },
          { row: 13, no: 107, kind: 'session', date: '2026-11-16', pay: '', fee: '', song: '밤양갱', tech: '코러스부터', task: '핑거스타일 기본 연습 구간', sheets: '', videos: '', audio: '', bpm: 84, quick: '60,72', msg: '' },
          { row: 14, no: 108, kind: 'planned', date: '2026-11-23', pay: '', fee: '', song: '', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '', msg: '' }
        ] },
      { key: 'demo-b', name: '학생 B (예시)', time: '16:00', next: 24, attended: true, practice: 5, upcoming: { label: '1/16 (토)', time: '16:00', no: 25, isToday: false },
        hold: { from: '2026-12-19', to: '2027-01-16', fromLabel: '12/19 (토)', toLabel: '1/16 (토)', active: true },
        pass: { done: 4, total: 4, payDue: true }, link: '',
        latest: { no: 24, song: '[곡]', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '' } },
      { key: 'demo-c', name: '학생 C (예시)', time: '19:00', next: 9, attended: false, practice: 0, upcoming: { label: '11/14 (토)', time: '19:00', no: 9, isToday: true },
        pass: { done: 1, total: 4, payDue: false }, link: '',
        latest: { no: 8, song: '[곡]', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '' } }
    ];

    // 미리보기용 메트로놈 음원 (84 BPM, 4/4, 8마디) — 속도 조절을 바로 들어볼 수 있게
    function metronomeWav(bpm, beats) {
      var sr = 22050, spb = 60 / bpm, len = Math.floor(sr * spb * beats);
      var data = new Int16Array(len);
      for (var b = 0; b < beats; b++) {
        var start = Math.floor(b * spb * sr), f = b % 4 === 0 ? 1600 : 1000;
        for (var i = 0; i < sr * 0.04 && start + i < len; i++) {
          data[start + i] = Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-i / (sr * 0.012)) * 20000;
        }
      }
      var buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
      function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
      w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      w(36, 'data'); v.setUint32(40, len * 2, true);
      for (var k = 0; k < len; k++) v.setInt16(44 + k * 2, data[k], true);
      var bytes = new Uint8Array(buf), bin = '';
      for (var c = 0; c < bytes.length; c += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(c, c + 0x8000));
      return btoa(bin);
    }

    function later(v) { return new Promise(function (res) { setTimeout(function () { res(v); }, 250); }); }
    return {
      get: function (q) {
        if (q.action === 'student') {
          student.week = week();
          student.notices = params.get('nonotice') ? [] : [{ text: '12/31 (목) ~ 1/1 (금)은 레슨을 쉽니다. 새해 복 많이 받으세요!', kind: 'notice', from: todayS }, { text: '새 기능: 연습 기록·통계를 볼 수 있어요', kind: 'update', from: todayS }];
          var pd = Object.keys(practice).filter(function (k) { return practice[k]; });
          for (var di = 3; di < 40; di++) { if ((di % 3 !== 0 && di !== 7) || (di >= 8 && di <= 14)) { var dd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - di); pd.push(ds(dd)); } }
          student.practice = { days: pd, goal: 3, giftEvery: 24, giftGiven: 0, weekStart: 2 };
          return later(JSON.parse(JSON.stringify(student)));
        }
        if (q.action === 'audio') return later({ ok: true, mime: 'audio/wav', data: metronomeWav(84, 32) });
        if (q.action === 'library') return later({ ok: true, items: [{ row: 2, song: 'Beatles - Blackbird', sheets: 'https://example.com/blackbird', videos: 'https://youtu.be/x', audio: '', bpm: 93, quick: '53' }, { row: 3, song: 'Ben E King - Stand by Me', sheets: 'https://example.com/sbm', videos: '', audio: '', bpm: 118, quick: '' }, { row: 4, song: '산울림 - 개구장이', sheets: '', videos: '', audio: '', bpm: '', quick: '' }] });
        if (q.action === 'row') return later({ row: Number(q.row), no: Number(q.row) - 2, kind: 'session', date: '2024-03-0' + (Number(q.row) === 2 ? '2' : '9'), pay: '', fee: '', song: '예시 곡 (예전 회차)', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '', msg: '' });
        if (q.action === 'history' && params.get('case') === 'b') {
          var R2 = [
            { row: 2, no: 0, kind: 'session', date: '2026-11-12', pay: '2026-11-13', fee: 150000, song: '산울림 - 개구장이', trial: true },
            { row: 3, no: 1, kind: 'session', date: '2026-11-19', song: '산울림 - 개구장이', block: 0, paid: true, blockPay: { md: '11/13', fee: '150,000원' } },
            { row: 4, no: null, kind: 'break', date: '2026-11-26' },
            { row: 5, no: 2, kind: 'session', date: '2026-12-03', song: '이상은 - 담다디', block: 0, paid: true },
            { row: 6, no: 3, kind: 'session', date: '2026-12-10', song: '꾸러기들 - 아주 옛날에는', block: 0, paid: true },
            { row: 7, no: null, kind: 'break', date: '2026-12-17' },
            { row: 8, no: 4, kind: 'planned', date: '2026-12-24', song: 'Feliz Navidad' },
            { row: 9, no: null, kind: 'planned', date: '', song: '나 그대에게 모두 드리리' }
          ].map(function (r) { return Object.assign({ pay: '', fee: '', tech: '', task: '', msg: '', sheets: '', videos: '', audio: '', bpm: '', quick: '' }, r); });
          return later({ ok: true, key: q.k, name: 'ㅊㅇ', day: '목', time: '16:30', today: todayS, total: 3, breaks: 2, passSize: 4, rows: R2,
            groups: [{ block: 0, from: 1, to: 3, paid: true, count: 3, pay: { md: '11/13', fee: '150,000원' } }] });
        }
        if (q.action === 'history') {
          var HR = [
            [0, '2024-11-06', '시범 레슨', '', '코드 C·G·Am·F 운지', '기타 자세 좋아요!', '', '', '', '2024-11-06', 130000],
            [1, '2024-11-13', '비비 - 밤양갱', '', '다운 스트로크 8비트', '오른손 힘 빼기', 's', 'v', 'a'],
            [2, '2024-11-20', '비비 - 밤양갱', '', '코드 체인지 G→Em', '많이 늘었어요', 's', 'v', 'a'],
            ['brk', '2024-11-27'],
            [3, '2024-12-04', '비비 - 밤양갱', '', '코러스 스트로크', '', 's', '', 'a'],
            [4, '2024-12-11', 'Beatles - Blackbird', '핑거스타일', '1~4마디 엄지 고정', '천천히 정확하게', 's', 'v', '', '2024-12-11', 130000],
            [5, '2024-12-18', 'Beatles - Blackbird', '', '5~8마디', '리듬 좋아졌어요', 's', 'v', 'a'],
            [6, '2024-12-25', 'Beatles - Blackbird', '', '전체 연결 60BPM', '', 's', '', 'a'],
            [7, '2025-01-08', '아이유 - 밤편지', '', '인트로 아르페지오', '다음엔 브릿지!', 's', 'v', 'a'],
            [8, '2025-01-15', '아이유 - 밤편지', '', '', '', '', '', ''],
            [9, '2025-01-22', '아이유 - 밤편지', '', '브릿지', '', 's', '', 'a'],
            [10, '2025-01-29', 'Fast Car', '', '인트로 리프', '', 's', 'v', '']
          ];
          var rowsH = HR.map(function (x, i) {
            if (x[0] === 'brk') return { row: i + 2, no: null, kind: 'break', date: x[1], pay: '', fee: '', song: '', tech: '', task: '', sheets: '', videos: '', audio: '', bpm: '', quick: '', msg: '' };
            var no = x[0];
            return { row: i + 2, no: no, kind: 'session', date: x[1], song: x[2], tech: x[3], task: x[4], msg: x[5],
              sheets: x[6] ? '악보 | https://example.com/s' : '', videos: x[7] ? 'https://youtu.be/x' : '', audio: x[8] ? 'https://drive.google.com/file/d/x' : '',
              pay: x[9] || '', fee: x[10] || '', bpm: '', quick: '', trial: no === 0, block: no === 0 ? null : Math.floor((no - 1) / 4), paid: no > 0 && no < 9 };
          });
          return later({ ok: true, key: q.k, name: 'ㄱ', day: '수', time: '19:00', today: todayS, total: 10, breaks: 1, passSize: 4, rows: rowsH,
            groups: [{ block: 0, from: 1, to: 4, paid: true, count: 4 }, { block: 1, from: 5, to: 8, paid: true, count: 4 }, { block: 2, from: 9, to: 10, paid: false, count: 2 }] });
        }
        if (q.action === 'admin') {
          var ntd = new Date(now.getTime() + 10 * 86400000), nds = ntd.getFullYear() + '-' + pad(ntd.getMonth() + 1) + '-' + pad(ntd.getDate());
          return later({ ok: true, notices: [{ row: 2, from: todayS, to: nds, text: '12/31 (목) ~ 1/1 (금)은 레슨을 쉽니다. 새해 복 많이 받으세요!', kind: 'notice' }, { row: 3, from: todayS, to: nds, text: '새 기능: 연습 기록·통계를 볼 수 있어요', kind: 'update' }, { row: 4, from: '2026-12-01', to: '2026-12-02', text: '시간대 설정을 고쳤어요', kind: 'notice' }], todayLabel: (now.getMonth() + 1) + '월 ' + now.getDate() + '일 (' + '일월화수목금토'.charAt(now.getDay()) + ')',
            scope: q.scope, students: JSON.parse(JSON.stringify(teacherStudents)), events: [{ time: '16:00', name: '시범레슨 · ㄱㅁㄱ', memo: '통기타 처음' }, { time: '20:00', name: '특강 · 코드 보이싱', memo: '작업실' }], giftAlerts: [{ key: 'demo-g', name: 'ㄱ', items: ['11/23~11/29 6일 연습'] }], library: [{ song: 'Beatles - Blackbird', sheets: 'https://example.com/blackbird', videos: 'https://youtu.be/x', audio: '', bpm: 93, quick: '53' }, { song: 'Ben E King - Stand by Me', sheets: 'https://example.com/sbm', videos: '', audio: '', bpm: 118, quick: '' }] });
        }
        return Promise.reject(new Error('알 수 없는 요청'));
      },
      post: function (b) {
        if (b.action === 'practice') { practice[b.date] = b.done; return later({ ok: true }); }
        if (b.action === 'libsave') return later({ ok: true, row: b.row });
        var s = teacherStudents.filter(function (x) { return x.key === b.k; })[0];
        if (b.action === 'notice') return later({ ok: true });
        if (b.action === 'hold' && s) { s.hold = b.clear ? null : { from: b.from, to: b.to, fromLabel: b.from.slice(5).replace('-', '/'), toLabel: b.to.slice(5).replace('-', '/'), active: b.from <= todayS }; return later({ ok: true }); }
        if (b.action === 'skip' && s) { s.breakToday = !s.breakToday; return later({ ok: true, breakOn: s.breakToday }); }
        if (b.action === 'attend' && s) { s.attended = true; s.pass.done = Math.min(4, s.pass.done + 1); s.pass.payDue = s.pass.done >= 4; return later({ ok: true, no: s.next }); }
        if (b.action === 'record' && s) {
          ['song', 'tech', 'task', 'sheets', 'videos', 'audio', 'bpm', 'quick'].forEach(function (f) { s.latest[f] = b[f]; });
          return later({ ok: true, no: s.attended ? s.next : s.latest.no });
        }
        return Promise.reject(new Error('알 수 없는 요청'));
      }
    };
  })();

  /* =========================================================
   * 시작
   * ======================================================= */
  function boot() {
    var k = params.get('k'), admin = params.get('admin');
    if (DEMO) {
      var view = params.get('view');
      if (view === 'student') return startStudent('demo');
      if (view === 'teacher') return startTeacher('demo');
      return message('B4 레슨 노트', '미리보기 모드입니다.<br>config.js 에 데이터 주소를 넣으면 실제 시트와 연결됩니다.',
        '<div class="keyform"><button class="primary" data-act="demo" data-v="student">학생 화면 보기</button>' +
        '<button class="btn-soft" data-act="demo" data-v="teacher">선생님 화면 보기</button></div>');
    }
    if (admin) { store.set('b4admin', admin); return startTeacher(admin); }
    if (k) { store.set('b4k', k); return startStudent(k); }
    // 홈 화면 아이콘으로 열린 경우: 저장된 키 사용
    var savedAdmin = store.get('b4admin'), savedK = store.get('b4k');
    if (savedAdmin) return startTeacher(savedAdmin);
    if (savedK) return startStudent(savedK);
    message('링크로 열어주세요', '받은 링크(학생 링크 또는 선생님 링크)를<br>아래에 붙여넣으면 다음부터는 바로 열립니다.',
      '<div class="keyform"><input id="keyinput" type="url" placeholder="받은 링크 붙여넣기" aria-label="받은 링크">' +
      '<button class="primary" data-act="savekey">열기</button></div>');
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) { reg.update(); }).catch(function () {});
    });
    // 새 버전의 서비스 워커가 자리를 잡으면 한 번 새로고침해서 새 화면 파일로 바꿈
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController || reloaded) return;
      reloaded = true; location.reload();
    });
  }
  boot();
})();
