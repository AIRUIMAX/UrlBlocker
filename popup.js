// 50个励志语录库
const quotes = [
    "意志不该被打败，人生本应无限精彩",
    "每一次努力，都是在为未来铺路",
    "坚持到底，成功就在不远处",
    "相信自己，你比想象中更强大",
    "困难是成长的必经之路",
    "行动是梦想的开始",
    "不要等待机会，而要创造机会",
    "每一个不曾起舞的日子，都是对生命的辜负",
    "人生没有白走的路，每一步都算数",
    "你的努力，终将成就无可替代的自己",
    "今天很残酷，明天更残酷，后天很美好",
    "梦想不会逃跑，会逃跑的永远是自己",
    "成功不是终点，失败也不是终结，只有勇气才是永恒",
    "生活不是等待风暴过去，而是学会在雨中跳舞",
    "只有经历地狱般的磨练，才能炼出创造天堂的力量",
    "世界上只有一种真正的英雄主义，那就是在认清生活的真相后依然热爱生活",
    "生命中最重要的事情不是你遭遇了什么，而是你如何应对它",
    "不要让昨天的泪水淋湿今天的阳光",
    "即使爬到最高的山上，一次也只能脚踏实地地迈一步",
    "人生最大的荣耀不在于从不跌倒，而在于每次跌倒后都能爬起来",
    "当你想要放弃的时候，想想为什么坚持走到了这里",
    "没有比脚更长的路，没有比人更高的山",
    "每一次挫折都是成长的机会",
    "你的潜力无穷大，只待你去发掘",
    "保持微笑，生活就会变得美好",
    "今天的努力是明天的铺垫",
    "不要被困难吓倒，勇敢地迎接挑战",
    "人生就像一场马拉松，坚持到最后才是胜利者",
    "相信过程，结果自然会好",
    "每一天都是新的开始，充满无限可能",
    "成功属于那些永不放弃的人",
    "勇敢面对挑战，你会发现自己比想象中更坚强",
    "生命的意义在于不断超越自己",
    "每一个小目标的实现，都是向成功迈进的一步",
    "不要因为一时的失败而否定自己的能力",
    "坚持是成功的秘诀，耐心是胜利的关键",
    "你的态度决定你的高度",
    "成功的道路上没有捷径，只有脚踏实地的努力",
    "相信自己的选择，坚持自己的梦想",
    "困难是暂时的，成功是永恒的",
    "每一次尝试都是一次成长的机会",
    "不要害怕失败，失败是成功之母",
    "你的未来由你自己创造",
    "努力不一定成功，但放弃一定失败",
    "保持积极的心态，一切都会变得美好",
    "成功需要勇气，更需要坚持",
    "你的努力，时间会证明一切",
    "梦想是前进的动力，行动是实现梦想的阶梯",
    "不要让别人的看法影响你的决定",
    "每一个成功的人都曾经经历过失败",
    "相信自己，你一定能够实现自己的梦想"
];

// 生成随机颜色
function getRandomColor() {
    const colors = [
        '#c82333', // 红色
        '#28a745', // 绿色
        '#007bff', // 蓝色
        '#ffc107', // 黄色
        '#17a2b8', // 青色
        '#6f42c1', // 紫色
        '#fd7e14', // 橙色
        '#20c997', // 绿色
        '#e83e8c', // 粉色
        '#343a40'  // 深色
    ];
    return colors[Math.floor(Math.random() * colors.length)];
}

// 随机选择并展示语录
function showRandomQuote() {
    const quoteElement = document.getElementById('quoteText');
    const randomIndex = Math.floor(Math.random() * quotes.length);
    quoteElement.textContent = quotes[randomIndex];
    quoteElement.style.color = getRandomColor();
}

// 将旧格式（单个 redirectUrl）转换为新格式（redirectUrls 数组）
function normalizeRule(item) {
    if (item && typeof item.redirectUrl === 'string' && !Array.isArray(item.redirectUrls)) {
        item.redirectUrls = [item.redirectUrl];
    }
    if (!item.redirectUrls) {
        item.redirectUrls = [];
    }
    if (typeof item.enabled !== 'boolean') {
        item.enabled = true;
    }
    if (typeof item.exception !== 'boolean') {
        item.exception = false;
    }
    if (item.url && typeof item.url === 'string' && item.url.startsWith('@@')) {
        item.exception = true;
        item.url = item.url.slice(2);
    }
    if (typeof item.released !== 'boolean') {
        item.released = false;
    }
    if (typeof item.reminderEnabled !== 'boolean') {
        item.reminderEnabled = false;
    }
    if (typeof item.releasedUntil !== 'number') {
        item.releasedUntil = null;
    }
    if (typeof item.blockCountSinceRelease !== 'number') {
        item.blockCountSinceRelease = 0;
    }
    if (typeof item.releaseLockedUntil !== 'number') {
        item.releaseLockedUntil = null;
    }
    return item;
}

// ==================== 通用 UI 辅助 ====================

function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function(ch) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
}

function escapeAttr(value) {
    return escapeHtml(value).replace(/\n/g, '&#10;');
}

let toastTimer = null;
function showToast(message, options) {
    const opts = typeof options === 'string' ? { type: options } : (options || {});
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.innerHTML = '';
    toast.className = 'toast show' + (opts.type === 'error' ? ' error' : '');
    const text = document.createElement('span');
    text.textContent = message;
    toast.appendChild(text);
    if (opts.actionText && typeof opts.onAction === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-action';
        btn.textContent = opts.actionText;
        btn.addEventListener('click', function() {
            toast.classList.remove('show');
            opts.onAction();
        });
        toast.appendChild(btn);
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function() {
        toast.classList.remove('show');
    }, opts.duration || 3000);
}

function showFormMessage(message) {
    const el = document.getElementById('addFormMsg');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('show', !!message);
}

let confirmCallback = null;
function openConfirm(title, message, onConfirm) {
    const modal = document.getElementById('confirmModal');
    if (!modal) {
        if (typeof onConfirm === 'function') onConfirm();
        return;
    }
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    confirmCallback = onConfirm;
    modal.classList.add('show');
}

function closeConfirm() {
    const modal = document.getElementById('confirmModal');
    if (modal) modal.classList.remove('show');
    confirmCallback = null;
}

// 解析规则输入：支持直接输入 @@ 前缀作为例外规则
function parseRuleInput(rawUrl, exceptionChecked) {
    let url = String(rawUrl || '').trim();
    let exception = !!exceptionChecked;
    if (url.startsWith('@@')) {
        exception = true;
        url = url.slice(2).trim();
    }
    return { url, exception };
}

function formatRemaining(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    if (sec < 60) return `${sec} 秒`;
    return `${Math.ceil(sec / 60)} 分钟`;
}

function toIntInRange(value, min, max, fallback) {
    const n = parseInt(value, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

// 记录已展开「重定向到」列表的规则索引（仅在本次面板会话内有效）
const expandedRedirects = new Set();

// 加载阻止的URL列表
function loadBlockedUrls() {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const urlList = document.getElementById('urlList');
        urlList.innerHTML = '';

        if (blockedUrls.length === 0) {
            urlList.innerHTML = `
                <div class="empty-state">
                    <p>暂无阻止规则</p>
                    <p>添加规则后，它们将显示在这里</p>
                </div>
            `;
            return;
        }

        blockedUrls.forEach((item, index) => {
            const urlItem = document.createElement('div');
            urlItem.className = 'url-item';
            const isException = !!item.exception;
            const isDisabled = item.enabled === false;
            const lockedUntil = !isException && !item.released && item.releaseLockedUntil > Date.now()
                ? item.releaseLockedUntil : 0;
            const releasedUntil = !isException && item.released && item.releasedUntil > Date.now()
                ? item.releasedUntil : 0;
            if (item.released && !isException) {
                urlItem.classList.add('released');
            }
            if (isDisabled) {
                urlItem.classList.add('disabled');
            }
            const reminderChecked = item.reminderEnabled ? 'checked' : '';
            const isOpen = expandedRedirects.has(index) ? 'open' : '';
            const redirectItems = item.redirectUrls.length > 0
                ? item.redirectUrls.map(url => `<span>${escapeHtml(url)}</span>`).join('')
                : '<span>未设置</span>';

            const titleHtml = isException
                ? `<div class="url-row-head">
                        <div class="url-row-head-left">
                            <span class="drag-handle" title="拖动排序">⠿</span>
                            <strong>例外放行</strong>
                            <span class="rule-badge rule-badge-exception">例外</span>
                        </div>
                   </div>
                   <span class="exception-url">${escapeHtml(item.url)}</span>
                   <div class="rule-meta">命中的 URL 直接放行，不拦截、不参与用时统计</div>`
                : `<div class="url-row-head">
                        <div class="url-row-head-left">
                            <span class="drag-handle" title="拖动排序">⠿</span>
                            <strong>阻止</strong>
                            ${item.released ? '<span class="rule-badge rule-badge-disabled">已释放</span>' : ''}
                        </div>
                        <div class="redirect-header">
                            <strong>重定向到</strong>
                            <button class="redirect-toggle ${isOpen}" data-index="${index}" title="展开 / 收起重定向目标">▸</button>
                            <span class="redirect-hint">${item.redirectUrls.length} 个目标</span>
                        </div>
                   </div>
                   <span>${escapeHtml(item.url)}</span>
                   <div class="redirect-list ${isOpen}" data-index="${index}">${redirectItems}</div>`;

            let metaParts = [];
            if (isDisabled) metaParts.push('规则已停用');
            if (releasedUntil) metaParts.push(`约 ${formatRemaining(releasedUntil - Date.now())}后自动收回`);
            else if (item.released && !isException) metaParts.push('已释放');
            if (lockedUntil) metaParts.push(`冷静期剩余 ${formatRemaining(lockedUntil - Date.now())}`);
            const metaHtml = metaParts.length ? `<div class="rule-meta">${escapeHtml(metaParts.join(' · '))}</div>` : '';

            urlItem.innerHTML = `
                <div class="url-content" data-index="${index}">
                    ${titleHtml}
                    ${metaHtml}
                </div>
                <div class="url-actions">
                    ${isException ? '' : `
                    <button class="btn release-btn" data-index="${index}" ${lockedUntil ? `disabled title="冷静期剩余 ${escapeAttr(formatRemaining(lockedUntil - Date.now()))}"` : ''}>${item.released ? '已释放' : '释放'}</button>
                    <label class="reminder-toggle" data-index="${index}" title="释放该 URL 后，按设置间隔弹出提醒">
                        <input type="checkbox" class="reminder-checkbox" data-index="${index}" ${reminderChecked}>
                        <span>释放后提醒</span>
                    </label>`}
                    <label class="reminder-toggle enable-toggle" data-index="${index}" title="停用后该规则不生效，也不参与统计">
                        <input type="checkbox" class="enable-checkbox" data-index="${index}" ${isDisabled ? '' : 'checked'}>
                        <span>启用</span>
                    </label>
                    <span class="actions-spacer"></span>
                    <button class="btn btn-ghost move-up-btn" data-index="${index}" title="上移" ${index === 0 ? 'disabled' : ''}>↑</button>
                    <button class="btn btn-ghost move-down-btn" data-index="${index}" title="下移" ${index === blockedUrls.length - 1 ? 'disabled' : ''}>↓</button>
                    ${isException ? '' : `<button class="btn visit-btn" data-index="${index}">访问</button>`}
                    <button class="btn delete-btn" data-index="${index}">删除</button>
                </div>
            `;
            urlList.appendChild(urlItem);
        });

        // 添加点击编辑事件监听
        document.querySelectorAll('.url-content').forEach(content => {
            content.addEventListener('click', function() {
                const index = parseInt(this.getAttribute('data-index'));
                startEditUrl(index);
            });
        });

        // 访问事件监听
        document.querySelectorAll('.visit-btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                const index = parseInt(this.getAttribute('data-index'));
                visitUrl(index);
            });
        });

        // 释放事件监听
        document.querySelectorAll('.release-btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                if (this.disabled) return;
                const index = parseInt(this.getAttribute('data-index'));
                toggleReleaseUrl(index);
            });
        });

        // 添加删除事件监听
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                const index = parseInt(this.getAttribute('data-index'));
                deleteUrl(index);
            });
        });

        // 上移 / 下移排序
        document.querySelectorAll('.move-up-btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                moveRule(parseInt(this.getAttribute('data-index')), -1);
            });
        });
        document.querySelectorAll('.move-down-btn').forEach(btn => {
            btn.addEventListener('click', function(e) {
                e.stopPropagation();
                moveRule(parseInt(this.getAttribute('data-index')), 1);
            });
        });

        // 点击「重定向到」整块（文字 / 箭头 / 目标数）→ 展开 / 收起列表
        document.querySelectorAll('.redirect-header').forEach(header => {
            header.addEventListener('click', function(e) {
                e.stopPropagation(); // 避免冒泡触发卡片编辑
                const toggle = this.querySelector('.redirect-toggle');
                const index = parseInt(toggle.getAttribute('data-index'));
                const list = document.querySelector(`.redirect-list[data-index="${index}"]`);
                if (!list) return;
                const open = list.classList.toggle('open');
                toggle.classList.toggle('open', open);
                if (open) {
                    expandedRedirects.add(index);
                } else {
                    expandedRedirects.delete(index);
                }
            });
        });

        // 添加提醒 / 启用开关事件监听（label 与 checkbox 都阻止冒泡，避免误触发编辑）
        document.querySelectorAll('.reminder-toggle').forEach(label => {
            label.addEventListener('click', function(e) {
                e.stopPropagation();
            });
        });
        document.querySelectorAll('.reminder-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', function(e) {
                e.stopPropagation();
                const index = parseInt(this.getAttribute('data-index'));
                toggleReminderEnabled(index, this.checked);
            });
        });
        document.querySelectorAll('.enable-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', function(e) {
                e.stopPropagation();
                const index = parseInt(this.getAttribute('data-index'));
                toggleRuleEnabled(index, this.checked);
            });
        });

        // 拖拽排序
        const items = Array.from(urlList.querySelectorAll('.url-item'));
        items.forEach((urlItem, index) => {
            const handle = urlItem.querySelector('.drag-handle');
            if (handle) {
                handle.addEventListener('click', function(e) { e.stopPropagation(); });
                handle.addEventListener('mousedown', function() {
                    urlItem.setAttribute('draggable', 'true');
                });
            }
            urlItem.addEventListener('dragstart', function(e) {
                if (urlItem.getAttribute('draggable') !== 'true') {
                    e.preventDefault();
                    return;
                }
                e.dataTransfer.effectAllowed = 'move';
                try { e.dataTransfer.setData('text/plain', String(index)); } catch (err) { /* ignore */ }
                urlItem.classList.add('dragging');
            });
            urlItem.addEventListener('dragend', function() {
                urlItem.removeAttribute('draggable');
                urlItem.classList.remove('dragging');
                document.querySelectorAll('.url-item.drag-over').forEach(el => el.classList.remove('drag-over'));
            });
            urlItem.addEventListener('dragover', function(e) {
                if (urlItem.getAttribute('draggable') === 'true') return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (!urlItem.classList.contains('dragging')) {
                    urlItem.classList.add('drag-over');
                }
            });
            urlItem.addEventListener('dragleave', function() {
                urlItem.classList.remove('drag-over');
            });
            urlItem.addEventListener('drop', function(e) {
                e.preventDefault();
                urlItem.classList.remove('drag-over');
                let from = NaN;
                try { from = parseInt(e.dataTransfer.getData('text/plain'), 10); } catch (err) { /* ignore */ }
                if (!Number.isNaN(from) && from !== index) {
                    reorderRules(from, index);
                }
            });
        });

        // 更新规则计数
        const activeCount = blockedUrls.filter(item => !item.released && item.enabled !== false && !item.exception).length;
        document.getElementById('ruleCount').textContent = `共 ${blockedUrls.length} 条规则，生效中 ${activeCount} 条`;
    });
}

// 调整规则顺序（拦截按列表从上到下匹配，命中第一条即停止）
function reorderRules(from, to) {
    if (from === to || from < 0 || to < 0) return;
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const rules = (result.urlBlockingRules || []).map(normalizeRule);
        if (from >= rules.length || to >= rules.length) return;
        const moved = rules.splice(from, 1)[0];
        rules.splice(to, 0, moved);
        expandedRedirects.clear();
        chrome.storage.local.set({ urlBlockingRules: rules }, function() {
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
        });
    });
}

function moveRule(index, delta) {
    reorderRules(index, index + delta);
}

// 构建重定向URL输入框HTML
function buildRedirectInputs(index, redirectUrls) {
    let html = `<div class="redirect-inputs-list" data-rule-index="${index}">`;
    redirectUrls.forEach(url => {
        html += `
            <div class="redirect-input-row">
                <input type="text" class="edit-input redirect-edit-input" value="${escapeAttr(url)}" placeholder="重定向到的URL">
                <button class="btn remove-redirect-btn" title="删除此重定向URL">-</button>
            </div>
        `;
    });
    html += '</div>';
    return html;
}

// 为编辑模式的重定向输入框绑定删除事件
function bindRedirectInputEvents(index) {
    const urlItem = document.querySelector(`.url-content[data-index="${index}"]`).parentNode;
    urlItem.querySelectorAll('.remove-redirect-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            this.closest('.redirect-input-row').remove();
        });
    });
}

// 开始编辑URL
function startEditUrl(index) {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const item = blockedUrls[index];
        if (!item) return;
        const urlItem = document.querySelector(`.url-content[data-index="${index}"]`).parentNode;
        const isException = !!item.exception;

        urlItem.innerHTML = `
            <div class="url-content edit-mode" data-index="${index}">
                <strong>${isException ? '例外放行' : '阻止'}</strong>
                <input type="text" class="edit-input" id="edit-url-${index}" value="${escapeAttr(item.url)}" placeholder="URL 匹配表达式（可加 @@ 前缀表示例外）">
                <label class="reminder-toggle" style="margin-bottom:8px;">
                    <input type="checkbox" id="edit-exception-${index}" ${isException ? 'checked' : ''}>
                    <span>例外规则（放行，不拦截）</span>
                </label>
                <div id="edit-redirect-wrap-${index}" style="${isException ? 'display:none;' : ''}">
                    <strong>重定向到</strong>
                    ${buildRedirectInputs(index, item.redirectUrls)}
                    <button class="btn add-redirect-btn" data-index="${index}">+ 添加重定向URL</button>
                </div>
            </div>
            <div class="url-actions">
                <button class="btn cancel-btn" data-index="${index}">取消</button>
                <span class="actions-spacer"></span>
                <button class="btn save-btn" data-index="${index}">保存</button>
            </div>
        `;

        bindRedirectInputEvents(index);

        const exceptionCheckbox = document.getElementById(`edit-exception-${index}`);
        exceptionCheckbox.addEventListener('change', function() {
            const wrap = document.getElementById(`edit-redirect-wrap-${index}`);
            if (wrap) wrap.style.display = this.checked ? 'none' : '';
        });

        // 添加保存事件监听
        document.querySelector(`.save-btn[data-index="${index}"]`).addEventListener('click', function(e) {
            e.stopPropagation();
            saveEditUrl(index);
        });

        // 添加取消事件监听
        document.querySelector(`.cancel-btn[data-index="${index}"]`).addEventListener('click', function(e) {
            e.stopPropagation();
            loadBlockedUrls();
        });

        // 添加重定向URL输入框
        document.querySelector(`.add-redirect-btn[data-index="${index}"]`).addEventListener('click', function(e) {
            e.stopPropagation();
            const list = document.querySelector(`.redirect-inputs-list[data-rule-index="${index}"]`);
            const newRow = document.createElement('div');
            newRow.className = 'redirect-input-row';
            newRow.innerHTML = `
                <input type="text" class="edit-input redirect-edit-input" value="" placeholder="重定向到的URL">
                <button class="btn remove-redirect-btn" title="删除此重定向URL">-</button>
            `;
            list.appendChild(newRow);
            newRow.querySelector('.remove-redirect-btn').addEventListener('click', function(e) {
                e.stopPropagation();
                newRow.remove();
            });
        });
    });
}

// 保存编辑的URL
function saveEditUrl(index) {
    const rawUrl = document.getElementById(`edit-url-${index}`).value;
    const exceptionCheckbox = document.getElementById(`edit-exception-${index}`);
    const parsed = parseRuleInput(rawUrl, exceptionCheckbox && exceptionCheckbox.checked);
    const newUrl = parsed.url;
    const isException = parsed.exception;

    let newRedirectUrls = [];
    if (!isException) {
        const redirectInputs = document.querySelectorAll(`.redirect-inputs-list[data-rule-index="${index}"] .redirect-edit-input`);
        newRedirectUrls = Array.from(redirectInputs)
            .map(input => input.value.trim())
            .filter(Boolean)
            .map(url => formatRedirectUrl(url));

        if (!newUrl || newRedirectUrls.length === 0) {
            showToast('请填写完整的 URL 信息', 'error');
            return;
        }

        if (newRedirectUrls.some(url => !isValidUrl(url))) {
            showToast('重定向URL格式无效，请输入有效的 URL', 'error');
            return;
        }

        // 检查是否阻止到自身（避免重定向循环）
        if (newRedirectUrls.some(url => normalizeUrl(newUrl) === normalizeUrl(url))) {
            showToast('阻止 URL 与重定向目标相同，可能导致循环', 'error');
            return;
        }
    } else if (!newUrl) {
        showToast('请填写例外规则的匹配表达式', 'error');
        return;
    }

    chrome.storage.local.get(['urlBlockingRules', 'usageStats', 'blockStats'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        if (!blockedUrls[index]) return;
        const oldUrl = blockedUrls[index].url;
        blockedUrls[index].url = newUrl;
        blockedUrls[index].exception = isException;
        if (isException) {
            blockedUrls[index].redirectUrls = [];
            blockedUrls[index].released = false;
            blockedUrls[index].releasedUntil = null;
            blockedUrls[index].blockCountSinceRelease = 0;
            blockedUrls[index].releaseLockedUntil = null;
        } else {
            blockedUrls[index].redirectUrls = newRedirectUrls;
        }
        delete blockedUrls[index].redirectUrl;

        const updates = { urlBlockingRules: blockedUrls };
        // 规则 URL 变更时迁移历史用时 / 拦截统计数据
        if (oldUrl !== newUrl) {
            ['usageStats', 'blockStats'].forEach(key => {
                if (result[key] && result[key][oldUrl] && !isException) {
                    const stats = result[key];
                    const target = stats[newUrl] || {};
                    Object.keys(stats[oldUrl]).forEach(dayKey => {
                        target[dayKey] = (target[dayKey] || 0) + stats[oldUrl][dayKey];
                    });
                    stats[newUrl] = target;
                    delete stats[oldUrl];
                    updates[key] = stats;
                }
            });
        }

        chrome.storage.local.set(updates, function() {
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
            chrome.runtime.sendMessage({ action: 'releaseStateChanged' });
            if (oldUrl !== newUrl) {
                chrome.runtime.sendMessage({ action: 'stopReminderSession', rule: { url: oldUrl } });
                const updated = blockedUrls[index];
                if (updated.released && updated.reminderEnabled && !isException) {
                    chrome.runtime.sendMessage({ action: 'startReminderSession', rule: { url: newUrl } });
                }
            }
        });
    });
}

// 验证URL格式
function isValidUrl(url) {
    try {
        // 如果是相对路径或域名，添加https://前缀进行验证
        const testUrl = url.includes('://') ? url : `https://${url}`;
        new URL(testUrl);
        return true;
    } catch {
        return false;
    }
}

// 格式化重定向URL
function formatRedirectUrl(url) {
    if (url.includes('://')) {
        return url;
    }
    // 如果没有协议，默认使用https://
    return `https://${url}`;
}

// 规范化URL用于比较
function normalizeUrl(url) {
    return url.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
}

// 添加新的阻止 / 例外规则
function addBlockedUrl() {
    showFormMessage('');
    const exceptionCheckbox = document.getElementById('addExceptionCheckbox');
    const parsed = parseRuleInput(document.getElementById('blockUrl').value, exceptionCheckbox && exceptionCheckbox.checked);
    const blockUrl = parsed.url;
    const isException = parsed.exception;
    let redirectUrl = document.getElementById('redirectUrl').value.trim();

    if (!blockUrl) {
        showFormMessage('请填写要阻止的 URL 或例外匹配表达式');
        return;
    }

    if (!isException) {
        if (!redirectUrl) {
            showFormMessage('请填写完整的 URL 信息（阻止规则至少需要一个重定向目标）');
            return;
        }
        redirectUrl = formatRedirectUrl(redirectUrl);
        if (!isValidUrl(redirectUrl)) {
            showFormMessage('重定向 URL 格式无效，请输入有效的 URL');
            return;
        }
        // 检查是否阻止到自身（避免重定向循环）
        if (normalizeUrl(blockUrl) === normalizeUrl(redirectUrl)) {
            showFormMessage('阻止 URL 与重定向目标相同，可能导致循环');
            return;
        }
    }

    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);

        // 检查重复规则（同一 URL 只能有一条规则）
        const isDuplicate = blockedUrls.some(item =>
            item.url.toLowerCase() === blockUrl.toLowerCase() && !!item.exception === isException
        );

        if (isDuplicate) {
            showFormMessage('已存在相同的规则，请编辑现有规则');
            return;
        }

        blockedUrls.push({
            url: blockUrl,
            redirectUrls: isException ? [] : [redirectUrl],
            released: false,
            reminderEnabled: false,
            enabled: true,
            exception: isException,
            releasedUntil: null,
            blockCountSinceRelease: 0,
            releaseLockedUntil: null
        });

        chrome.storage.local.set({ urlBlockingRules: blockedUrls }, function() {
            document.getElementById('blockUrl').value = '';
            document.getElementById('redirectUrl').value = '';
            if (exceptionCheckbox) exceptionCheckbox.checked = false;
            showFormMessage('');
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
        });
    });
}

// 切换URL释放状态（释放需二次确认，并受冷静期限制）
function toggleReleaseUrl(index) {
    chrome.storage.local.get(['urlBlockingRules', 'releaseCooldownMinutes'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const item = blockedUrls[index];
        if (!item || item.exception) return;
        const cooldown = toIntInRange(result.releaseCooldownMinutes, 0, 1440, 10);

        if (item.released) {
            setRuleReleased(index, false, cooldown);
            return;
        }

        const now = Date.now();
        if (item.releaseLockedUntil && item.releaseLockedUntil > now) {
            showToast(`冷静期还剩 ${formatRemaining(item.releaseLockedUntil - now)}，暂不可释放`, 'error');
            return;
        }

        const cooldownText = cooldown > 0
            ? `释放后 ${cooldown} 分钟内可正常访问，到时会自动重新拦截。`
            : '释放后将一直放行，直到手动收回。';
        openConfirm('释放该网站？', `${item.url}\n${cooldownText}`, function() {
            setRuleReleased(index, true, cooldown);
        });
    });
}

// 写入释放状态
function setRuleReleased(index, release, cooldownMinutes) {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const item = blockedUrls[index];
        if (!item || item.exception) return;
        item.released = release;
        if (release) {
            item.releasedUntil = cooldownMinutes > 0 ? Date.now() + cooldownMinutes * 60 * 1000 : null;
            item.blockCountSinceRelease = 0;
            item.releaseLockedUntil = null;
        } else {
            item.releasedUntil = null;
        }

        chrome.storage.local.set({ urlBlockingRules: blockedUrls }, function() {
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
            chrome.runtime.sendMessage({ action: 'releaseStateChanged' });

            if (item.released && item.reminderEnabled) {
                chrome.runtime.sendMessage({
                    action: 'startReminderSession',
                    rule: { url: item.url }
                });
            }
            if (!item.released) {
                chrome.runtime.sendMessage({
                    action: 'stopReminderSession',
                    rule: { url: item.url }
                });
            }
        });
    });
}

// 切换规则启用 / 停用
function toggleRuleEnabled(index, enabled) {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const item = blockedUrls[index];
        if (!item) return;
        item.enabled = enabled;
        chrome.storage.local.set({ urlBlockingRules: blockedUrls }, function() {
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
            chrome.runtime.sendMessage({ action: 'releaseStateChanged' });
            if (!enabled) {
                chrome.runtime.sendMessage({ action: 'stopReminderSession', rule: { url: item.url } });
            } else if (item.released && item.reminderEnabled && !item.exception) {
                chrome.runtime.sendMessage({ action: 'startReminderSession', rule: { url: item.url } });
            }
        });
    });
}

// 切换规则提醒开关
function toggleReminderEnabled(index, enabled) {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = (result.urlBlockingRules || []).map(normalizeRule);
        const item = blockedUrls[index];
        if (!item) return;
        item.reminderEnabled = enabled;
        chrome.storage.local.set({ urlBlockingRules: blockedUrls }, function() {
            if (enabled && item.released) {
                chrome.runtime.sendMessage({ action: 'startReminderSession', rule: { url: item.url } });
            } else if (!enabled) {
                chrome.runtime.sendMessage({ action: 'stopReminderSession', rule: { url: item.url } });
            }
        });
    });
}

// 删除阻止URL（支持撤销）
function deleteUrl(index) {
    chrome.storage.local.get(['urlBlockingRules', 'usageStats', 'blockStats'], function(result) {
        const originalRules = (result.urlBlockingRules || []).map(normalizeRule);
        if (index < 0 || index >= originalRules.length) return;
        const snapshotRules = JSON.parse(JSON.stringify(originalRules));
        const snapshotUsage = result.usageStats ? JSON.parse(JSON.stringify(result.usageStats)) : null;
        const snapshotBlocks = result.blockStats ? JSON.parse(JSON.stringify(result.blockStats)) : null;

        const blockedUrls = originalRules.slice();
        const removed = blockedUrls.splice(index, 1);
        const removedUrl = removed[0].url;

        const updates = { urlBlockingRules: blockedUrls };
        if (result.usageStats && result.usageStats[removedUrl]) {
            const stats = Object.assign({}, result.usageStats);
            delete stats[removedUrl];
            updates.usageStats = stats;
        }
        if (result.blockStats && result.blockStats[removedUrl]) {
            const blocks = Object.assign({}, result.blockStats);
            delete blocks[removedUrl];
            updates.blockStats = blocks;
        }

        chrome.storage.local.set(updates, function() {
            loadBlockedUrls();
            chrome.runtime.sendMessage({ action: 'updateRules' });
            chrome.runtime.sendMessage({ action: 'releaseStateChanged' });
            chrome.runtime.sendMessage({ action: 'stopReminderSession', rule: { url: removedUrl } });

            showToast(`已删除规则：${removedUrl}`, {
                actionText: '撤销',
                duration: 6000,
                onAction: function() {
                    const restore = { urlBlockingRules: snapshotRules };
                    if (snapshotUsage) restore.usageStats = snapshotUsage;
                    if (snapshotBlocks) restore.blockStats = snapshotBlocks;
                    chrome.storage.local.set(restore, function() {
                        loadBlockedUrls();
                        chrome.runtime.sendMessage({ action: 'updateRules' });
                        chrome.runtime.sendMessage({ action: 'releaseStateChanged' });
                        const restored = snapshotRules.find(r => r.url === removedUrl);
                        if (restored && restored.released && restored.reminderEnabled && !restored.exception) {
                            chrome.runtime.sendMessage({ action: 'startReminderSession', rule: { url: restored.url } });
                        }
                    });
                }
            });
        });
    });
}

// 一键访问被阻止的URL
function visitUrl(index) {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = result.urlBlockingRules || [];
        const item = blockedUrls[index];
        if (!item) return;
        
        // 格式化URL：如果没有协议则添加https://
        let targetUrl = item.url;
        if (!targetUrl.includes('://')) {
            targetUrl = 'https://' + targetUrl;
        }
        
        chrome.tabs.create({ url: targetUrl });
    });
}



// 显示存储数据（安全调试方法）
function showStoredData() {
    chrome.storage.local.get(['urlBlockingRules'], function(result) {
        const blockedUrls = result.urlBlockingRules || [];
        const dataStr = JSON.stringify(blockedUrls, null, 2);
        
        // 创建调试面板
        const debugPanel = document.createElement('div');
        debugPanel.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            padding: 20px;
            border-radius: 12px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.3);
            z-index: 10000;
            max-width: 80%;
            max-height: 80%;
            overflow: auto;
            font-family: monospace;
        `;
        
        debugPanel.innerHTML = `
            <h3 style="margin-top: 0; color: #2c3e50;">存储数据调试面板</h3>
            <textarea id="debugData" style="width: 100%; height: 200px; font-family: monospace; padding: 10px; border: 2px solid #e9ecef; border-radius: 8px; margin-bottom: 10px;">${dataStr}</textarea>
            <div style="display: flex; gap: 10px;">
                <button id="saveDebugData" style="padding: 10px 16px; background: #28a745; color: white; border: none; border-radius: 6px; cursor: pointer;">保存修改</button>
                <button id="closeDebugPanel" style="padding: 10px 16px; background: #6c757d; color: white; border: none; border-radius: 6px; cursor: pointer;">关闭</button>
                <button id="reloadDebugData" style="padding: 10px 16px; background: #007acc; color: white; border: none; border-radius: 6px; cursor: pointer;">重新加载</button>
            </div>
            <p style="font-size: 12px; color: #6c757d; margin-top: 10px;">
                警告：修改数据可能导致扩展功能异常，请谨慎操作！
            </p>
        `;
        
        document.body.appendChild(debugPanel);
        
        // 保存按钮事件
        document.getElementById('saveDebugData').addEventListener('click', function() {
            try {
                const newData = JSON.parse(document.getElementById('debugData').value);
                chrome.storage.local.set({urlBlockingRules: newData}, function() {
                    showToast('数据保存成功');
                    loadBlockedUrls();
                    chrome.runtime.sendMessage({action: 'updateRules'});
                    debugPanel.remove();
                });
            } catch (e) {
                showToast('JSON格式错误：' + e.message, 'error');
            }
        });
        
        // 关闭按钮事件
        document.getElementById('closeDebugPanel').addEventListener('click', function() {
            debugPanel.remove();
        });
        
        // 重新加载按钮事件
        document.getElementById('reloadDebugData').addEventListener('click', function() {
            debugPanel.remove();
            showStoredData();
        });
    });
}

// ==================== 背景颜色设置 ====================

const DEFAULT_BACKGROUND_COLOR = '#f8f9fa';
let savedBackgroundColor = DEFAULT_BACKGROUND_COLOR;

function normalizeHexColor(value) {
    if (typeof value !== 'string') return null;
    const match = value.trim().match(/^#?([0-9a-fA-F]{6})$/);
    if (!match) return null;
    return '#' + match[1].toLowerCase();
}

function rgbToHex(r, g, b) {
    const toHex = n => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex) {
    const normalized = normalizeHexColor(hex) || DEFAULT_BACKGROUND_COLOR;
    return {
        r: parseInt(normalized.slice(1, 3), 16),
        g: parseInt(normalized.slice(3, 5), 16),
        b: parseInt(normalized.slice(5, 7), 16)
    };
}

function applyBackgroundColor(color) {
    const hex = normalizeHexColor(color) || DEFAULT_BACKGROUND_COLOR;
    document.body.style.backgroundColor = hex;
    const rgb = hexToRgb(hex);
    const luminance = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    document.body.classList.toggle('dark-bg', luminance < 140);
}

function parseRgbChannel(value) {
    const num = parseInt(value, 10);
    if (Number.isNaN(num)) return null;
    return Math.max(0, Math.min(255, num));
}

function getRgbFromInputs() {
    const r = parseRgbChannel(document.getElementById('bgR').value);
    const g = parseRgbChannel(document.getElementById('bgG').value);
    const b = parseRgbChannel(document.getElementById('bgB').value);
    if (r === null || g === null || b === null) return null;
    return { r, g, b };
}

function updateColorPreview(rgb, applyToBody) {
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    document.getElementById('colorPreview').style.backgroundColor = hex;
    document.getElementById('colorHex').textContent = hex;
    document.querySelectorAll('.color-preset').forEach(btn => {
        const presetColor = (btn.getAttribute('data-color') || '').toLowerCase();
        btn.classList.toggle('active', presetColor === hex);
    });
    if (applyToBody) applyBackgroundColor(hex);
    return hex;
}

function setColorControls(color, applyToBody) {
    const normalized = normalizeHexColor(color) || DEFAULT_BACKGROUND_COLOR;
    const rgb = hexToRgb(normalized);
    document.getElementById('bgR').value = rgb.r;
    document.getElementById('bgG').value = rgb.g;
    document.getElementById('bgB').value = rgb.b;
    updateColorPreview(rgb, applyToBody);
}

// 刷新监视范围开关的状态文案
function updateScopeToggleUI(isAll) {
    const state = document.getElementById('scopeToggleState');
    if (!state) return;
    state.textContent = `监视范围 (${isAll ? '全部网页' : '仅列表网页'})`;
}

// 刷新各内容隐藏开关的状态文案（开启 = 隐藏）
function updateHideToggleUI(key, hidden) {
    const map = {
        bilibiliHomeFeedHidden: ['biliFeedToggleState', '哔哩哔哩首页推荐'],
        bilibiliHotSearchHidden: ['biliHotSearchToggleState', '哔哩哔哩热搜'],
        douyinFeedHidden: ['douyinFeedToggleState', '抖音推荐内容'],
        douyinExtrasHidden: ['douyinExtrasToggleState', '抖音广告与杂项']
    };
    const entry = map[key];
    if (!entry) return;
    const state = document.getElementById(entry[0]);
    if (!state) return;
    state.textContent = entry[1];
    state.title = `${entry[1]}：${hidden ? '已隐藏' : '显示'}`;
}

// 渲染自定义隐藏规则列表
function renderCustomHideList(rules) {
    const listEl = document.getElementById('customHideList');
    if (!listEl) return;
    const list = Array.isArray(rules) ? rules : [];
    listEl.innerHTML = '';
    if (list.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'custom-hide-empty';
        empty.textContent = '暂无自定义隐藏规则';
        listEl.appendChild(empty);
        return;
    }
    list.forEach(rule => {
        const item = document.createElement('div');
        item.className = 'custom-hide-item';

        const host = document.createElement('span');
        host.className = 'ch-host';
        host.textContent = rule.host || '';
        host.title = rule.host || '';

        const selector = document.createElement('span');
        selector.className = 'ch-selector';
        selector.textContent = rule.selector || '';
        selector.title = rule.selector || '';

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'ch-del';
        del.title = '删除该隐藏规则';
        del.textContent = '✕';
        del.addEventListener('click', function() {
            chrome.storage.local.get(['customHideRules'], function(result) {
                const next = (result.customHideRules || []).filter(r => r.id !== rule.id);
                chrome.storage.local.set({ customHideRules: next }, function() {
                    renderCustomHideList(next);
                    showToast('已移除自定义隐藏规则');
                });
            });
        });

        item.appendChild(host);
        item.appendChild(selector);
        item.appendChild(del);
        listEl.appendChild(item);
    });
}

// 打开设置弹窗
function openSettingsModal() {
    chrome.storage.local.get([
        'reminderIntervalMinutes', 'backgroundColor', 'monitorScope',
        'releaseCooldownMinutes', 'releaseLockThreshold', 'releaseLockMinutes',
        'dailyLimitMinutes', 'continuousLimitMinutes',
        'bilibiliHomeFeedHidden', 'bilibiliHomeFeedVisible', 'bilibiliHotSearchHidden',
        'douyinFeedHidden', 'douyinExtrasHidden', 'customHideRules'
    ], function(result) {
        const interval = toIntInRange(result.reminderIntervalMinutes, 1, 1440, 15);
        document.getElementById('intervalInput').value = interval;
        document.getElementById('releaseCooldownInput').value = toIntInRange(result.releaseCooldownMinutes, 0, 1440, 10);
        document.getElementById('lockThresholdInput').value = toIntInRange(result.releaseLockThreshold, 0, 100, 5);
        document.getElementById('lockMinutesInput').value = toIntInRange(result.releaseLockMinutes, 0, 1440, 30);
        document.getElementById('dailyLimitInput').value = toIntInRange(result.dailyLimitMinutes, 0, 1440, 0);
        document.getElementById('continuousLimitInput').value = toIntInRange(result.continuousLimitMinutes, 0, 1440, 0);

        const color = normalizeHexColor(result.backgroundColor) || DEFAULT_BACKGROUND_COLOR;
        savedBackgroundColor = color;
        setColorControls(color, true);

        const scope = result.monitorScope === 'all' ? 'all' : 'list';
        const scopeToggle = document.getElementById('monitorScopeToggle');
        if (scopeToggle) {
            scopeToggle.checked = scope === 'all';
            updateScopeToggleUI(scope === 'all');
        }

        // 兼容旧键名：bilibiliHomeFeedVisible === false 表示隐藏
        const biliHidden = result.bilibiliHomeFeedHidden === true || result.bilibiliHomeFeedVisible === false;
        const biliHotSearchHidden = result.bilibiliHotSearchHidden === true;
        const douyinHidden = result.douyinFeedHidden === true;
        const douyinExtrasHidden = result.douyinExtrasHidden === true;
        const toggleStates = [
            ['biliFeedToggle', 'bilibiliHomeFeedHidden', biliHidden],
            ['biliHotSearchToggle', 'bilibiliHotSearchHidden', biliHotSearchHidden],
            ['douyinFeedToggle', 'douyinFeedHidden', douyinHidden],
            ['douyinExtrasToggle', 'douyinExtrasHidden', douyinExtrasHidden]
        ];
        toggleStates.forEach(([id, key, value]) => {
            const el = document.getElementById(id);
            if (el) el.checked = value;
            updateHideToggleUI(key, value);
        });

        renderCustomHideList(result.customHideRules);
        const settingsCard = document.querySelector('#settingsModal .settings-card');
        if (settingsCard) settingsCard.scrollTop = 0;
        document.getElementById('settingsModal').classList.add('show');
    });
}

// 关闭设置弹窗（设置项均为即时保存）
function closeSettingsModal() {
    document.getElementById('settingsModal').classList.remove('show');
}

// 数字设置项：失焦 / 变更时校验并即时保存
function bindNumberSetting(id, key, min, max, fallback, onSaved) {
    const input = document.getElementById(id);
    if (!input) return;
    const commit = function() {
        const value = toIntInRange(input.value, min, max, fallback);
        input.value = value;
        chrome.storage.local.set({ [key]: value }, function() {
            if (typeof onSaved === 'function') onSaved(value);
        });
    };
    input.addEventListener('change', commit);
    input.addEventListener('blur', commit);
}

// 隐藏开关：变更时即时保存并刷新文案
function bindHideToggle(id, key) {
    const toggle = document.getElementById(id);
    if (!toggle) return;
    toggle.addEventListener('change', function() {
        const hidden = this.checked;
        updateHideToggleUI(key, hidden);
        chrome.storage.local.set({ [key]: hidden });
        // 清理旧键，避免旧值覆盖新语义
        if (key === 'bilibiliHomeFeedHidden') {
            chrome.storage.local.remove('bilibiliHomeFeedVisible');
        }
    });
}

// ==================== 用时统计弹窗 ====================

let usagePeriod = 'week';
let usageModalOpen = false;
let usageChartTypes = ['column'];
let monitorScope = 'list';

function syncChartTypeInputs() {
    document.querySelectorAll('.chart-type-checkbox').forEach(cb => {
        cb.checked = usageChartTypes.indexOf(cb.value) >= 0;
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

// 渲染用时统计（默认周用时）
function renderUsageModal() {
    if (!usageModalOpen) return;
    document.querySelectorAll('.usage-tab').forEach(tab => {
        tab.classList.toggle('active', tab.getAttribute('data-period') === usagePeriod);
    });
    syncChartTypeInputs();

    chrome.storage.local.get(['urlBlockingRules', 'usageStats', 'usageHourly', 'blockStats'], function(result) {
        if (!usageModalOpen) return;
        const rules = (result.urlBlockingRules || []).map(normalizeRule);
        const stats = result.usageStats || {};
        const hourlyStats = result.usageHourly || {};
        const range = UsageCore.getPeriodRange(usagePeriod, new Date());
        const summary = UsageCore.renderCharts(document.getElementById('usageChart'), {
            rules,
            stats,
            hourlyStats,
            range,
            chartTypes: usageChartTypes,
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
        const tip = document.getElementById('usageScopeTip');
        if (tip) {
            tip.textContent = monitorScope === 'all'
                ? '当前监视范围：所有网页 · 仅统计页面前台实际浏览时长，后台标签不计时'
                : '当前监视范围：仅列表网页 · 仅统计页面前台实际浏览时长，后台标签不计时';
        }
    });
}

// 打开用时统计弹窗（默认展示周用时）
function openUsageModal() {
    usagePeriod = 'week';
    usageModalOpen = true;
    document.getElementById('usageModal').classList.add('show');
    renderUsageModal();
}

// 关闭用时统计弹窗
function closeUsageModal() {
    usageModalOpen = false;
    document.getElementById('usageModal').classList.remove('show');
}

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    showRandomQuote();
    loadBlockedUrls();

    // 加载背景颜色、监视范围与图表展示偏好
    chrome.storage.local.get(['backgroundColor', 'usageChartTypes', 'monitorScope'], function(result) {
        savedBackgroundColor = normalizeHexColor(result.backgroundColor) || DEFAULT_BACKGROUND_COLOR;
        applyBackgroundColor(savedBackgroundColor);
        monitorScope = result.monitorScope === 'all' ? 'all' : 'list';
        usageChartTypes = UsageCore.normalizeChartTypes(result.usageChartTypes);
        syncChartTypeInputs();
        if (usageModalOpen) renderUsageModal();
    });

    document.getElementById('addBtn').addEventListener('click', addBlockedUrl);

    // 支持回车键添加
    document.getElementById('redirectUrl').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            addBlockedUrl();
        }
    });

    // 设置弹窗
    document.getElementById('openSettings').addEventListener('click', function(e) {
        e.stopPropagation();
        openSettingsModal();
    });
    // 设置弹窗：右上角叉号关闭
    const closeSettingsBtn = document.getElementById('closeSettings');
    if (closeSettingsBtn) {
        closeSettingsBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            closeSettingsModal();
        });
    }

    // 数字设置项：即时保存
    bindNumberSetting('intervalInput', 'reminderIntervalMinutes', 1, 1440, 15, function() {
        chrome.runtime.sendMessage({ action: 'settingsUpdated' });
    });
    bindNumberSetting('releaseCooldownInput', 'releaseCooldownMinutes', 0, 1440, 10, function() {
        chrome.runtime.sendMessage({ action: 'releaseStateChanged' });
    });
    bindNumberSetting('lockThresholdInput', 'releaseLockThreshold', 0, 100, 5);
    bindNumberSetting('lockMinutesInput', 'releaseLockMinutes', 0, 1440, 30);
    bindNumberSetting('dailyLimitInput', 'dailyLimitMinutes', 0, 1440, 0);
    bindNumberSetting('continuousLimitInput', 'continuousLimitMinutes', 0, 1440, 0);

    const scopeToggleEl = document.getElementById('monitorScopeToggle');
    if (scopeToggleEl) {
        scopeToggleEl.addEventListener('change', function() {
            updateScopeToggleUI(this.checked);
            monitorScope = this.checked ? 'all' : 'list';
            chrome.storage.local.set({ monitorScope: monitorScope });
        });
    }

    // 内容隐藏开关：即时保存
    bindHideToggle('biliFeedToggle', 'bilibiliHomeFeedHidden');
    bindHideToggle('biliHotSearchToggle', 'bilibiliHotSearchHidden');
    bindHideToggle('douyinFeedToggle', 'douyinFeedHidden');
    bindHideToggle('douyinExtrasToggle', 'douyinExtrasHidden');

    // 选择页面元素隐藏
    const pickElementBtn = document.getElementById('pickElementBtn');
    if (pickElementBtn) {
        pickElementBtn.addEventListener('click', function() {
            chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
                const tab = tabs && tabs[0];
                if (!tab || !tab.id || !/^https?:/i.test(tab.url || '')) {
                    showToast('仅支持普通网页（http/https）', 'error');
                    return;
                }
                chrome.tabs.sendMessage(tab.id, { action: 'startElementPicker' }, function(resp) {
                    const err = chrome.runtime.lastError;
                    if (err || !resp || !resp.ok) {
                        showToast('无法启动元素选择器，请刷新目标页面后重试', 'error');
                        return;
                    }
                    window.close();
                });
            });
        });
    }

    // 点击遮罩区域关闭
    document.getElementById('settingsModal').addEventListener('click', function(e) {
        if (e.target === this) {
            closeSettingsModal();
        }
    });

    // 确认弹窗
    document.getElementById('confirmOk').addEventListener('click', function() {
        const cb = confirmCallback;
        closeConfirm();
        if (typeof cb === 'function') cb();
    });
    document.getElementById('confirmCancel').addEventListener('click', closeConfirm);
    document.getElementById('confirmModal').addEventListener('click', function(e) {
        if (e.target === this) closeConfirm();
    });

    // 背景颜色：预设颜色（即时保存）
    document.querySelectorAll('.color-preset').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            const color = normalizeHexColor(this.getAttribute('data-color')) || DEFAULT_BACKGROUND_COLOR;
            savedBackgroundColor = color;
            setColorControls(color, true);
            chrome.storage.local.set({ backgroundColor: color });
        });
    });

    // 背景颜色：RGB 手动输入（实时预览，change 时保存）
    ['bgR', 'bgG', 'bgB'].forEach(id => {
        const input = document.getElementById(id);
        input.addEventListener('input', function() {
            const rgb = getRgbFromInputs();
            if (rgb) updateColorPreview(rgb, true);
        });
        input.addEventListener('change', function() {
            const rgb = getRgbFromInputs();
            if (rgb) {
                const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
                savedBackgroundColor = hex;
                setColorControls(hex, true);
                chrome.storage.local.set({ backgroundColor: hex });
            } else {
                setColorControls(savedBackgroundColor, true);
            }
        });
    });

    // Esc 关闭当前打开的弹窗
    document.addEventListener('keydown', function(e) {
        if (e.key !== 'Escape') return;
        const confirmEl = document.getElementById('confirmModal');
        if (confirmEl && confirmEl.classList.contains('show')) {
            closeConfirm();
            return;
        }
        const settingsEl = document.getElementById('settingsModal');
        if (settingsEl && settingsEl.classList.contains('show')) {
            closeSettingsModal();
            return;
        }
        if (usageModalOpen) closeUsageModal();
    });

    // 用时统计弹窗
    document.getElementById('openUsage').addEventListener('click', function(e) {
        e.stopPropagation();
        openUsageModal();
    });
    document.getElementById('closeUsage').addEventListener('click', closeUsageModal);
    document.getElementById('usageModal').addEventListener('click', function(e) {
        if (e.target === this) {
            closeUsageModal();
        }
    });
    document.querySelectorAll('.usage-tab').forEach(tab => {
        tab.addEventListener('click', function(e) {
            e.stopPropagation();
            usagePeriod = this.getAttribute('data-period') || 'week';
            renderUsageModal();
        });
    });

    // 展示形式多选
    document.querySelectorAll('.chart-type-checkbox').forEach(cb => {
        cb.addEventListener('change', function(e) {
            e.stopPropagation();
            let selected = getSelectedChartTypes();
            if (selected.length === 0) {
                // 至少保留一种展示形式
                this.checked = true;
                selected = [this.value];
            }
            usageChartTypes = UsageCore.normalizeChartTypes(selected);
            syncChartTypeInputs();
            chrome.storage.local.set({ usageChartTypes: usageChartTypes });
            renderUsageModal();
        });
    });

    chrome.storage.onChanged.addListener(function(changes, areaName) {
        if (areaName !== 'local') return;
        if (changes.backgroundColor) {
            savedBackgroundColor = normalizeHexColor(changes.backgroundColor.newValue) || DEFAULT_BACKGROUND_COLOR;
            applyBackgroundColor(savedBackgroundColor);
        }
        if (changes.usageChartTypes) {
            usageChartTypes = UsageCore.normalizeChartTypes(changes.usageChartTypes.newValue);
            syncChartTypeInputs();
            if (usageModalOpen) renderUsageModal();
        }
        if (changes.monitorScope) {
            monitorScope = changes.monitorScope.newValue === 'all' ? 'all' : 'list';
            if (usageModalOpen) renderUsageModal();
        }
        if (changes.customHideRules) {
            renderCustomHideList(changes.customHideRules.newValue);
        }
        if (changes.releaseCooldownMinutes || changes.releaseLockThreshold || changes.releaseLockMinutes || changes.bilibiliHomeFeedHidden) {
            // 规则卡片的释放 / 冷静期显示不需要实时重绘；下次打开或操作时自动刷新
        }
        if (usageModalOpen && (changes.usageStats || changes.usageHourly || changes.blockStats || changes.urlBlockingRules)) {
            renderUsageModal();
        }
    });
});