// 哔哩哔哩内容隐藏开关：
// 1. 首页推荐流（仅 www.bilibili.com 首页生效）
// 2. 搜索框下拉中的「bilibili热搜」榜单（头部搜索框与搜索页搜索框均生效）

(function() {
    'use strict';

    if (window.__urlBlockerBilibiliInjected) {
        return;
    }
    window.__urlBlockerBilibiliInjected = true;

    const STORAGE_KEY = 'bilibiliHomeFeedHidden';
    const HOT_SEARCH_KEY = 'bilibiliHotSearchHidden';
    const LEGACY_KEY = 'bilibiliHomeFeedVisible';
    const ROOT_CLASS = 'ub-hide-bili-feed';
    const HOT_SEARCH_CLASS = 'ub-hide-bili-hot-search';
    const STYLE_ID = 'url-blocker-bilibili-feed-style';

    // 默认不隐藏（开关关闭 = 正常显示）
    let feedHidden = false;
    let hotSearchHidden = false;
    let lastHomeState = null;

    function isHomePage() {
        const host = location.hostname.toLowerCase();
        if (host !== 'www.bilibili.com' && host !== 'bilibili.com') return false;
        const path = location.pathname;
        return path === '/' || path === '/index.html';
    }

    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            html.${ROOT_CLASS} .feed2,
            html.${ROOT_CLASS} #feed2,
            html.${ROOT_CLASS} .feed-card,
            html.${ROOT_CLASS} .bili-feed-card,
            html.${ROOT_CLASS} .recommended-swipe,
            html.${ROOT_CLASS} .grid-anchor,
            html.${ROOT_CLASS} .floor-single-card {
                display: none !important;
            }
            /* 搜索框下拉中的「bilibili热搜」（保留搜索历史与搜索联想） */
            html.${HOT_SEARCH_CLASS} .search-panel .trending,
            html.${HOT_SEARCH_CLASS} .search-panel .trending-item {
                display: none !important;
            }
            /* 没有搜索历史 / 联想可显示时，避免只剩一个空面板 */
            html.${HOT_SEARCH_CLASS} .search-panel:not(:has(.history)):not(:has(.suggestions)) {
                display: none !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function applyState() {
        const home = isHomePage();
        lastHomeState = home;
        ensureStyle();
        document.documentElement.classList.toggle(ROOT_CLASS, home && feedHidden);
        document.documentElement.classList.toggle(HOT_SEARCH_CLASS, hotSearchHidden);
    }

    function readHidden(result) {
        if (!result) return false;
        if (result[STORAGE_KEY] === true) return true;
        // 兼容旧版键名（bilibiliHomeFeedVisible: false 表示隐藏）
        return result[LEGACY_KEY] === false;
    }

    function readSettings(result) {
        feedHidden = readHidden(result);
        hotSearchHidden = !!(result && result[HOT_SEARCH_KEY] === true);
    }

    // 读取当前设置并监听变化（popup 中切换后立即生效，无需刷新页面）
    try {
        chrome.storage.local.get([STORAGE_KEY, HOT_SEARCH_KEY, LEGACY_KEY], function(result) {
            readSettings(result);
            applyState();
        });
        chrome.storage.onChanged.addListener(function(changes, areaName) {
            if (areaName !== 'local') return;
            if (!changes[STORAGE_KEY] && !changes[HOT_SEARCH_KEY] && !changes[LEGACY_KEY]) return;
            chrome.storage.local.get([STORAGE_KEY, HOT_SEARCH_KEY, LEGACY_KEY], function(result) {
                readSettings(result);
                applyState();
            });
        });
    } catch (e) {
        applyState();
    }

    // 兜底：B 站是 SPA，首页与其他页面之间切换时 URL 会变化
    window.addEventListener('popstate', applyState);
    window.addEventListener('hashchange', applyState);
    setInterval(function() {
        const home = isHomePage();
        if (home !== lastHomeState) applyState();
    }, 400);

    applyState();
})();
