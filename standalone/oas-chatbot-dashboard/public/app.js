(function () {
  const data = window.OAS_DASHBOARD_DATA;
  if (!data) return;

  const statusMeta = data.statusMeta;
  const chartColors = {
    pass: '#2f9e73',
    partial: '#d59a2f',
    blocked: '#d15e57',
    untested: '#8298ad',
  };
  const charts = [];

  const $ = (selector) => document.querySelector(selector);

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toneClass(status) {
    const meta = statusMeta[status];
    return meta ? meta.tone : 'untested';
  }

  function statusLabel(status) {
    const meta = statusMeta[status];
    return meta ? meta.label : status;
  }

  function pill(status, customLabel) {
    return `<span class="pill tone-${toneClass(status)}">${esc(customLabel || statusLabel(status))}</span>`;
  }

  function priorityBadge(priority) {
    return `<span class="priority ${priority.toLowerCase()}">${esc(priority)}</span>`;
  }

  function countByStatus(items) {
    return items.reduce((acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    }, {});
  }

  function renderHero() {
    const { meta } = data;
    $('#hero-eyebrow').textContent = `${meta.phase} · ${meta.environment}`;
    $('#page-title').textContent = '历史对接记录 · '+meta.updatedAt;
    $('#page-lead').textContent = meta.lead;
    const metaItems = [
      { text: `快照日期 ${meta.updatedAt}`, live: true },
      { text: meta.sourceLabel },
      { text: 'noindex · 不收录' },
      { text: '敏感标识已脱敏' },
    ];
    $('#hero-meta').innerHTML = metaItems
      .map((item) => `<span class="chip${item.live ? ' chip-live' : ''}">${esc(item.text)}</span>`)
      .join('');
    $('#footer-source').textContent = meta.sourceLabel;
    $('#footer-note').textContent = meta.sourceNote;
    $('#footer-disclaimer').textContent = meta.footer;
  }

  function renderKpis() {
    const items = data.checklist;
    const counts = countByStatus(items);
    const kpis = [
      { label: '建设项', value: items.length, note: 'P0 / P1 / P2 合计' },
      { label: '部分通过', value: counts.partial || 0, note: '已有证据但未闭环' },
      { label: '阻塞', value: counts.blocked || 0, note: '当前需要平台或配置处理' },
      { label: '待验证', value: counts.untested || 0, note: `${counts.passed || 0} 项已完整通过` },
    ];
    $('#kpi-grid').innerHTML = kpis
      .map(
        (kpi) => `<article class="kpi-card"><span>${esc(kpi.label)}</span><strong>${esc(kpi.value)}</strong><small>${esc(kpi.note)}</small></article>`,
      )
      .join('');
  }

  function renderSummary() {
    const items = data.checklist;
    const counts = countByStatus(items);
    $('#status-chart-note').textContent = `${data.meta.updatedAt} 快照`;
    $('#summary-passed').textContent =
      '1.0.10 登录、模型直连、实例内模型调试、对话查记忆和沙箱独立执行各通过 9/9。';
    $('#summary-blocker').textContent =
      `10 项能力中有 ${counts.blocked || 0} 项阻塞。知识库域名解析和网盘 TLS 连接均未通过，记忆检索仍有重复和误召回。`;
    $('#summary-tags').innerHTML = [
      'UAT 1.0.10',
      '记忆误召回',
      '模型调用通过',
      '知识库 DNS',
      '网盘 TLS',
      '持久化待验证',
    ]
      .map((tag) => `<span>${esc(tag)}</span>`)
      .join('');
    $('#status-legend').innerHTML = ['passed', 'partial', 'blocked', 'untested']
      .map(
        (key) =>
          `<span><i style="background:${chartColors[key]}"></i>${esc(statusLabel(key))} ${counts[key] || 0}</span>`,
      )
      .join('');
  }

  function renderRisks() {
    $('#risk-grid').innerHTML = data.risks
      .map(
        (risk) => `<article class="risk-card">
          <div class="risk-head">${priorityBadge(risk.severity)}${pill('blocked', '待 OAS 核查')}</div>
          <h3>${esc(risk.title)}</h3>
          <p>${esc(risk.detail)}</p>
          <div class="risk-ask"><strong>建议动作：</strong>${esc(risk.ask)}</div>
          <span class="risk-ref">详见 ${esc(risk.ref)}</span>
        </article>`,
      )
      .join('');
  }

  function renderChecklist() {
    const items = data.checklist;
    const counts = {
      all: items.length,
      P0: items.filter((item) => item.priority === 'P0').length,
      P1: items.filter((item) => item.priority === 'P1').length,
      P2: items.filter((item) => item.priority === 'P2').length,
    };
    $('#count-all').textContent = counts.all;
    $('#count-p0').textContent = counts.P0;
    $('#count-p1').textContent = counts.P1;
    $('#count-p2').textContent = counts.P2;

    $('#checklist-grid').innerHTML = items
      .map(
        (item) => `<article class="check-card" data-priority="${esc(item.priority)}" data-status="${esc(item.status)}">
          <div class="check-top">
            ${priorityBadge(item.priority)}
            <span class="status-pill">${pill(item.status)}</span>
          </div>
          <h3>${esc(item.title)}</h3>
          <p class="check-summary">${esc(item.summary)}</p>
          <ul class="evidence">${item.evidence.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
          <p class="next-step"><strong>下一步：</strong>${esc(item.nextAction)}</p>
          <div class="check-meta"><span>快照日期 ${esc(item.lastChecked)}</span><span>${esc(item.id)}</span></div>
        </article>`,
      )
      .join('');

    let activePriority = 'all';
    const cards = [...document.querySelectorAll('.check-card')];
    const statusSelect = $('#status-filter');
    const empty = $('#checklist-empty');

    function applyFilters() {
      const status = statusSelect.value;
      let visible = 0;
      cards.forEach((card) => {
        const matchesPriority = activePriority === 'all' || card.dataset.priority === activePriority;
        const matchesStatus = status === 'all' || card.dataset.status === status;
        const show = matchesPriority && matchesStatus;
        card.hidden = !show;
        if (show) visible += 1;
      });
      empty.hidden = visible !== 0;
    }

    document.querySelectorAll('#filter-bar .filter').forEach((button) => {
      button.addEventListener('click', () => {
        activePriority = button.dataset.priority;
        document.querySelectorAll('#filter-bar .filter').forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        applyFilters();
      });
    });
    statusSelect.addEventListener('change', applyFilters);
  }

  function renderServices() {
    $('#service-grid').innerHTML = data.services
      .map(
        (service) => `<article class="service-card">
          <div class="service-head">
            <span class="service-kind">${esc(service.kind)}</span>
            ${pill(service.status)}
          </div>
          <h3>${esc(service.name)}</h3>
          <p class="service-status">${esc(service.statusText)}</p>
          <p class="service-detail">${esc(service.detail)}</p>
          <p class="service-meta">${esc(service.meta)}</p>
        </article>`,
      )
      .join('');
  }

  function renderVersions() {
    $('#version-list').innerHTML = data.versions
      .map(
        (version) => `<article class="version-card${version.status === 'current' ? ' current' : ''}">
          <div>
            <span class="version-id">${esc(version.version)}</span>
            <span class="version-date">${esc(version.date)}</span>
          </div>
          <div>
            <h3>${esc(version.title)}</h3>
            <p>${esc(version.note)}</p>
            <div class="version-tags">${version.tags.map((tag) => `<span>${esc(tag)}</span>`).join('')}</div>
          </div>
        </article>`,
      )
      .join('');
  }

  function renderTimeline() {
    $('#timeline-list').innerHTML = data.timeline
      .map(
        (event) => `<li class="timeline-item" data-tone="${esc(event.tone)}">
          <span class="timeline-date">${esc(event.date.slice(5))}</span>
          <div class="timeline-body">
            <h3>${esc(event.title)}</h3>
            <p>${esc(event.detail)}</p>
          </div>
        </li>`,
      )
      .join('');
  }

  function renderTests() {
    const grouped = [];
    const map = new Map();
    data.tests.forEach((test) => {
      if (!map.has(test.group)) {
        const group = { name: test.group, items: [] };
        map.set(test.group, group);
        grouped.push(group);
      }
      map.get(test.group).items.push(test);
    });
    $('#test-groups').innerHTML = grouped
      .map(
        (group) => `<article class="test-group">
          <div class="test-group-head">
            <h3>${esc(group.name)}</h3>
            <span>${group.items.length} 项</span>
          </div>
          <div class="test-table-wrap">
            <table class="test-table">
              <thead><tr><th scope="col">验证项</th><th scope="col">结果</th><th scope="col">记录</th></tr></thead>
              <tbody>${group.items
                .map(
                  (item) => `<tr>
                    <td>${esc(item.name)}</td>
                    <td>${pill(item.result, item.resultText)}</td>
                    <td>${esc(item.detail)}</td>
                  </tr>`,
                )
                .join('')}</tbody>
            </table>
          </div>
        </article>`,
      )
      .join('');
  }

  function renderChapters() {
    $('#chapter-nav').innerHTML = data.chapters
      .map(
        (chapter) =>
          `<a href="#${esc(chapter.id)}"><span>${esc(chapter.number)}</span>${esc(chapter.title)}</a>`,
      )
      .join('');
    $('#chapter-list').innerHTML = data.chapters
      .map(
        (chapter, index) => `<details class="chapter" id="${esc(chapter.id)}"${index === 0 ? ' open' : ''}>
          <summary><span class="chapter-number">${esc(chapter.number)}</span>${esc(chapter.title)}</summary>
          <div class="chapter-body">
            ${chapter.sections
              .map(
                (section) => `<section class="chapter-section"${section.id ? ` id="${esc(section.id)}"` : ''}>
                  <h3>${esc(section.title)}</h3>
                  ${(section.paragraphs || []).map((text) => `<p>${esc(text)}</p>`).join('')}
                  ${(section.bullets || []).length ? `<ul>${section.bullets.map((text) => `<li>${esc(text)}</li>`).join('')}</ul>` : ''}
                  ${section.code ? `<pre><code>${esc(section.code)}</code></pre>` : ''}
                  ${(section.references || []).length
                    ? `<div class="chapter-refs">${section.references.map((href) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(href)}</a>`).join('')}</div>`
                    : ''}
                </section>`,
              )
              .join('')}
          </div>
        </details>`,
      )
      .join('');
    document.querySelectorAll('#chapter-list details').forEach((details) => {
      details.addEventListener('toggle', () => {
        if (details.open && window.location.hash === `#${details.id}`) {
          details.scrollIntoView({ block: 'start' });
        }
      });
    });
  }

  function initDirectory() {
    const toggle = $('#directory-toggle');
    const directory = $('#project-directory');
    const expanded = () => toggle.getAttribute('aria-expanded') === 'true';
    toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(!expanded())));
    document.addEventListener('click', (event) => {
      if (expanded() && !toggle.contains(event.target) &&
          (!directory.contains(event.target) || event.target.closest('a'))) {
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && expanded()) {
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  // Menu order differs from document order. Measure the visible pane, including nested chapters.
  function initMangoScroll() {
    const menu = $('#mango-menu');
    const pane = $('[data-view="openclaw-demo"]');
    const bar = $('.workspace-bar');
    const links = [...menu.querySelectorAll('a[href^="#"]')];
    const sections = links.map(link => ({
      link, target: document.getElementById(link.hash.slice(1)),
    })).filter(item => item.target);
    const inventory = document.getElementById('mango-inventory');
    const documents = links.find(link => link.hash === '#mango-requirements');
    if (inventory && documents) sections.push({ link: documents, target: inventory });
    let scheduled = false;
    function sync() {
      scheduled = false;
      if (pane.hidden || menu.hidden) return;
      const line = Math.max(bar.getBoundingClientRect().bottom + 24,
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 44 || 0);
      const bottom = window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      let active = links[0], nearest = -Infinity;
      for (const { link, target } of sections) {
        const rect = target.getBoundingClientRect();
        if (!rect.height || (target.id === 'mango-versions' && rect.bottom <= line)) continue;
        if (rect.top > nearest && (rect.top <= line || bottom)) {
          nearest = rect.top;
          active = link;
        }
      }
      if (!active || active.hasAttribute('aria-current')) return;
      for (const link of links) link.removeAttribute('aria-current');
      active.setAttribute('aria-current', 'location');
    }
    function schedule() {
      if (scheduled || pane.hidden) return;
      scheduled = true;
      requestAnimationFrame(sync);
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    pane.addEventListener('toggle', schedule, true);
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(schedule);
      observer.observe(pane);
      for (const { target } of sections) observer.observe(target);
    }
  }

  function showWorkspace() {
    const target = document.getElementById(window.location.hash.slice(1));
    const view = target?.closest('[data-view]')?.dataset.view || 'monitor';
    document.querySelectorAll('[data-view]').forEach((pane) => {
      pane.hidden = pane.dataset.view !== view;
    });
    document.querySelector('.query-bar').hidden = !['monitor', 'evaluation'].includes(view);
    const mango = view === 'openclaw-demo';
    const log = view === 'iterations';
    $('#directory-toggle').hidden = log;
    $('#directory-toggle').setAttribute('aria-expanded', 'false');
    $('#project-directory').hidden = log;
    $('#chatbot-menu').hidden = mango || log;
    $('#mango-menu').hidden = !mango;
    const project = mango ? '#openclaw-demo' : '#monitor';
    const section = mango
      ? (target.id === view ? 'mango-services' : target.closest('#mango-requirements, #mango-versions, #mango-inventory, #mango-services, #mango-architecture, #mango-harness, #mango-auto-test')?.id || 'demo-title')
      : view;
    const activeSection = section === 'mango-inventory' &&
      document.getElementById('mango-requirements') ? 'mango-requirements' : section;
    let title = '站点更新日志';
    document.querySelectorAll('.workspace-nav a').forEach((link) => {
      if (!log && link.hash === project) {
        link.setAttribute('aria-current', 'page');
        title = link.textContent;
      } else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('.project-menu a').forEach((link) => {
      if (link.hash === '#' + activeSection) {
        link.setAttribute('aria-current', 'location');
        title = link.textContent + ' · ' + title;
      } else link.removeAttribute('aria-current');
    });
    document.title = title + ' · OAS 联调工作台';
    $('#back-top').href = '#' + view;
    const chapter = target?.closest('details');
    if (chapter) chapter.open = true;
    // Restore chart dimensions after showing a previously hidden workspace.
    window.dispatchEvent(new Event('resize'));
    const destination = !target || (target.id === view && !log) ? $('#top') : target;
    destination.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function initCharts() {
    if (!window.echarts || !document.querySelector('#status-chart')) return;
    const textColor = '#9db0c1';
    const splitColor = '#2c3d4c';
    const axisColor = '#3d5263';

    const counts = countByStatus(data.checklist);
    const order = ['passed', 'partial', 'blocked', 'untested'];
    const statusChart = window.echarts.init($('#status-chart'), null, { renderer: 'canvas' });
    statusChart.setOption({
      animationDuration: 500,
      grid: { left: 0, right: 0, top: 18, bottom: 8, containLabel: false },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#23243b',
        borderColor: splitColor,
        textStyle: { color: '#eaf2f8' },
        formatter: (params) => {
          const item = params[0];
          return `${statusLabel(item.seriesName)}：${item.value} 项`;
        },
      },
      xAxis: { type: 'value', max: data.checklist.length, show: false },
      yAxis: { type: 'category', show: false, data: ['建设项'] },
      series: order.map((key) => ({
        name: key,
        type: 'bar',
        stack: 'total',
        barWidth: 34,
        data: [counts[key] || 0],
        itemStyle: { color: chartColors[key], borderRadius: 4 },
        label: {
          show: (counts[key] || 0) > 0,
          color: '#fff',
          fontWeight: 700,
          fontSize: 12,
          formatter: (params) => (params.value > 0 ? params.value : ''),
        },
        emphasis: { focus: 'series' },
      })),
    });
    charts.push(statusChart);

    const eventsByDate = new Map();
    for (const event of data.timeline) {
      if (!eventsByDate.has(event.date)) eventsByDate.set(event.date, []);
      eventsByDate.get(event.date).push(event.title);
    }
    const dates = [...eventsByDate.keys()];
    const values = dates.map((date) => eventsByDate.get(date).length);
    const timelineChart = window.echarts.init($('#timeline-chart'), null, { renderer: 'canvas' });
    timelineChart.setOption({
      animationDuration: 500,
      grid: { left: 34, right: 12, top: 14, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#23243b',
        borderColor: splitColor,
        textStyle: { color: '#eaf2f8' },
        formatter: (params) => {
          const item = params[0];
          const date = dates[item.dataIndex];
          return [date, ...eventsByDate.get(date)].map(esc).join('<br>');
        },
      },
      xAxis: {
        type: 'category',
        data: dates.map((date) => date.slice(5)),
        axisLine: { lineStyle: { color: axisColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10, showMaxLabel: true },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: splitColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          data: values,
          barWidth: 22,
          itemStyle: { color: '#ab9aff', borderRadius: [4, 4, 0, 0] },
          label: { show: true, position: 'top', color: textColor, fontSize: 10 },
        },
      ],
    });
    charts.push(timelineChart);

    window.addEventListener('resize', () => {
      charts.forEach((chart) => chart.resize());
    });
  }

  function renderAll() {
    renderHero();
    renderKpis();
    renderSummary();
    renderRisks();
    renderChecklist();
    renderServices();
    renderVersions();
    renderTimeline();
    recordDashboardVisit();
    renderTests();
    renderChapters();
    initCharts();
    initDirectory();
    initMangoScroll();
    // A repeated fragment click does not emit hashchange.
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest('a[href^="#"]');
      if (link && link.hash === window.location.hash) {
        event.preventDefault();
        showWorkspace();
      }
    });
    showWorkspace();
  }

  async function recordDashboardVisit() {
    const footer = document.querySelector('#daily-visits');
    if (!footer) return;
    try {
      const response = await fetch('/api/visit', { method: 'POST' });
      if (!response.ok) return;
      const { pv, uv } = await response.json();
      footer.textContent = `累计浏览量（PV）${pv} · 独立访客（UV）${uv} · 旧版 UV 跨日可能重复`;
      footer.hidden = false;
    } catch {
      // Keep the dashboard usable when analytics is unavailable.
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderAll);
  } else {
    renderAll();
  }
  window.addEventListener('hashchange', showWorkspace);
})();

document.querySelectorAll('[data-flow]').forEach(button => {
  button.addEventListener('click', () => {
    const figure = button.closest('figure')
    const mode = button.dataset.flow
    figure.querySelectorAll('[data-flow]').forEach(b => b.setAttribute('aria-pressed', String(b === button)))
    figure.querySelectorAll('[data-lane]').forEach(group => {
      const lanes = group.dataset.lane
      const active = !lanes || lanes.split(' ').includes(mode)
      group.classList.toggle('dim', mode !== 'all' && !active)
      group.classList.toggle('lit', mode !== 'all' && active)
    })
  })
})
