// 抖音推荐开关：隐藏侧边栏「推荐」入口与精选页的推荐内容区
// 仅在 douyin.com 生效，其他页面不受影响

(function() {
    'use strict';

    if (window.__urlBlockerDouyinInjected) {
        return;
    }
    window.__urlBlockerDouyinInjected = true;

    const STORAGE_KEY = 'douyinFeedHidden';
    const EXTRAS_KEY = 'douyinExtrasHidden';
    const ROOT_CLASS = 'ub-hide-douyin-feed';
    const EXTRAS_CLASS = 'ub-hide-douyin-extras';
    const STYLE_ID = 'url-blocker-douyin-feed-style';

    // 默认不隐藏（开关关闭 = 正常显示）
    let feedHidden = false;
    let extrasHidden = false;

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            /* 侧边栏「推荐」入口 */
            html.${ROOT_CLASS} .tab-recommend,
            html.${ROOT_CLASS} a[href*="recommend=1"],
            html.${ROOT_CLASS} .kCzNsmN5:has(.tab-recommend) {
                display: none !important;
            }
            /* 精选页主内容区（顶部分类 Tab + 视频推荐流） */
            html.${ROOT_CLASS} .discover-tab-container,
            html.${ROOT_CLASS} .parent-route-container:has(> .discover-tab-container) {
                display: none !important;
            }
            /* 营销入口（充钻石、下载客户端）、搜索联想、右下角反馈悬浮按钮 */
            html.${EXTRAS_CLASS} #douyin-sidebar,
            html.${EXTRAS_CLASS} a[href*="webcast_openpc/pages/douyin_recharge"],
            html.${EXTRAS_CLASS} a[href*="/download/pc/"],
            html.${EXTRAS_CLASS} li.semi-dropdown-item:has(a[href*="webcast_openpc/pages/douyin_recharge"]),
            html.${EXTRAS_CLASS} li.semi-dropdown-item:has(a[href*="/download/pc/"]),
            html.${EXTRAS_CLASS} [data-e2e="search-guess-container"],
            html.${EXTRAS_CLASS} [data-e2e="search-hot-container"] {
                display: none !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function applyState() {
        ensureStyle();
        document.documentElement.classList.toggle(ROOT_CLASS, feedHidden);
        document.documentElement.classList.toggle(EXTRAS_CLASS, extrasHidden);
    }

    // 读取当前设置并监听变化（popup 中切换后立即生效，无需刷新页面）
    try {
        chrome.storage.local.get([STORAGE_KEY, EXTRAS_KEY], function(result) {
            feedHidden = !!(result && result[STORAGE_KEY] === true);
            extrasHidden = !!(result && result[EXTRAS_KEY] === true);
            applyState();
        });
        chrome.storage.onChanged.addListener(function(changes, areaName) {
            if (areaName !== 'local') return;
            if (!changes[STORAGE_KEY] && !changes[EXTRAS_KEY]) return;
            chrome.storage.local.get([STORAGE_KEY, EXTRAS_KEY], function(result) {
                feedHidden = !!(result && result[STORAGE_KEY] === true);
                extrasHidden = !!(result && result[EXTRAS_KEY] === true);
                applyState();
            });
        });
    } catch (e) {
        applyState();
    }

    applyState();
})();
