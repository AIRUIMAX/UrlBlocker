// 内容脚本：处理提醒弹窗、前台访问计时上报与周报推送提示

(function() {
    'use strict';

    // 避免重复注入
    if (window.__urlBlockerReminderInjected) {
        return;
    }
    window.__urlBlockerReminderInjected = true;

    let currentOverlay = null;

    function createReminderOverlay(data) {
        if (currentOverlay) {
            currentOverlay.remove();
        }

        const overlay = document.createElement('div');
        overlay.id = 'url-blocker-reminder-overlay';
        overlay.innerHTML = `
            <div class="url-blocker-reminder-mask"></div>
            <div class="url-blocker-reminder-card">
                <div class="reminder-icon">⏰</div>
                <h2>你已经使用了 ${data.intervalMinutes} 分钟</h2>
                <p>是否重新拦截该 URL？</p>
                <p class="reminder-url">${data.url}</p>
                <div class="reminder-actions">
                    <button id="url-blocker-reminder-block" class="reminder-btn reminder-btn-primary">是，重新拦截</button>
                    <button id="url-blocker-reminder-continue" class="reminder-btn reminder-btn-secondary">不，继续使用</button>
                </div>
            </div>
        `;

        const style = document.createElement('style');
        style.textContent = `
            #url-blocker-reminder-overlay {
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                z-index: 2147483647;
                display: flex;
                align-items: center;
                justify-content: center;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }
            .url-blocker-reminder-mask {
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0, 0, 0, 0.45);
                backdrop-filter: blur(4px);
            }
            .url-blocker-reminder-card {
                position: relative;
                background: white;
                border-radius: 16px;
                padding: 32px;
                width: 90%;
                max-width: 420px;
                box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                text-align: center;
                animation: urlBlockerReminderIn 0.25s ease-out;
            }
            @keyframes urlBlockerReminderIn {
                from { opacity: 0; transform: translateY(20px); }
                to { opacity: 1; transform: translateY(0); }
            }
            .reminder-icon {
                font-size: 48px;
                margin-bottom: 12px;
            }
            .url-blocker-reminder-card h2 {
                margin: 0 0 12px 0;
                color: #2c3e50;
                font-size: 20px;
            }
            .url-blocker-reminder-card p {
                margin: 0 0 8px 0;
                color: #495057;
                font-size: 15px;
            }
            .url-blocker-reminder-card .reminder-url {
                font-size: 13px;
                color: #6c757d;
                word-break: break-all;
                margin-bottom: 24px;
            }
            .reminder-actions {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .reminder-btn {
                padding: 12px 16px;
                border: none;
                border-radius: 8px;
                font-size: 14px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s;
            }
            .reminder-btn-primary {
                background: linear-gradient(135deg, #007acc, #005a9e);
                color: white;
            }
            .reminder-btn-primary:hover {
                transform: translateY(-1px);
                box-shadow: 0 4px 12px rgba(0,122,204,0.3);
            }
            .reminder-btn-secondary {
                background: #e9ecef;
                color: #495057;
            }
            .reminder-btn-secondary:hover {
                background: #dee2e6;
            }
        `;

        document.head.appendChild(style);
        document.body.appendChild(overlay);
        currentOverlay = overlay;

        overlay.querySelector('#url-blocker-reminder-block').addEventListener('click', () => {
            chrome.runtime.sendMessage({
                action: 'reminderResponse',
                url: data.url,
                response: 'block'
            });
            removeOverlay();
        });

        overlay.querySelector('#url-blocker-reminder-continue').addEventListener('click', () => {
            chrome.runtime.sendMessage({
                action: 'reminderResponse',
                url: data.url,
                response: 'continue'
            });
            removeOverlay();
        });

        function removeOverlay() {
            if (overlay && overlay.parentNode) {
                overlay.parentNode.removeChild(overlay);
            }
            if (style && style.parentNode) {
                style.parentNode.removeChild(style);
            }
            currentOverlay = null;
        }
    }

    // ==================== 前台访问计时 ====================

    const TICK_INTERVAL_MS = 2000;
    let tickTimer = null;
    let wasForeground = false;
    let trackingActive = false;

    function sendRuntimeMessage(message, callback) {
        try {
            chrome.runtime.sendMessage(message, function(response) {
                const err = chrome.runtime.lastError;
                if (callback) callback(err ? undefined : response);
            });
        } catch (e) {
            if (callback) callback(undefined);
        }
    }

    // 前台条件：文档可见 + 当前标签页/窗口拥有焦点
    function isPageForeground() {
        return document.visibilityState === 'visible' && document.hasFocus();
    }

    function stopTicker() {
        if (tickTimer !== null) {
            clearInterval(tickTimer);
            tickTimer = null;
        }
    }

    function sendUsageStop() {
        sendRuntimeMessage({ action: 'usageStop' });
    }

    function sendUsageTick() {
        if (!isPageForeground()) return;
        // 不依赖预先登记的跟踪状态：由后台根据当前监视范围与规则决定是否记录
        sendRuntimeMessage({ action: 'usageTick', url: location.href });
    }

    function handlePresenceChange() {
        if (!trackingActive) return;
        startTicker();
        if (isPageForeground()) {
            wasForeground = true;
            sendUsageTick();
        } else if (wasForeground) {
            wasForeground = false;
            sendUsageStop();
        }
    }

    // 仅当当前页面处于监视范围内时才启动心跳计时，降低非监视页面的常驻开销
    function applyTrackingState(ruleUrl) {
        if (ruleUrl) {
            trackingActive = true;
            startTicker();
        } else {
            trackingActive = false;
            if (wasForeground) {
                wasForeground = false;
                sendUsageStop();
            }
            stopTicker();
        }
    }

    function startTicker() {
        if (tickTimer !== null) return;
        tickTimer = setInterval(function() {
            if (isPageForeground()) {
                wasForeground = true;
                sendUsageTick();
            } else if (wasForeground) {
                wasForeground = false;
                sendUsageStop();
            }
        }, TICK_INTERVAL_MS);

        if (isPageForeground()) {
            wasForeground = true;
            sendUsageTick();
        }
    }

    document.addEventListener('visibilitychange', handlePresenceChange);
    window.addEventListener('focus', handlePresenceChange);
    window.addEventListener('blur', handlePresenceChange);
    window.addEventListener('pageshow', function() {
        stopTicker();
        handlePresenceChange();
    });
    window.addEventListener('pagehide', function() {
        if (wasForeground) {
            wasForeground = false;
            sendUsageStop();
        }
    });

    // 初始向后台询问当前页面是否需要计时；不在监视范围时保持静默
    try {
        chrome.runtime.sendMessage({ action: 'getTrackingState', url: location.href }, function(response) {
            const err = chrome.runtime.lastError;
            applyTrackingState(!err && response && response.ruleUrl);
        });
    } catch (e) {
        applyTrackingState(false);
    }

    // ==================== 周报推送提示 ====================

    let currentPushOverlay = null;
    let currentPushStyle = null;

    function removeWeeklyReportPush() {
        if (currentPushOverlay && currentPushOverlay.parentNode) {
            currentPushOverlay.parentNode.removeChild(currentPushOverlay);
        }
        if (currentPushStyle && currentPushStyle.parentNode) {
            currentPushStyle.parentNode.removeChild(currentPushStyle);
        }
        currentPushOverlay = null;
        currentPushStyle = null;
    }

    function createWeeklyReportPush(data) {
        removeWeeklyReportPush();
        if (!document.body) return;

        const style = document.createElement('style');
        style.textContent = `
            #url-blocker-weekly-push {
                position: fixed;
                right: 20px;
                bottom: 20px;
                z-index: 2147483647;
                max-width: calc(100vw - 32px);
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }
            #url-blocker-weekly-push .ub-push-card {
                width: 360px;
                max-width: 100%;
                background: #ffffff;
                border-radius: 14px;
                border-top: 4px solid #007acc;
                box-shadow: 0 16px 48px rgba(0, 0, 0, 0.28);
                padding: 16px;
                animation: ubPushIn 0.25s ease-out;
                text-align: left;
            }
            @keyframes ubPushIn {
                from { opacity: 0; transform: translateY(16px); }
                to { opacity: 1; transform: translateY(0); }
            }
            #url-blocker-weekly-push .ub-push-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                margin-bottom: 4px;
            }
            #url-blocker-weekly-push .ub-push-title {
                font-size: 15px;
                font-weight: 600;
                color: #2c3e50;
            }
            #url-blocker-weekly-push .ub-push-close {
                background: none;
                border: none;
                color: #6c757d;
                font-size: 14px;
                cursor: pointer;
                padding: 2px 6px;
                border-radius: 4px;
                line-height: 1;
            }
            #url-blocker-weekly-push .ub-push-close:hover {
                background: #f1f3f5;
                color: #2c3e50;
            }
            #url-blocker-weekly-push .ub-push-sub {
                font-size: 12px;
                color: #6c757d;
                margin-bottom: 12px;
            }
            #url-blocker-weekly-push .ub-push-block {
                font-size: 12px;
                color: #007acc;
                background: #e7f2fc;
                border-radius: 8px;
                padding: 7px 10px;
                margin-bottom: 12px;
                line-height: 1.45;
                word-break: break-all;
            }
            #url-blocker-weekly-push .ub-push-chart {
                max-height: 220px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 9px;
                margin-bottom: 12px;
            }
            #url-blocker-weekly-push .ub-push-item {
                display: flex;
                flex-direction: column;
            }
            #url-blocker-weekly-push .ub-push-item-head {
                display: flex;
                align-items: baseline;
                justify-content: space-between;
                gap: 10px;
                margin-bottom: 3px;
            }
            #url-blocker-weekly-push .ub-push-url {
                font-size: 12px;
                font-weight: 600;
                color: #2c3e50;
                word-break: break-all;
                line-height: 1.35;
            }
            #url-blocker-weekly-push .ub-push-time {
                font-size: 12px;
                font-weight: 600;
                color: #007acc;
                white-space: nowrap;
                flex-shrink: 0;
            }
            #url-blocker-weekly-push .ub-push-time.ub-zero {
                color: #adb5bd;
                font-weight: 500;
            }
            #url-blocker-weekly-push .ub-push-track {
                width: 100%;
                height: 7px;
                background: #e9ecef;
                border-radius: 999px;
                overflow: hidden;
            }
            #url-blocker-weekly-push .ub-push-fill {
                height: 100%;
                border-radius: 999px;
                background: linear-gradient(90deg, #007acc, #28a745);
            }
            #url-blocker-weekly-push .ub-push-empty {
                font-size: 12px;
                color: #6c757d;
                text-align: center;
                padding: 12px 0;
            }
            #url-blocker-weekly-push .ub-push-actions {
                display: flex;
                gap: 8px;
            }
            #url-blocker-weekly-push .ub-push-btn {
                flex: 1;
                padding: 9px 12px;
                border: none;
                border-radius: 8px;
                font-size: 13px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s;
            }
            #url-blocker-weekly-push .ub-push-btn-primary {
                background: linear-gradient(135deg, #007acc, #005a9e);
                color: #ffffff;
            }
            #url-blocker-weekly-push .ub-push-btn-primary:hover {
                box-shadow: 0 4px 12px rgba(0, 122, 204, 0.3);
            }
            #url-blocker-weekly-push .ub-push-btn-secondary {
                background: #e9ecef;
                color: #495057;
            }
            #url-blocker-weekly-push .ub-push-btn-secondary:hover {
                background: #dee2e6;
            }
            #url-blocker-weekly-push .ub-push-tip {
                margin-top: 8px;
                font-size: 11px;
                color: #adb5bd;
                text-align: center;
            }
        `;

        const overlay = document.createElement('div');
        overlay.id = 'url-blocker-weekly-push';
        overlay.innerHTML = `
            <div class="ub-push-card">
                <div class="ub-push-head">
                    <div class="ub-push-title">📊 每周使用周报</div>
                    <button class="ub-push-close" id="url-blocker-push-close-icon" title="关闭">✕</button>
                </div>
                <div class="ub-push-sub" id="url-blocker-push-sub"></div>
                <div class="ub-push-block" id="url-blocker-push-block"></div>
                <div class="ub-push-chart" id="url-blocker-push-chart"></div>
                <div class="ub-push-actions">
                    <button class="ub-push-btn ub-push-btn-primary" id="url-blocker-push-view">查看周报</button>
                    <button class="ub-push-btn ub-push-btn-secondary" id="url-blocker-push-dismiss">关闭</button>
                </div>
                <div class="ub-push-tip">点击「查看周报」将在悬浮窗中展示本期周报，本期不再推送</div>
            </div>
        `;

        const sub = overlay.querySelector('#url-blocker-push-sub');
        const weekStart = data.weekStart || data.reportId;
        const weekEnd = data.weekEnd || weekStart;
        const rangeText = `${UsageCore.formatDateLabel(weekStart)} - ${UsageCore.formatDateLabel(weekEnd)}`;
        sub.textContent = `上周（${rangeText}）· 合计 ${UsageCore.formatDuration(data.totalMs)}`;

        const blockEl = overlay.querySelector('#url-blocker-push-block');
        if (blockEl) {
            const blockTotal = typeof data.blockTotal === 'number' ? data.blockTotal : 0;
            if (blockTotal > 0) {
                const topText = data.blockTop
                    ? ` · 最常拦：${data.blockTop.url}（${data.blockTop.count} 次）`
                    : '';
                blockEl.textContent = `🛡 上周替你挡下 ${blockTotal} 次${topText}`;
            } else {
                blockEl.textContent = '🛡 上周暂无拦截记录';
            }
        }

        const chart = overlay.querySelector('#url-blocker-push-chart');
        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'ub-push-empty';
            empty.textContent = '上一周暂无使用记录';
            chart.appendChild(empty);
        } else {
            let maxMs = 0;
            items.forEach(item => {
                if (item.ms > maxMs) maxMs = item.ms;
            });
            items.forEach(item => {
                const row = document.createElement('div');
                row.className = 'ub-push-item';

                const head = document.createElement('div');
                head.className = 'ub-push-item-head';

                const urlEl = document.createElement('span');
                urlEl.className = 'ub-push-url';
                urlEl.textContent = item.url;

                const timeEl = document.createElement('span');
                timeEl.className = 'ub-push-time' + (item.ms > 0 ? '' : ' ub-zero');
                timeEl.textContent = UsageCore.formatDuration(item.ms);

                head.appendChild(urlEl);
                head.appendChild(timeEl);

                const track = document.createElement('div');
                track.className = 'ub-push-track';

                const fill = document.createElement('div');
                fill.className = 'ub-push-fill';
                const pct = maxMs > 0 ? (item.ms / maxMs) * 100 : 0;
                fill.style.width = pct > 0 ? Math.max(pct, 1).toFixed(2) + '%' : '0%';
                track.appendChild(fill);

                row.appendChild(head);
                row.appendChild(track);
                chart.appendChild(row);
            });
        }

        document.head.appendChild(style);
        document.body.appendChild(overlay);
        currentPushOverlay = overlay;
        currentPushStyle = style;

        const handleDismiss = function() {
            removeWeeklyReportPush();
        };

        overlay.querySelector('#url-blocker-push-close-icon').addEventListener('click', handleDismiss);
        overlay.querySelector('#url-blocker-push-dismiss').addEventListener('click', handleDismiss);
        overlay.querySelector('#url-blocker-push-view').addEventListener('click', function() {
            sendRuntimeMessage({
                action: 'weeklyReportViewed',
                reportId: data.reportId
            });
            openWeeklyReportModal(data);
        });
    }

    // ==================== 周报悬浮窗 ====================

    let currentReportOverlay = null;
    let currentReportStyle = null;
    let reportEscHandler = null;

    function removeWeeklyReportModal() {
        if (currentReportOverlay && currentReportOverlay.parentNode) {
            currentReportOverlay.parentNode.removeChild(currentReportOverlay);
        }
        if (currentReportStyle && currentReportStyle.parentNode) {
            currentReportStyle.parentNode.removeChild(currentReportStyle);
        }
        if (reportEscHandler) {
            document.removeEventListener('keydown', reportEscHandler);
            reportEscHandler = null;
        }
        currentReportOverlay = null;
        currentReportStyle = null;
    }

    function openWeeklyReportModal(data) {
        removeWeeklyReportPush();
        removeWeeklyReportModal();
        if (!document.body) return;

        const style = document.createElement('style');
        style.textContent = `
            #url-blocker-weekly-modal {
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }
            #url-blocker-weekly-modal .ub-report-mask {
                position: absolute;
                inset: 0;
                background: rgba(0, 0, 0, 0.45);
                backdrop-filter: blur(3px);
            }
            #url-blocker-weekly-modal .ub-report-card {
                position: relative;
                width: 100%;
                max-width: 560px;
                max-height: calc(100vh - 32px);
                background: #ffffff;
                border-radius: 16px;
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                animation: ubReportIn 0.22s ease-out;
                text-align: left;
            }
            @keyframes ubReportIn {
                from { opacity: 0; transform: translateY(14px) scale(0.98); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            #url-blocker-weekly-modal .ub-report-head {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                padding: 18px 20px 12px;
                border-bottom: 1px solid #eef0f2;
            }
            #url-blocker-weekly-modal .ub-report-title {
                font-size: 17px;
                font-weight: 600;
                color: #2c3e50;
                margin-bottom: 4px;
            }
            #url-blocker-weekly-modal .ub-report-sub {
                font-size: 12px;
                color: #6c757d;
            }
            #url-blocker-weekly-modal .ub-report-close {
                background: none;
                border: none;
                color: #6c757d;
                font-size: 16px;
                cursor: pointer;
                padding: 3px 7px;
                border-radius: 6px;
                line-height: 1;
                flex-shrink: 0;
            }
            #url-blocker-weekly-modal .ub-report-close:hover {
                background: #f1f3f5;
                color: #2c3e50;
            }
            #url-blocker-weekly-modal .ub-report-toolbar {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;
                padding: 12px 20px;
                border-bottom: 1px solid #eef0f2;
            }
            #url-blocker-weekly-modal .ub-report-toolbar-label {
                font-size: 12px;
                color: #6c757d;
                margin-right: 2px;
            }
            #url-blocker-weekly-modal .ub-report-chip {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 5px 10px;
                border-radius: 999px;
                background: #f1f3f5;
                font-size: 12px;
                color: #495057;
                cursor: pointer;
                user-select: none;
                transition: all 0.2s;
            }
            #url-blocker-weekly-modal .ub-report-chip:hover {
                background: #e9ecef;
            }
            #url-blocker-weekly-modal .ub-report-chip:has(input:checked) {
                background: #e7f2fc;
                color: #007acc;
                font-weight: 600;
            }
            #url-blocker-weekly-modal .ub-report-chip input {
                width: 13px;
                height: 13px;
                margin: 0;
                accent-color: #007acc;
                cursor: pointer;
            }
            #url-blocker-weekly-modal .ub-report-body {
                flex: 1;
                overflow-y: auto;
                padding: 16px 20px;
                scrollbar-width: none;
            }
            #url-blocker-weekly-modal .ub-report-body::-webkit-scrollbar {
                display: none;
            }
            #url-blocker-weekly-modal .ub-report-footer {
                display: flex;
                justify-content: flex-end;
                padding: 12px 20px;
                border-top: 1px solid #eef0f2;
            }
            #url-blocker-weekly-modal .ub-report-btn {
                padding: 8px 20px;
                border: none;
                border-radius: 8px;
                background: linear-gradient(135deg, #007acc, #005a9e);
                color: #ffffff;
                font-size: 13px;
                font-weight: 500;
                cursor: pointer;
            }
            #url-blocker-weekly-modal .ub-report-btn:hover {
                box-shadow: 0 4px 12px rgba(0, 122, 204, 0.3);
            }
        `;

        const overlay = document.createElement('div');
        overlay.id = 'url-blocker-weekly-modal';
        overlay.innerHTML = `
            <div class="ub-report-mask" id="url-blocker-report-mask"></div>
            <div class="ub-report-card" role="dialog" aria-modal="true">
                <div class="ub-report-head">
                    <div>
                        <div class="ub-report-title">📊 每周使用周报</div>
                        <div class="ub-report-sub" id="url-blocker-report-sub"></div>
                    </div>
                    <button class="ub-report-close" id="url-blocker-report-close-icon" title="关闭">✕</button>
                </div>
                <div class="ub-report-toolbar">
                    <span class="ub-report-toolbar-label">展示形式（可多选）</span>
                    <label class="ub-report-chip"><input type="checkbox" class="ub-report-type" value="column"><span>柱形图</span></label>
                    <label class="ub-report-chip"><input type="checkbox" class="ub-report-type" value="pie"><span>饼图</span></label>
                    <label class="ub-report-chip"><input type="checkbox" class="ub-report-type" value="line"><span>折线图</span></label>
                </div>
                <div class="ub-report-body" id="url-blocker-report-body"></div>
                <div class="ub-report-footer">
                    <button class="ub-report-btn" id="url-blocker-report-close">关闭</button>
                </div>
            </div>
        `;

        const weekStart = data.weekStart || data.reportId;
        const weekEnd = data.weekEnd || weekStart;
        const rangeText = `${UsageCore.formatDateLabel(weekStart)} - ${UsageCore.formatDateLabel(weekEnd)}`;
        const blockTotal = typeof data.blockTotal === 'number' ? data.blockTotal : 0;
        const blockSuffix = blockTotal > 0 ? ` · 拦截 ${blockTotal} 次` : '';
        overlay.querySelector('#url-blocker-report-sub').textContent =
            `上周（${rangeText}）· 合计 ${UsageCore.formatDuration(data.totalMs)}${blockSuffix}`;

        const body = overlay.querySelector('#url-blocker-report-body');
        const checkboxes = Array.from(overlay.querySelectorAll('.ub-report-type'));
        const items = Array.isArray(data.items) ? data.items : [];
        let chartTypes = UsageCore.normalizeChartTypes(undefined);

        function applyChartTypesToInputs() {
            checkboxes.forEach(cb => {
                cb.checked = chartTypes.indexOf(cb.value) >= 0;
            });
        }

        function renderReportCharts() {
            UsageCore.renderCharts(body, { items, trend: data.trend, chartTypes });
        }

        checkboxes.forEach(cb => {
            cb.addEventListener('change', function() {
                const selected = [];
                UsageCore.CHART_TYPES.forEach(type => {
                    const input = checkboxes.find(item => item.value === type);
                    if (input && input.checked) selected.push(type);
                });
                if (selected.length === 0) {
                    // 至少保留一种展示形式
                    cb.checked = true;
                    return;
                }
                chartTypes = selected;
                try {
                    chrome.storage.local.set({ usageChartTypes: chartTypes });
                } catch (e) { /* ignore */ }
                renderReportCharts();
            });
        });

        applyChartTypesToInputs();
        renderReportCharts();

        document.head.appendChild(style);
        document.body.appendChild(overlay);
        currentReportOverlay = overlay;
        currentReportStyle = style;

        const closeModal = function() {
            removeWeeklyReportModal();
        };
        overlay.querySelector('#url-blocker-report-mask').addEventListener('click', closeModal);
        overlay.querySelector('#url-blocker-report-close-icon').addEventListener('click', closeModal);
        overlay.querySelector('#url-blocker-report-close').addEventListener('click', closeModal);
        reportEscHandler = function(e) {
            if (e.key === 'Escape') closeModal();
        };
        document.addEventListener('keydown', reportEscHandler);

        // 读取全局展示形式偏好
        try {
            chrome.storage.local.get(['usageChartTypes'], function(result) {
                if (!currentReportOverlay) return;
                const stored = result && result.usageChartTypes;
                const next = UsageCore.normalizeChartTypes(stored);
                const changed = next.join(',') !== chartTypes.join(',');
                chartTypes = next;
                applyChartTypesToInputs();
                if (changed) renderReportCharts();
            });
        } catch (e) { /* ignore */ }
    }

    chrome.runtime.onMessage.addListener((request, _sender, _sendResponse) => {
        if (request.action === 'showReminder') {
            createReminderOverlay(request);
        } else if (request.action === 'trackingState') {
            applyTrackingState(request.ruleUrl);
        } else if (request.action === 'showWeeklyReportPush') {
            createWeeklyReportPush(request);
        }
    });
})();
