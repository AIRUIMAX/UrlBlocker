(function () {
    'use strict';

    const VALID_PERIODS = ['day', 'week', 'year', 'month'];
    const DEFAULT_BACKGROUND_COLOR = '#f8f9fa';
    const params = new URLSearchParams(location.search);

    let period = VALID_PERIODS.indexOf(params.get('period')) >= 0 ? params.get('period') : 'week';
    let reportWeekStart = null;
    const weekParam = params.get('week');
    if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) {
        reportWeekStart = UsageCore.weekStartKey(weekParam);
    }
    let chartTypes = ['column'];
    let monitorScope = 'list';

    function normalizeRule(item) {
        if (item && typeof item.redirectUrl === 'string' && !Array.isArray(item.redirectUrls)) {
            item.redirectUrls = [item.redirectUrl];
        }
        if (!item.redirectUrls) item.redirectUrls = [];
        return item;
    }

    function normalizeHexColor(value) {
        if (typeof value !== 'string') return null;
        const match = value.trim().match(/^#?([0-9a-fA-F]{6})$/);
        return match ? '#' + match[1].toLowerCase() : null;
    }

    function applyBackgroundColor(color) {
        const hex = normalizeHexColor(color) || DEFAULT_BACKGROUND_COLOR;
        document.body.style.backgroundColor = hex;
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        document.body.classList.toggle('dark-bg', luminance < 140);
    }

    function updateTabs() {
        document.querySelectorAll('.usage-tab').forEach(tab => {
            tab.classList.toggle('active', tab.getAttribute('data-period') === period);
        });
    }

    function syncChartTypeInputs() {
        document.querySelectorAll('.chart-type-checkbox').forEach(cb => {
            cb.checked = chartTypes.indexOf(cb.value) >= 0;
        });
    }

    function getSelectedChartTypes() {
        const selected = [];
        UsageCore.CHART_TYPES.forEach(type => {
            const cb = document.querySelector(`.chart-type-checkbox[value="${type}"]`);
            if (cb && cb.checked) selected.push(type);
        });
        return selected;
    }

    function render() {
        updateTabs();
        syncChartTypeInputs();
        chrome.storage.local.get(['urlBlockingRules', 'usageStats', 'usageHourly', 'blockStats', 'usageChartTypes', 'backgroundColor', 'monitorScope'], function (result) {
            if (result.backgroundColor) {
                applyBackgroundColor(result.backgroundColor);
            }
            monitorScope = result.monitorScope === 'all' ? 'all' : 'list';
            chartTypes = UsageCore.normalizeChartTypes(result.usageChartTypes);
            syncChartTypeInputs();

            const rules = (result.urlBlockingRules || []).map(normalizeRule);
            const stats = result.usageStats || {};
            const hourlyStats = result.usageHourly || {};
            const options = {};
            if (period === 'week' && reportWeekStart) {
                options.weekStart = reportWeekStart;
            }
            const range = UsageCore.getPeriodRange(period, new Date(), options);
            const summary = UsageCore.renderCharts(document.getElementById('usageChart'), {
                rules,
                stats,
                hourlyStats,
                range,
                chartTypes,
                scope: monitorScope
            });
            const totalMs = summary.reduce((sum, item) => sum + item.ms, 0);
            document.getElementById('usageRangeLabel').textContent =
                `${range.label} · 合计 ${UsageCore.formatDuration(totalMs)}`;
            const blockEl = document.getElementById('blockSummary');
            if (blockEl) {
                const blockSummary = UsageCore.buildBlockSummary(result.blockStats || {}, range);
                if (blockSummary.total > 0) {
                    const top = blockSummary.items[0];
                    blockEl.textContent = `🛡 ${range.label} 共拦截 ${blockSummary.total} 次` +
                        (top ? ` · 拦截最多：${top.url}（${top.count} 次）` : '');
                } else {
                    blockEl.textContent = `🛡 ${range.label} 暂无拦截记录`;
                }
            }
        });
    }

    document.addEventListener('DOMContentLoaded', function () {
        document.querySelectorAll('.usage-tab').forEach(tab => {
            tab.addEventListener('click', function () {
                period = this.getAttribute('data-period');
                render();
            });
        });

        document.querySelectorAll('.chart-type-checkbox').forEach(cb => {
            cb.addEventListener('change', function () {
                let selected = getSelectedChartTypes();
                if (selected.length === 0) {
                    this.checked = true;
                    selected = [this.value];
                }
                chartTypes = UsageCore.normalizeChartTypes(selected);
                syncChartTypeInputs();
                chrome.storage.local.set({ usageChartTypes: chartTypes }, function () {
                    render();
                });
            });
        });

        chrome.storage.onChanged.addListener(function (changes, areaName) {
            if (areaName !== 'local') return;
            if (changes.usageStats || changes.usageHourly || changes.blockStats || changes.urlBlockingRules || changes.usageChartTypes || changes.backgroundColor || changes.monitorScope) {
                render();
            }
        });

        render();
    });
})();
