// 自定义元素隐藏：按站点保存 CSS 选择器并隐藏对应元素，支持在页面上点选元素

(function() {
    'use strict';

    if (window.__urlBlockerSiteHideInjected) {
        return;
    }
    window.__urlBlockerSiteHideInjected = true;

    const STORAGE_KEY = 'customHideRules';
    const STYLE_ID = 'url-blocker-custom-hide-style';
    let customRules = [];

    function getHost() {
        return location.hostname.toLowerCase();
    }

    function applyRules() {
        const host = getHost();
        const selectors = customRules
            .filter(rule => rule && rule.host && String(rule.host).toLowerCase() === host && rule.selector)
            .map(rule => rule.selector);
        let style = document.getElementById(STYLE_ID);
        if (selectors.length === 0) {
            if (style && style.parentNode) style.parentNode.removeChild(style);
            return;
        }
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            (document.head || document.documentElement).appendChild(style);
        }
        style.textContent = selectors
            .map(selector => `${selector} { display: none !important; }`)
            .join('\n');
    }

    function loadRules() {
        try {
            chrome.storage.local.get([STORAGE_KEY], function(result) {
                const list = result && result[STORAGE_KEY];
                customRules = Array.isArray(list) ? list : [];
                applyRules();
            });
        } catch (e) { /* ignore */ }
    }

    try {
        chrome.storage.onChanged.addListener(function(changes, areaName) {
            if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
            const list = changes[STORAGE_KEY].newValue;
            customRules = Array.isArray(list) ? list : [];
            applyRules();
        });
    } catch (e) { /* ignore */ }

    loadRules();

    // ==================== 页面元素选择器 ====================

    let picker = null;

    function cssEscape(value) {
        if (window.CSS && typeof window.CSS.escape === 'function') {
            return window.CSS.escape(value);
        }
        return String(value).replace(/[^a-zA-Z0-9_-]/g, ch => '\\' + ch);
    }

    function escapeAttr(value) {
        return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    function matchesOnly(selector, el) {
        try {
            const nodes = document.querySelectorAll(selector);
            return nodes.length === 1 && nodes[0] === el;
        } catch (e) {
            return false;
        }
    }

    function generateSelector(el) {
        const e2e = el.getAttribute('data-e2e');
        if (e2e) {
            const sel = `[data-e2e="${escapeAttr(e2e)}"]`;
            if (matchesOnly(sel, el)) return sel;
        }
        if (el.id) {
            const sel = '#' + cssEscape(el.id);
            if (matchesOnly(sel, el)) return sel;
        }

        const parts = [];
        let node = el;
        let depth = 0;
        while (node && node.nodeType === 1 && node !== document.documentElement && depth < 6) {
            let seg = node.tagName.toLowerCase();
            if (node.id) {
                seg = '#' + cssEscape(node.id);
            } else if (node.classList && node.classList.length > 0) {
                const cls = Array.from(node.classList).slice(0, 2).map(cssEscape).join('.');
                if (cls) seg += '.' + cls;
            }
            const parent = node.parentElement;
            if (parent && !node.id) {
                const sameTag = Array.from(parent.children).filter(child => child.tagName === node.tagName);
                if (sameTag.length > 1) {
                    seg += `:nth-of-type(${sameTag.indexOf(node) + 1})`;
                }
            }
            parts.unshift(seg);
            const trial = parts.join(' > ');
            if (matchesOnly(trial, el)) return trial;
            if (node.id) break;
            node = node.parentElement;
            depth++;
        }

        // 兜底：使用完整的 nth-child 路径
        parts.length = 0;
        node = el;
        while (node && node.nodeType === 1 && node !== document.documentElement) {
            let seg = node.tagName.toLowerCase();
            const parent = node.parentElement;
            if (parent) {
                seg += `:nth-child(${Array.from(parent.children).indexOf(node) + 1})`;
            }
            parts.unshift(seg);
            const trial = parts.join(' > ');
            if (matchesOnly(trial, el)) return trial;
            node = node.parentElement;
        }
        return parts.join(' > ');
    }

    function closePicker() {
        if (!picker) return;
        document.removeEventListener('mousemove', picker.onMouseMove, true);
        document.removeEventListener('click', picker.onClick, true);
        document.removeEventListener('keydown', picker.onKeyDown, true);
        window.removeEventListener('scroll', picker.onScroll, true);
        window.removeEventListener('resize', picker.onScroll, true);
        if (picker.root && picker.root.parentNode) picker.root.parentNode.removeChild(picker.root);
        picker = null;
    }

    function startPicker() {
        if (picker) return;

        const root = document.createElement('div');
        root.id = 'ub-picker-root';
        root.innerHTML = `
            <style>
                #ub-picker-root { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
                #ub-picker-highlight {
                    position: fixed;
                    z-index: 2147483646;
                    pointer-events: none;
                    border: 2px solid #007acc;
                    background: rgba(0, 122, 204, 0.18);
                    border-radius: 3px;
                    box-sizing: border-box;
                    display: none;
                }
                #ub-picker-bar {
                    position: fixed;
                    z-index: 2147483647;
                    left: 50%;
                    bottom: 20px;
                    transform: translateX(-50%);
                    width: min(520px, calc(100vw - 24px));
                    background: #ffffff;
                    color: #2c3e50;
                    border-radius: 12px;
                    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.32);
                    padding: 14px 16px;
                    box-sizing: border-box;
                    font-size: 13px;
                    line-height: 1.5;
                }
                #ub-picker-root .ub-picker-title { font-weight: 600; margin-bottom: 6px; }
                #ub-picker-root .ub-picker-desc { color: #6c757d; font-size: 12px; }
                #ub-picker-root .ub-picker-row { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
                #ub-picker-root input#ub-picker-selector {
                    flex: 1;
                    min-width: 0;
                    padding: 7px 9px;
                    border: 2px solid #e9ecef;
                    border-radius: 6px;
                    font-size: 12px;
                    font-family: monospace;
                    color: #2c3e50;
                    background: #fff;
                    margin: 0;
                }
                #ub-picker-root input#ub-picker-selector:focus { outline: none; border-color: #007acc; }
                #ub-picker-root button {
                    padding: 7px 12px;
                    border: none;
                    border-radius: 6px;
                    font-size: 12px;
                    font-weight: 500;
                    cursor: pointer;
                    white-space: nowrap;
                }
                #ub-picker-root .ub-picker-save { background: linear-gradient(135deg, #007acc, #005a9e); color: #fff; }
                #ub-picker-root .ub-picker-secondary { background: #e9ecef; color: #495057; }
                #ub-picker-root .ub-picker-error { color: #dc3545; font-size: 12px; margin-top: 6px; display: none; }
            </style>
            <div id="ub-picker-highlight"></div>
            <div id="ub-picker-bar">
                <div id="ub-picker-choose">
                    <div class="ub-picker-title">🎯 选择要隐藏的页面元素</div>
                    <div class="ub-picker-desc">移动鼠标高亮目标，点击选中；按 Esc 取消</div>
                </div>
                <div id="ub-picker-confirm" style="display:none;">
                    <div class="ub-picker-title">确认隐藏该元素</div>
                    <div class="ub-picker-desc">生效站点：<strong id="ub-picker-host"></strong>，仅在本网站生效</div>
                    <div class="ub-picker-row">
                        <input id="ub-picker-selector" type="text" spellcheck="false" placeholder="CSS 选择器">
                    </div>
                    <div class="ub-picker-error" id="ub-picker-error"></div>
                    <div class="ub-picker-row">
                        <button type="button" class="ub-picker-save" id="ub-picker-save">确认隐藏</button>
                        <button type="button" class="ub-picker-secondary" id="ub-picker-repick">重新选择</button>
                        <button type="button" class="ub-picker-secondary" id="ub-picker-cancel">取消</button>
                    </div>
                </div>
            </div>
        `;
        document.documentElement.appendChild(root);

        const highlight = root.querySelector('#ub-picker-highlight');
        const chooseView = root.querySelector('#ub-picker-choose');
        const confirmView = root.querySelector('#ub-picker-confirm');
        const hostEl = root.querySelector('#ub-picker-host');
        const selectorInput = root.querySelector('#ub-picker-selector');
        const errorEl = root.querySelector('#ub-picker-error');

        const state = {
            root,
            highlight,
            hoverEl: null,
            selectedEl: null,
            onMouseMove: null,
            onClick: null,
            onKeyDown: null,
            onScroll: null
        };
        picker = state;

        function updateHighlight(el) {
            if (!el || !el.isConnected) {
                highlight.style.display = 'none';
                return;
            }
            const rect = el.getBoundingClientRect();
            highlight.style.display = 'block';
            highlight.style.left = rect.left + 'px';
            highlight.style.top = rect.top + 'px';
            highlight.style.width = rect.width + 'px';
            highlight.style.height = rect.height + 'px';
        }

        function isInPicker(el) {
            return !!(el && el.closest && el.closest('#ub-picker-root'));
        }

        state.onMouseMove = function(e) {
            if (state.selectedEl) return;
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || isInPicker(el) || el === document.documentElement || el === document.body) {
                state.hoverEl = null;
                updateHighlight(null);
                return;
            }
            state.hoverEl = el;
            updateHighlight(el);
        };

        state.onScroll = function() {
            const target = state.selectedEl || state.hoverEl;
            if (target) updateHighlight(target);
        };

        state.onClick = function(e) {
            if (isInPicker(e.target)) return;
            e.preventDefault();
            e.stopPropagation();
            if (state.selectedEl) return;
            const el = document.elementFromPoint(e.clientX, e.clientY);
            if (!el || isInPicker(el) || el === document.documentElement || el === document.body) return;
            state.selectedEl = el;
            state.hoverEl = el;
            updateHighlight(el);
            chooseView.style.display = 'none';
            confirmView.style.display = 'block';
            hostEl.textContent = getHost();
            selectorInput.value = generateSelector(el);
            errorEl.style.display = 'none';
            setTimeout(function() {
                selectorInput.focus();
                selectorInput.select();
            }, 0);
        };

        state.onKeyDown = function(e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closePicker();
            }
        };

        function resetSelection() {
            state.selectedEl = null;
            confirmView.style.display = 'none';
            chooseView.style.display = 'block';
            errorEl.style.display = 'none';
            updateHighlight(null);
        }

        function showError(message) {
            errorEl.textContent = message;
            errorEl.style.display = 'block';
        }

        root.querySelector('#ub-picker-save').addEventListener('click', function(e) {
            e.stopPropagation();
            const selector = selectorInput.value.trim();
            if (!selector) {
                showError('请输入 CSS 选择器');
                return;
            }
            let valid = false;
            try {
                valid = document.querySelectorAll(selector).length > 0;
            } catch (err) {
                valid = false;
            }
            if (!valid) {
                showError('选择器无效或未匹配到当前页面元素，请检查写法');
                return;
            }
            const host = getHost();
            try {
                chrome.storage.local.get([STORAGE_KEY], function(result) {
                    const list = Array.isArray(result && result[STORAGE_KEY]) ? result[STORAGE_KEY].slice() : [];
                    if (!list.some(rule => rule.host === host && rule.selector === selector)) {
                        list.push({
                            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                            host,
                            selector,
                            createdAt: Date.now()
                        });
                        chrome.storage.local.set({ customHideRules: list }, closePicker);
                    } else {
                        closePicker();
                    }
                });
            } catch (err) {
                showError('保存失败，请刷新页面后重试');
            }
        });

        root.querySelector('#ub-picker-repick').addEventListener('click', function(e) {
            e.stopPropagation();
            resetSelection();
        });
        root.querySelector('#ub-picker-cancel').addEventListener('click', function(e) {
            e.stopPropagation();
            closePicker();
        });
        selectorInput.addEventListener('keydown', function(e) {
            e.stopPropagation();
            if (e.key === 'Enter') {
                root.querySelector('#ub-picker-save').click();
            } else if (e.key === 'Escape') {
                closePicker();
            }
        });
        root.querySelector('#ub-picker-bar').addEventListener('click', function(e) {
            e.stopPropagation();
        });

        document.addEventListener('mousemove', state.onMouseMove, true);
        document.addEventListener('click', state.onClick, true);
        document.addEventListener('keydown', state.onKeyDown, true);
        window.addEventListener('scroll', state.onScroll, true);
        window.addEventListener('resize', state.onScroll, true);
    }

    try {
        chrome.runtime.onMessage.addListener(function(request, _sender, sendResponse) {
            if (request && request.action === 'startElementPicker') {
                startPicker();
                sendResponse({ ok: true });
            }
        });
    } catch (e) { /* ignore */ }
})();
