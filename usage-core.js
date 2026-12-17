// 共用工具：日期区间计算、用时汇总与图表渲染
// 供 background.js / content.js / popup.html / usage.html 共用
(function (root) {
    'use strict';

    // 统计维度顺序：日、周、年、月
    const PERIODS = ['day', 'week', 'year', 'month'];
    const CHART_TYPES = ['column', 'pie', 'line'];
    const CHART_TYPE_LABELS = {
        column: '柱形图',
        pie: '饼图',
        line: '折线图'
    };
    const DEFAULT_CHART_TYPES = ['column'];
    const PIE_COLORS = [
        '#007acc', '#28a745', '#ffc107', '#fd7e14', '#6f42c1', '#e83e8c',
        '#17a2b8', '#dc3545', '#20c997', '#6610f2', '#fd7e14', '#343a40'
    ];
    // 「监视所有网页」模式下的统计键前缀，按网站域名存储，与列表规则的键互不干扰
    const ALL_SITE_PREFIX = 'all-site::';

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function dateKey(date) {
        const d = date instanceof Date ? date : new Date(date);
        return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }

    function parseDateKey(key) {
        const parts = String(key).split('-').map(Number);
        return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
    }

    function shiftDateKey(key, days) {
        const d = parseDateKey(key);
        d.setDate(d.getDate() + days);
        return dateKey(d);
    }

    // 以周一为一周起点
    function weekStartKey(key) {
        const d = parseDateKey(key);
        const day = d.getDay(); // 0 周日 ... 6 周六
        const diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        return dateKey(d);
    }

    function formatDateLabel(key) {
        const d = parseDateKey(key);
        return `${d.getMonth() + 1}月${d.getDate()}日`;
    }

    function getPeriodRange(period, now, options) {
        const opts = options || {};
        const nowDate = now instanceof Date ? now : (now ? new Date(now) : new Date());
        const todayKey = dateKey(nowDate);
        const p = PERIODS.indexOf(period) >= 0 ? period : 'week';

        if (p === 'day') {
            return {
                period: 'day',
                startKey: todayKey,
                endKey: todayKey,
                label: `今日（${formatDateLabel(todayKey)}）`
            };
        }

        if (p === 'week') {
            const currentWeekStart = weekStartKey(todayKey);
            const startKey = opts.weekStart ? weekStartKey(opts.weekStart) : currentWeekStart;
            const endKey = shiftDateKey(startKey, 6);
            let prefix = '';
            if (startKey === currentWeekStart) prefix = '本周';
            else if (startKey === shiftDateKey(currentWeekStart, -7)) prefix = '上周';
            const rangeText = `${formatDateLabel(startKey)} - ${formatDateLabel(endKey)}`;
            return {
                period: 'week',
                startKey,
                endKey,
                label: prefix ? `${prefix}（${rangeText}）` : rangeText
            };
        }

        if (p === 'year') {
            const y = nowDate.getFullYear();
            return {
                period: 'year',
                startKey: `${y}-01-01`,
                endKey: `${y}-12-31`,
                label: `${y}年`
            };
        }

        const y = nowDate.getFullYear();
        const m = nowDate.getMonth() + 1;
        const startKey = `${y}-${pad2(m)}-01`;
        const lastDay = new Date(y, m, 0).getDate();
        const endKey = `${y}-${pad2(m)}-${pad2(lastDay)}`;
        return {
            period: 'month',
            startKey,
            endKey,
            label: `${y}年${m}月`
        };
    }

    function sumDaily(daily, startKey, endKey) {
        if (!daily || typeof daily !== 'object') return 0;
        let total = 0;
        const keys = Object.keys(daily);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            if (k >= startKey && k <= endKey) {
                const v = daily[k];
                if (typeof v === 'number' && isFinite(v) && v > 0) total += v;
            }
        }
        return total;
    }

    // 汇总各规则在区间内的用时，按用时从高到低排序（同用时保持列表顺序）
    function buildUsageSummary(rules, stats, range) {
        const list = Array.isArray(rules) ? rules : [];
        const usage = stats && typeof stats === 'object' ? stats : {};
        const startKey = range.startKey;
        const endKey = range.endKey;
        return list
            .filter(rule => rule && typeof rule.url === 'string')
            .map((rule, index) => ({
                url: rule.url,
                ms: sumDaily(usage[rule.url], startKey, endKey),
                index
            }))
            .sort((a, b) => (b.ms - a.ms) || (a.index - b.index))
            .map(item => ({ url: item.url, ms: item.ms }));
    }

    // 按监视范围汇总：
    //   list：仅列表规则，保留 0 用时的规则
    //   all ：列表规则中有用时的历史记录 + 「所有网页」模式产生的站点键（去掉前缀展示），只展示周期内有记录的项
    function buildScopedUsageSummary(scope, rules, stats, range) {
        if (scope !== 'all') {
            return buildUsageSummary(rules, stats, range);
        }
        const usage = stats && typeof stats === 'object' ? stats : {};
        const startKey = range.startKey;
        const endKey = range.endKey;
        const itemMap = new Map();
        const items = [];
        const addItem = (url, ms) => {
            if (!url || !(ms > 0)) return;
            if (itemMap.has(url)) {
                itemMap.get(url).ms += ms;
                return;
            }
            const item = { url, ms };
            itemMap.set(url, item);
            items.push(item);
        };

        // 保留切换到「所有网页」前记录在列表规则键下的历史用时
        buildUsageSummary(rules, usage, range).forEach(item => addItem(item.url, item.ms));

        Object.keys(usage).forEach(key => {
            if (!key.startsWith(ALL_SITE_PREFIX)) return;
            const ms = sumDaily(usage[key], startKey, endKey);
            addItem(key.slice(ALL_SITE_PREFIX.length), ms);
        });
        items.sort((a, b) => (b.ms - a.ms) || a.url.localeCompare(b.url));
        return items;
    }

    // 汇总区间内的拦截次数：{ total, items: [{ url, count }] }，按次数从高到低排序
    function buildBlockSummary(blockStats, range) {
        const stats = blockStats && typeof blockStats === 'object' ? blockStats : {};
        const startKey = range && range.startKey;
        const endKey = range && range.endKey;
        let total = 0;
        const items = [];
        Object.keys(stats).forEach(url => {
            const count = sumDaily(stats[url], startKey, endKey);
            if (count > 0) {
                total += count;
                items.push({ url, count });
            }
        });
        items.sort((a, b) => (b.count - a.count) || a.url.localeCompare(b.url));
        return { total, items };
    }

    function formatDuration(ms) {
        const value = typeof ms === 'number' && isFinite(ms) && ms > 0 ? ms : 0;
        const totalSec = Math.floor(value / 1000);
        if (totalSec < 60) return `${totalSec} 秒`;
        const totalMin = Math.floor(totalSec / 60);
        if (totalMin < 60) {
            const sec = totalSec % 60;
            return sec ? `${totalMin} 分 ${sec} 秒` : `${totalMin} 分钟`;
        }
        const hours = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        return mins ? `${hours} 小时 ${mins} 分` : `${hours} 小时`;
    }

    // 图表标注用的紧凑格式
    function formatDurationCompact(ms) {
        const value = typeof ms === 'number' && isFinite(ms) && ms > 0 ? ms : 0;
        const totalSec = Math.floor(value / 1000);
        if (totalSec < 60) return `${totalSec}秒`;
        const totalMin = Math.floor(totalSec / 60);
        if (totalMin < 60) {
            const sec = totalSec % 60;
            return sec ? `${totalMin}分${sec}秒` : `${totalMin}分`;
        }
        const hours = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        return mins ? `${hours}时${mins}分` : `${hours}时`;
    }

    function normalizeChartTypes(types) {
        if (!Array.isArray(types)) {
            if (typeof types === 'string') types = [types];
            else return DEFAULT_CHART_TYPES.slice();
        }
        const result = [];
        CHART_TYPES.forEach(type => {
            if (types.indexOf(type) >= 0) result.push(type);
        });
        return result.length ? result : DEFAULT_CHART_TYPES.slice();
    }

    function truncateText(text, maxLength) {
        const str = String(text == null ? '' : text);
        if (str.length <= maxLength) return str;
        return str.slice(0, Math.max(1, maxLength - 1)) + '…';
    }

    // ==================== 趋势数据（折线图） ====================

    const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    // 根据统计周期生成时间桶：
    //   day   -> 当天 24 小时
    //   week  -> 7 天（周一至周日）
    //   month -> 当月每天
    //   year  -> 12 个月
    function buildTrendBuckets(range) {
        const period = range.period || 'week';
        const buckets = [];
        if (period === 'day') {
            for (let h = 0; h < 24; h++) {
                const endHour = h + 1;
                buckets.push({
                    label: `${h}时`,
                    tooltip: `${formatDateLabel(range.startKey)} ${pad2(h)}:00-${pad2(endHour)}:00`,
                    hour: h
                });
            }
            return buckets;
        }
        if (period === 'week') {
            for (let i = 0; i < 7; i++) {
                const key = shiftDateKey(range.startKey, i);
                const weekday = WEEKDAY_LABELS[parseDateKey(key).getDay()];
                buckets.push({
                    label: weekday,
                    tooltip: `${formatDateLabel(key)}（${weekday}）`,
                    dateKey: key
                });
            }
            return buckets;
        }
        if (period === 'month') {
            let key = range.startKey;
            let guard = 0;
            while (key <= range.endKey && guard < 62) {
                const d = parseDateKey(key);
                buckets.push({
                    label: `${d.getDate()}日`,
                    tooltip: `${d.getMonth() + 1}月${d.getDate()}日`,
                    dateKey: key
                });
                key = shiftDateKey(key, 1);
                guard++;
            }
            return buckets;
        }
        // year
        const year = parseInt(range.startKey.slice(0, 4), 10);
        for (let m = 1; m <= 12; m++) {
            buckets.push({
                label: `${m}月`,
                tooltip: `${year}年${m}月`,
                month: m
            });
        }
        return buckets;
    }

    // 构建某个时间范围内每个 URL 的趋势序列（折线图数据）
    // options: { scope, rules, stats, hourlyStats, range }
    function buildTrendData(options) {
        const opts = options || {};
        const scope = opts.scope === 'all' ? 'all' : 'list';
        const rules = Array.isArray(opts.rules) ? opts.rules : [];
        const stats = opts.stats && typeof opts.stats === 'object' ? opts.stats : {};
        const hourlyStats = opts.hourlyStats && typeof opts.hourlyStats === 'object' ? opts.hourlyStats : {};
        const range = opts.range || getPeriodRange('week', new Date());
        const period = range.period || 'week';
        const buckets = buildTrendBuckets(range);

        const specs = [];
        const seenKeys = new Set();
        const addSpec = (key, name) => {
            if (!key || seenKeys.has(key)) return;
            seenKeys.add(key);
            specs.push({ key, name });
        };
        // 列表规则的历史用时在两种范围内都保留
        rules.forEach(rule => {
            if (rule && typeof rule.url === 'string') {
                addSpec(rule.url, rule.url);
            }
        });
        if (scope === 'all') {
            Object.keys(stats).forEach(key => {
                if (key.startsWith(ALL_SITE_PREFIX)) {
                    addSpec(key, key.slice(ALL_SITE_PREFIX.length));
                }
            });
        }

        const yearPrefix = `${range.startKey.slice(0, 4)}-`;
        const series = [];
        specs.forEach(spec => {
            const dailyMap = stats[spec.key] || {};
            let values = [];
            if (period === 'day') {
                const hourMap = (hourlyStats[spec.key] && hourlyStats[spec.key][range.startKey]) || {};
                values = buckets.map(b => {
                    const v = hourMap[b.hour];
                    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
                });
            } else if (period === 'year') {
                const monthTotals = new Array(13).fill(0);
                Object.keys(dailyMap).forEach(dayKey => {
                    if (dayKey.indexOf(yearPrefix) !== 0) return;
                    const m = parseInt(dayKey.slice(5, 7), 10);
                    const v = dailyMap[dayKey];
                    if (m >= 1 && m <= 12 && typeof v === 'number' && isFinite(v) && v > 0) {
                        monthTotals[m] += v;
                    }
                });
                values = buckets.map(b => monthTotals[b.month] || 0);
            } else {
                values = buckets.map(b => {
                    const v = dailyMap[b.dateKey];
                    return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0;
                });
            }
            const totalMs = values.reduce((sum, v) => sum + v, 0);
            if (totalMs <= 0) return; // 趋势图只展示周期内有用时的 URL
            series.push({
                key: spec.key,
                name: spec.name,
                values,
                totalMs
            });
        });

        series.sort((a, b) => (b.totalMs - a.totalMs) || a.name.localeCompare(b.name));
        series.forEach((s, index) => {
            s.color = PIE_COLORS[index % PIE_COLORS.length];
        });

        return {
            period,
            buckets: buckets.map(b => ({ label: b.label, tooltip: b.tooltip })),
            series
        };
    }

    const CHART_STYLE_ID = 'usage-core-chart-styles';

    function ensureChartStyles(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d || !d.head || d.getElementById(CHART_STYLE_ID)) return;
        const style = d.createElement('style');
        style.id = CHART_STYLE_ID;
        style.textContent = `
            .uc-chart-set { display: flex; flex-direction: column; gap: 18px; }
            .uc-chart-section { display: flex; flex-direction: column; }
            .uc-chart-section-title {
                display: flex; align-items: center; gap: 6px;
                font-size: 12px; font-weight: 600; color: #495057; margin-bottom: 8px;
            }
            .uc-chart-section-title::before {
                content: ''; width: 3px; height: 12px; border-radius: 2px; background: #007acc; flex-shrink: 0;
            }
            .uc-chart-body { width: 100%; }
            .uc-empty { text-align: center; padding: 26px 8px; color: #6c757d; font-size: 13px; }
            .uc-empty-inline { text-align: center; padding: 20px 8px; color: #6c757d; font-size: 12px; }

            /* 柱形图 */
            .uc-column-scroll { width: 100%; overflow-x: auto; scrollbar-width: none; }
            .uc-column-scroll::-webkit-scrollbar { display: none; }
            .uc-columns { display: flex; align-items: flex-end; gap: 10px; padding: 4px 4px 0; min-width: min-content; }
            .uc-col { flex: 1 0 52px; min-width: 52px; max-width: 96px; display: flex; flex-direction: column; align-items: center; }
            .uc-col-value { font-size: 10px; color: #495057; margin-bottom: 4px; white-space: nowrap; }
            .uc-col-bar-area { width: 100%; height: 130px; display: flex; align-items: flex-end; justify-content: center; }
            .uc-col-bar {
                width: 60%; max-width: 38px; min-width: 12px;
                border-radius: 6px 6px 2px 2px;
                background: linear-gradient(180deg, #007acc, #2f9fe0);
                transition: height 0.25s ease;
            }
            .uc-col-label {
                width: 100%; margin-top: 6px; font-size: 10px; color: #6c757d; text-align: center;
                white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }

            /* 饼图 */
            .uc-pie-wrap { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
            .uc-pie-svg { width: 140px; height: 140px; flex-shrink: 0; }
            .uc-pie-legend {
                flex: 1; min-width: 140px; max-height: 170px; overflow-y: auto;
                display: flex; flex-direction: column; gap: 6px; padding-right: 2px;
                scrollbar-width: none;
            }
            .uc-pie-legend::-webkit-scrollbar { display: none; }
            .uc-pie-legend-row { display: flex; align-items: center; gap: 6px; font-size: 11px; }
            .uc-pie-dot { width: 9px; height: 9px; border-radius: 2px; flex-shrink: 0; }
            .uc-pie-legend-url { color: #2c3e50; font-weight: 600; word-break: break-all; flex: 1; line-height: 1.35; }
            .uc-pie-legend-val { color: #007acc; font-weight: 600; white-space: nowrap; flex-shrink: 0; }

            /* 折线图（趋势） */
            .uc-line-wrap { width: 100%; overflow-x: auto; scrollbar-width: none; }
            .uc-line-wrap::-webkit-scrollbar { display: none; }
            .uc-line-svg { width: 100%; height: auto; min-width: 280px; display: block; }
            .uc-line-legend {
                display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 8px;
                max-height: 96px; overflow-y: auto; scrollbar-width: none;
            }
            .uc-line-legend::-webkit-scrollbar { display: none; }
            .uc-line-legend-row { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; max-width: 100%; }
            .uc-line-legend-dot { width: 10px; height: 3px; border-radius: 2px; flex-shrink: 0; }
            .uc-line-legend-name { color: #2c3e50; font-weight: 600; word-break: break-all; line-height: 1.35; }
            .uc-line-legend-val { color: #007acc; font-weight: 600; white-space: nowrap; flex-shrink: 0; }
        `;
        d.head.appendChild(style);
    }

    function makeEl(doc, tag, className, text) {
        const el = doc.createElement(tag);
        if (className) el.className = className;
        if (text != null) el.textContent = text;
        return el;
    }

    // 柱形图：每个网址一根竖向柱子
    function renderColumnChart(doc, items) {
        const scroll = makeEl(doc, 'div', 'uc-column-scroll');
        const columns = makeEl(doc, 'div', 'uc-columns');
        let maxMs = 0;
        items.forEach(item => {
            if (item.ms > maxMs) maxMs = item.ms;
        });

        items.forEach(item => {
            const col = makeEl(doc, 'div', 'uc-col');
            col.title = `${item.url}：${formatDuration(item.ms)}`;

            const valueEl = makeEl(doc, 'div', 'uc-col-value', formatDurationCompact(item.ms));
            const barArea = makeEl(doc, 'div', 'uc-col-bar-area');
            const bar = makeEl(doc, 'div', 'uc-col-bar');
            const pct = maxMs > 0 ? (item.ms / maxMs) * 100 : 0;
            bar.style.height = pct > 0 ? Math.max(pct, 4).toFixed(2) + '%' : '0%';
            barArea.appendChild(bar);

            const labelEl = makeEl(doc, 'div', 'uc-col-label', item.url);

            col.appendChild(valueEl);
            col.appendChild(barArea);
            col.appendChild(labelEl);
            columns.appendChild(col);
        });

        scroll.appendChild(columns);
        return scroll;
    }

    // 饼图：各网址用时占比 + 图例
    function renderPieChart(doc, items) {
        const positive = items.filter(item => item.ms > 0);
        if (positive.length === 0) {
            return makeEl(doc, 'div', 'uc-empty-inline', '所选周期内暂无使用时长');
        }

        const totalMs = positive.reduce((sum, item) => sum + item.ms, 0);
        const wrap = makeEl(doc, 'div', 'uc-pie-wrap');
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = doc.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 200 200');
        svg.setAttribute('class', 'uc-pie-svg');

        if (positive.length === 1) {
            const circle = doc.createElementNS(svgNS, 'circle');
            circle.setAttribute('cx', '100');
            circle.setAttribute('cy', '100');
            circle.setAttribute('r', '96');
            circle.setAttribute('fill', PIE_COLORS[0]);
            const title = doc.createElementNS(svgNS, 'title');
            title.textContent = `${positive[0].url}：${formatDuration(positive[0].ms)}`;
            circle.appendChild(title);
            svg.appendChild(circle);
        } else {
            let startAngle = -Math.PI / 2;
            const cx = 100;
            const cy = 100;
            const r = 96;
            positive.forEach((item, index) => {
                const color = PIE_COLORS[index % PIE_COLORS.length];
                const fraction = item.ms / totalMs;
                const endAngle = startAngle + fraction * Math.PI * 2;
                const x1 = cx + r * Math.cos(startAngle);
                const y1 = cy + r * Math.sin(startAngle);
                const x2 = cx + r * Math.cos(endAngle);
                const y2 = cy + r * Math.sin(endAngle);
                const largeArc = (endAngle - startAngle) > Math.PI ? 1 : 0;

                const path = doc.createElementNS(svgNS, 'path');
                path.setAttribute(
                    'd',
                    `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
                );
                path.setAttribute('fill', color);
                path.setAttribute('stroke', '#ffffff');
                path.setAttribute('stroke-width', '1.5');

                const title = doc.createElementNS(svgNS, 'title');
                title.textContent = `${item.url}：${formatDuration(item.ms)}`;
                path.appendChild(title);
                svg.appendChild(path);

                startAngle = endAngle;
            });
        }
        wrap.appendChild(svg);

        const legend = makeEl(doc, 'div', 'uc-pie-legend');
        positive.forEach((item, index) => {
            const color = PIE_COLORS[index % PIE_COLORS.length];
            const row = makeEl(doc, 'div', 'uc-pie-legend-row');
            const dot = makeEl(doc, 'span', 'uc-pie-dot');
            dot.style.backgroundColor = color;
            const urlEl = makeEl(doc, 'span', 'uc-pie-legend-url', item.url);
            const pctValue = (item.ms / totalMs) * 100;
            const pctText = pctValue >= 10 ? pctValue.toFixed(0) : pctValue.toFixed(1);
            const valEl = makeEl(doc, 'span', 'uc-pie-legend-val', `${formatDurationCompact(item.ms)} · ${pctText}%`);
            row.appendChild(dot);
            row.appendChild(urlEl);
            row.appendChild(valEl);
            legend.appendChild(row);
        });
        wrap.appendChild(legend);

        return wrap;
    }

    // 折线图（趋势）：横轴为时间桶，每个 URL 一条折线展示其用时变化趋势
    function renderLineChart(doc, trend) {
        const wrap = makeEl(doc, 'div', 'uc-line-chart');
        const series = trend && Array.isArray(trend.series) ? trend.series : [];
        const buckets = trend && Array.isArray(trend.buckets) ? trend.buckets : [];
        if (series.length === 0 || buckets.length === 0) {
            wrap.appendChild(makeEl(doc, 'div', 'uc-empty-inline', '所选周期内暂无使用趋势'));
            return wrap;
        }

        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = doc.createElementNS(svgNS, 'svg');
        const width = 420;
        const height = 200;
        const left = 46;
        const right = 14;
        const top = 22;
        const bottom = 38;
        const plotW = width - left - right;
        const plotH = height - top - bottom;
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.setAttribute('class', 'uc-line-svg');

        let maxMs = 0;
        series.forEach(s => {
            s.values.forEach(v => {
                if (v > maxMs) maxMs = v;
            });
        });
        if (maxMs <= 0) maxMs = 1;

        // 背景网格与纵轴刻度
        for (let i = 0; i <= 2; i++) {
            const ratio = i / 2;
            const y = top + plotH * (1 - ratio);
            const gridLine = doc.createElementNS(svgNS, 'line');
            gridLine.setAttribute('x1', left);
            gridLine.setAttribute('x2', width - right);
            gridLine.setAttribute('y1', y.toFixed(2));
            gridLine.setAttribute('y2', y.toFixed(2));
            gridLine.setAttribute('stroke', '#e9ecef');
            gridLine.setAttribute('stroke-width', '1');
            svg.appendChild(gridLine);

            const yLabel = doc.createElementNS(svgNS, 'text');
            yLabel.setAttribute('x', left - 6);
            yLabel.setAttribute('y', (y + 3).toFixed(2));
            yLabel.setAttribute('text-anchor', 'end');
            yLabel.setAttribute('font-size', '9');
            yLabel.setAttribute('fill', '#6c757d');
            yLabel.textContent = formatDurationCompact(maxMs * ratio);
            svg.appendChild(yLabel);
        }

        const n = buckets.length;
        const xStep = n > 1 ? plotW / (n - 1) : 0;
        const xFor = index => (n > 1 ? left + index * xStep : left + plotW / 2);

        // 横轴时间标签（按间隔抽样，避免拥挤）
        const labelStride = Math.max(1, Math.ceil(n / 12));
        let lastLabeledIndex = -999;
        for (let i = 0; i < n; i++) {
            if (i % labelStride !== 0 && i !== n - 1) continue;
            if (i === n - 1 && i - lastLabeledIndex < Math.ceil(labelStride / 2)) continue;
            const x = xFor(i);
            const xLabel = doc.createElementNS(svgNS, 'text');
            xLabel.setAttribute('x', x.toFixed(2));
            xLabel.setAttribute('y', (top + plotH + 17).toFixed(2));
            xLabel.setAttribute('text-anchor', 'middle');
            xLabel.setAttribute('font-size', '9');
            xLabel.setAttribute('fill', '#6c757d');
            xLabel.textContent = buckets[i].label;
            const xTitle = doc.createElementNS(svgNS, 'title');
            xTitle.textContent = buckets[i].tooltip;
            xLabel.appendChild(xTitle);
            svg.appendChild(xLabel);
            lastLabeledIndex = i;
        }

        // 每个 URL 一条趋势折线
        series.forEach(s => {
            const points = s.values.map((value, index) => ({
                x: xFor(index),
                y: top + plotH * (1 - (maxMs > 0 ? value / maxMs : 0)),
                value
            }));

            const polyline = doc.createElementNS(svgNS, 'polyline');
            polyline.setAttribute('points', points.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
            polyline.setAttribute('fill', 'none');
            polyline.setAttribute('stroke', s.color);
            polyline.setAttribute('stroke-width', '2');
            polyline.setAttribute('stroke-linejoin', 'round');
            polyline.setAttribute('stroke-linecap', 'round');
            svg.appendChild(polyline);

            points.forEach((p, index) => {
                const circle = doc.createElementNS(svgNS, 'circle');
                circle.setAttribute('cx', p.x.toFixed(2));
                circle.setAttribute('cy', p.y.toFixed(2));
                circle.setAttribute('r', n > 16 ? '2' : '2.8');
                circle.setAttribute('fill', '#ffffff');
                circle.setAttribute('stroke', s.color);
                circle.setAttribute('stroke-width', '1.6');
                const pointTitle = doc.createElementNS(svgNS, 'title');
                pointTitle.textContent =
                    `${s.name} · ${buckets[index].tooltip}：${formatDuration(p.value)}`;
                circle.appendChild(pointTitle);
                svg.appendChild(circle);

                // 单条折线且时间点不多时，在点上方标注数值
                if (series.length === 1 && n <= 12) {
                    const valueText = doc.createElementNS(svgNS, 'text');
                    valueText.setAttribute('x', p.x.toFixed(2));
                    valueText.setAttribute('y', Math.max(10, p.y - 6).toFixed(2));
                    valueText.setAttribute('text-anchor', 'middle');
                    valueText.setAttribute('font-size', '8');
                    valueText.setAttribute('font-weight', '600');
                    valueText.setAttribute('fill', s.color);
                    valueText.textContent = formatDurationCompact(p.value);
                    svg.appendChild(valueText);
                }
            });
        });

        wrap.appendChild(svg);

        // 图例
        const legend = makeEl(doc, 'div', 'uc-line-legend');
        series.forEach(s => {
            const row = makeEl(doc, 'div', 'uc-line-legend-row');
            const dot = makeEl(doc, 'span', 'uc-line-legend-dot');
            dot.style.backgroundColor = s.color;
            const nameEl = makeEl(doc, 'span', 'uc-line-legend-name', s.name);
            const valEl = makeEl(doc, 'span', 'uc-line-legend-val', formatDuration(s.totalMs));
            row.appendChild(dot);
            row.appendChild(nameEl);
            row.appendChild(valEl);
            legend.appendChild(row);
        });
        wrap.appendChild(legend);

        return wrap;
    }

    // 多选渲染：按 chartTypes 依次渲染柱形图 / 饼图 / 折线图
    // 支持两种入参：
    //   1) { rules, stats, hourlyStats, range, chartTypes, scope }
    //   2) { items: [{ url, ms }], trend, chartTypes }
    function renderCharts(container, options) {
        const opts = options || {};
        if (!container) return [];
        const doc = container.ownerDocument;
        ensureChartStyles(doc);

        const itemsMode = Array.isArray(opts.items);
        const scope = opts.scope === 'all' ? 'all' : 'list';
        let summary;
        if (itemsMode) {
            summary = opts.items
                .filter(item => item && typeof item.url === 'string')
                .map(item => ({ url: item.url, ms: typeof item.ms === 'number' && item.ms > 0 ? item.ms : 0 }));
        } else if (scope === 'all') {
            summary = buildScopedUsageSummary('all', opts.rules, opts.stats, opts.range);
        } else {
            summary = buildUsageSummary(opts.rules, opts.stats, opts.range);
        }

        while (container.firstChild) container.removeChild(container.firstChild);

        if (summary.length === 0) {
            let emptyText = '暂无规则，添加阻止规则后即可统计用时';
            if (itemsMode) emptyText = '暂无使用记录';
            else if (scope === 'all') emptyText = '所选周期内暂无监视记录';
            container.appendChild(makeEl(doc, 'div', 'uc-empty', emptyText));
            return summary;
        }

        let trendData = null;
        if (opts.trend && Array.isArray(opts.trend.buckets) && Array.isArray(opts.trend.series)) {
            trendData = opts.trend;
        } else if (!itemsMode && opts.range) {
            trendData = buildTrendData({
                scope,
                rules: opts.rules,
                stats: opts.stats,
                hourlyStats: opts.hourlyStats,
                range: opts.range
            });
        }

        const types = normalizeChartTypes(opts.chartTypes);
        const set = makeEl(doc, 'div', 'uc-chart-set');
        types.forEach(type => {
            const section = makeEl(doc, 'div', 'uc-chart-section');
            const titleText = type === 'line' ? `${CHART_TYPE_LABELS[type]}（使用趋势）` : CHART_TYPE_LABELS[type];
            const title = makeEl(doc, 'div', 'uc-chart-section-title', titleText);
            const body = makeEl(doc, 'div', 'uc-chart-body');
            if (type === 'pie') {
                body.appendChild(renderPieChart(doc, summary));
            } else if (type === 'line') {
                if (trendData && trendData.series && trendData.series.length > 0) {
                    body.appendChild(renderLineChart(doc, trendData));
                } else {
                    body.appendChild(makeEl(doc, 'div', 'uc-empty-inline', '所选周期内暂无使用趋势'));
                }
            } else {
                body.appendChild(renderColumnChart(doc, summary));
            }
            section.appendChild(title);
            section.appendChild(body);
            set.appendChild(section);
        });
        container.appendChild(set);
        return summary;
    }

    root.UsageCore = {
        PERIODS,
        CHART_TYPES,
        CHART_TYPE_LABELS,
        DEFAULT_CHART_TYPES,
        ALL_SITE_PREFIX,
        dateKey,
        parseDateKey,
        shiftDateKey,
        weekStartKey,
        formatDateLabel,
        getPeriodRange,
        sumDaily,
        buildUsageSummary,
        buildScopedUsageSummary,
        buildBlockSummary,
        buildTrendBuckets,
        buildTrendData,
        formatDuration,
        formatDurationCompact,
        normalizeChartTypes,
        truncateText,
        renderCharts,
        renderUsageChart: renderCharts
    };
})(typeof globalThis !== 'undefined' ? globalThis : self);
