importScripts('usage-core.js');

// 将旧格式（单个 redirectUrl）转换为新格式（redirectUrls 数组）
function normalizeRule(item) {
    if (item && typeof item.redirectUrl === 'string' && !Array.isArray(item.redirectUrls)) {
        item.redirectUrls = [item.redirectUrl];
    }
    if (!item.redirectUrls) {
        item.redirectUrls = [];
    }
    if (typeof item.released !== 'boolean') {
        item.released = false;
    }
    if (typeof item.reminderEnabled !== 'boolean') {
        item.reminderEnabled = false;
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

// 验证重定向URL格式
function isValidRedirectUrl(url) {
    try {
        const parsedUrl = new URL(url);
        return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
    } catch {
        return false;
    }
}

// 模拟 declarativeNetRequest 的 urlFilter 匹配
function urlMatchesFilter(url, filter) {
    if (!filter || !url) return false;
    const f = filter.toLowerCase();
    const u = url.toLowerCase();

    if (f.startsWith('||')) {
        // 域名锚点：||example.com 匹配 example.com 及其子域
        // 支持附带路径前缀：||example.com/video/ 仅匹配该域名下以 /video/ 开头的 URL
        const spec = f.slice(2);
        let domain = spec;
        let pathPrefix = '';
        const slashIdx = spec.indexOf('/');
        if (slashIdx >= 0) {
            domain = spec.slice(0, slashIdx);
            pathPrefix = spec.slice(slashIdx);
        }
        try {
            const urlObj = new URL(u);
            const host = urlObj.hostname;
            const hostMatch = host === domain || host.endsWith('.' + domain);
            if (!hostMatch) return false;
            if (!pathPrefix) return true;
            return (urlObj.pathname + urlObj.search).startsWith(pathPrefix);
        } catch {
            return false;
        }
    } else if (f.startsWith('|')) {
        // 开头锚点
        return u.startsWith(f.slice(1));
    } else if (f.endsWith('|')) {
        // 结尾锚点
        return u.endsWith(f.slice(0, -1));
    } else if (f.includes('*')) {
        // 通配符
        try {
            const regex = new RegExp('^' + f.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
            return regex.test(u);
        } catch {
            return u.includes(f);
        }
    } else {
        // 简单包含匹配
        return u.includes(f);
    }
}

// 清理旧版 DNR 动态规则（避免残留规则导致重定向到中间页）
async function clearDynamicRules() {
    try {
        const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
        const existingRuleIds = existingRules.map(rule => rule.id);
        if (existingRuleIds.length > 0) {
            await chrome.declarativeNetRequest.updateDynamicRules({
                removeRuleIds: existingRuleIds
            });
            console.log(`已移除 ${existingRuleIds.length} 条旧 DNR 规则`);
        }
    } catch (e) {
        console.error('清理 DNR 规则失败:', e);
    }
}

// 检查 URL 是否命中任一启用的例外（放行）规则
function isUrlExempt(url, rules) {
    if (!url || !rules || !rules.length) return false;
    for (const item of rules) {
        if (!item.enabled || !item.exception) continue;
        const filter = item.url.startsWith('@@') ? item.url.slice(2) : item.url;
        if (urlMatchesFilter(url, filter)) return true;
    }
    return false;
}

function pickRandomRedirect(rule) {
    const validUrls = (rule.redirectUrls || []).filter(isValidRedirectUrl);
    if (validUrls.length === 0) return null;
    return validUrls[Math.floor(Math.random() * validUrls.length)];
}

// 检查并执行随机重定向（使用规则缓存，空规则短路）
async function checkAndRedirect(tabId, url) {
    const rules = await getRules();
    if (!rules.length) return;
    if (isUrlExempt(url, rules)) return;

    for (const item of rules) {
        if (!item.enabled || item.exception || item.released) continue;
        if (!urlMatchesFilter(url, item.url)) continue;

        const chosen = pickRandomRedirect(item);
        if (!chosen) continue;

        chrome.tabs.update(tabId, { url: chosen }).catch(() => {});
        handleRuleBlocked(item.url).catch(err => console.warn('记录拦截失败:', err));
        break; // 只匹配第一条
    }
}

// 监听主框架导航，在页面加载前拦截，并结束旧页面的计时会话
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    if (details.frameId !== 0) return; // 只处理主框架
    stopUsageForTab(details.tabId).catch(() => {});
    checkAndRedirect(details.tabId, details.url);
});

// ==================== 拦截计数 / 冷静期 / 释放冷却 ====================

const DEFAULT_RELEASE_COOLDOWN_MINUTES = 10;
const DEFAULT_RELEASE_LOCK_THRESHOLD = 5;
const DEFAULT_RELEASE_LOCK_MINUTES = 30;
const RELEASE_ALARM_PREFIX = 'url-release-';
let ruleWriteQueue = Promise.resolve();

function parsePositiveInt(value, fallback) {
    const n = parseInt(value, 10);
    return Number.isNaN(n) || n < 0 ? fallback : n;
}

function getBlockDayKey(now) {
    return UsageCore.dateKey(new Date(now));
}

// 每次成功拦截后：累计拦截次数、写入每日拦截统计、达到阈值时进入「冷静期」
function handleRuleBlocked(ruleUrl) {
    const task = async () => {
        const result = await chrome.storage.local.get([
            'urlBlockingRules', 'blockStats', 'releaseLockThreshold', 'releaseLockMinutes'
        ]);
        const rules = (result.urlBlockingRules || []).map(normalizeRule);
        const rule = rules.find(r => !r.exception && r.url === ruleUrl);
        if (!rule) return;

        const now = Date.now();
        const blockStats = result.blockStats || {};
        if (!blockStats[ruleUrl]) blockStats[ruleUrl] = {};
        const dayKey = getBlockDayKey(now);
        blockStats[ruleUrl][dayKey] = (blockStats[ruleUrl][dayKey] || 0) + 1;

        let rulesChanged = false;
        if (!rule.released) {
            rule.blockCountSinceRelease = (rule.blockCountSinceRelease || 0) + 1;
            const threshold = parsePositiveInt(result.releaseLockThreshold, DEFAULT_RELEASE_LOCK_THRESHOLD);
            const lockMinutes = parsePositiveInt(result.releaseLockMinutes, DEFAULT_RELEASE_LOCK_MINUTES);
            if (threshold > 0 && lockMinutes > 0 && rule.blockCountSinceRelease >= threshold) {
                rule.releaseLockedUntil = now + lockMinutes * 60 * 1000;
                rule.blockCountSinceRelease = 0;
            }
            rulesChanged = true;
        }

        const updates = { blockStats };
        if (rulesChanged) updates.urlBlockingRules = rules;
        await chrome.storage.local.set(updates);
    };
    ruleWriteQueue = ruleWriteQueue.then(task, task).catch(err => console.warn('记录拦截失败:', err));
    return ruleWriteQueue;
}

function releaseAlarmName(ruleUrl) {
    return `${RELEASE_ALARM_PREFIX}${encodeURIComponent(ruleUrl)}`;
}

async function clearReleaseAlarm(ruleUrl) {
    try {
        await chrome.alarms.clear(releaseAlarmName(ruleUrl));
    } catch (e) { /* ignore */ }
}

// 重新安排所有「释放后自动收回」的定时器
async function rescheduleReleaseCooldowns() {
    try {
        const result = await chrome.storage.local.get(['urlBlockingRules']);
        const rules = (result.urlBlockingRules || []).map(normalizeRule);
        const wanted = new Map();
        rules.forEach(rule => {
            if (rule.released && typeof rule.releasedUntil === 'number' && rule.releasedUntil > Date.now()) {
                wanted.set(releaseAlarmName(rule.url), rule.releasedUntil);
            }
        });
        const alarms = await chrome.alarms.getAll();
        for (const alarm of alarms) {
            if (alarm.name.startsWith(RELEASE_ALARM_PREFIX) && !wanted.has(alarm.name)) {
                await chrome.alarms.clear(alarm.name);
            }
        }
        for (const [name, when] of wanted) {
            await chrome.alarms.create(name, { when });
        }
    } catch (err) {
        console.warn('安排释放冷却定时器失败:', err);
    }
}

// 将已释放的规则重新收回为拦截状态，并把当前打开的匹配标签页跳走
async function reblockRuleAndRedirect(ruleUrl, reason) {
    const result = await chrome.storage.local.get(['urlBlockingRules']);
    const rules = (result.urlBlockingRules || []).map(normalizeRule);
    const index = rules.findIndex(r => !r.exception && r.url === ruleUrl);
    if (index < 0) return false;
    const rule = rules[index];
    if (!rule.released) return false;

    rule.released = false;
    rule.releasedUntil = null;
    rule.blockCountSinceRelease = 0;
    await chrome.storage.local.set({ urlBlockingRules: rules });
    await stopReminderSession(ruleUrl);
    await clearReleaseAlarm(ruleUrl);

    const chosen = pickRandomRedirect(rule);
    if (chosen) {
        try {
            const tabs = await chrome.tabs.query({});
            for (const tab of tabs) {
                if (tab.url && urlMatchesFilter(tab.url, rule.url) && !isUrlExempt(tab.url, rules)) {
                    chrome.tabs.update(tab.id, { url: chosen }).catch(() => {});
                }
            }
        } catch (e) { /* ignore */ }
    }
    console.log(`规则已重新拦截: ${ruleUrl} (${reason})`);
    return true;
}

async function expireReleaseCooldown(ruleUrl) {
    const result = await chrome.storage.local.get(['urlBlockingRules']);
    const rules = (result.urlBlockingRules || []).map(normalizeRule);
    const rule = rules.find(r => !r.exception && r.url === ruleUrl);
    if (!rule || !rule.released) return;
    if (typeof rule.releasedUntil !== 'number' || rule.releasedUntil > Date.now() + 1000) return;
    await reblockRuleAndRedirect(ruleUrl, 'cooldown-expired');
}

// ==================== 提醒功能 ====================

const REMINDER_ALARM_PREFIX = 'url-reminder-';
const DEFAULT_REMINDER_INTERVAL = 15;

// 生成提醒 alarm 名称
function alarmNameForRule(ruleUrl) {
    return `${REMINDER_ALARM_PREFIX}${encodeURIComponent(ruleUrl)}`;
}

// 获取提醒间隔（分钟）
async function getReminderInterval() {
    const result = await chrome.storage.local.get(['reminderIntervalMinutes']);
    const interval = parseInt(result.reminderIntervalMinutes, 10);
    return Number.isNaN(interval) || interval < 1 ? DEFAULT_REMINDER_INTERVAL : interval;
}

// 开始一条规则的提醒会话
async function startReminderSession(ruleUrl) {
    const interval = await getReminderInterval();
    const alarmName = alarmNameForRule(ruleUrl);

    // 记录会话开始时间
    const sessions = (await chrome.storage.local.get(['reminderSessions'])).reminderSessions || {};
    sessions[ruleUrl] = {
        startedAt: Date.now(),
        lastRemindedAt: null,
        intervalMinutes: interval
    };
    await chrome.storage.local.set({ reminderSessions: sessions });

    // 创建一次性 alarm，首次在 interval 分钟后触发
    await chrome.alarms.create(alarmName, { delayInMinutes: interval });
    console.log(`已启动提醒会话: ${ruleUrl}, 间隔: ${interval} 分钟`);
}

// 停止一条规则的提醒会话
async function stopReminderSession(ruleUrl) {
    const alarmName = alarmNameForRule(ruleUrl);
    try {
        await chrome.alarms.clear(alarmName);
    } catch (e) {
        console.error('清除 alarm 失败:', e);
    }

    const sessions = (await chrome.storage.local.get(['reminderSessions'])).reminderSessions || {};
    if (sessions[ruleUrl]) {
        delete sessions[ruleUrl];
        await chrome.storage.local.set({ reminderSessions: sessions });
    }
    console.log(`已停止提醒会话: ${ruleUrl}`);
}

// 重新调度所有已释放且开启提醒的规则
async function rescheduleAllReminders() {
    const result = await chrome.storage.local.get(['urlBlockingRules']);
    const rules = (result.urlBlockingRules || []).map(normalizeRule);

    for (const rule of rules) {
        const alarmName = alarmNameForRule(rule.url);
        if (rule.released && rule.reminderEnabled) {
            const sessions = (await chrome.storage.local.get(['reminderSessions'])).reminderSessions || {};
            const session = sessions[rule.url];
            if (session) {
                // 已有会话，从上次提醒时间或释放时间计算下一次触发时间
                const last = session.lastRemindedAt || session.startedAt;
                const interval = (await getReminderInterval()) * 60 * 1000;
                const nextTrigger = last + interval;
                const delayMs = Math.max(0, nextTrigger - Date.now());
                await chrome.alarms.create(alarmName, { delayInMinutes: Math.max(1, delayMs / 1000 / 60) });
            } else {
                await startReminderSession(rule.url);
            }
        } else {
            await chrome.alarms.clear(alarmName);
        }
    }
}

// 找到匹配规则且已释放的活跃标签页
async function findActiveTabsForRule(ruleUrl) {
    const tabs = await chrome.tabs.query({});
    const result = await chrome.storage.local.get(['urlBlockingRules']);
    const rules = (result.urlBlockingRules || []).map(normalizeRule);
    const rule = rules.find(r => r.url === ruleUrl);
    if (!rule || !rule.released || !rule.reminderEnabled) return [];

    return tabs.filter(tab => tab.url && urlMatchesFilter(tab.url, ruleUrl));
}

// 弹出提醒（通过 content script）
async function triggerReminder(ruleUrl) {
    const tabs = await findActiveTabsForRule(ruleUrl);
    if (tabs.length === 0) {
        // 没有活跃标签页，继续下一次提醒
        const interval = await getReminderInterval();
        await chrome.alarms.create(alarmNameForRule(ruleUrl), { delayInMinutes: interval });
        return;
    }

    // 向第一个匹配的标签页发送提醒消息
    const tab = tabs[0];
    try {
        await chrome.tabs.sendMessage(tab.id, {
            action: 'showReminder',
            url: ruleUrl,
            intervalMinutes: await getReminderInterval()
        });
    } catch (e) {
        console.error('发送提醒消息失败:', e);
        // 失败时仍然继续下一次提醒，避免会话中断
        const interval = await getReminderInterval();
        await chrome.alarms.create(alarmNameForRule(ruleUrl), { delayInMinutes: interval });
    }
}

// 处理用户从提醒弹窗返回的操作
async function handleReminderResponse(ruleUrl, action) {
    if (action === 'block') {
        // 用户选择重新拦截
        const result = await chrome.storage.local.get(['urlBlockingRules']);
        const rules = (result.urlBlockingRules || []).map(normalizeRule);
        const index = rules.findIndex(r => r.url === ruleUrl);
        if (index >= 0) {
            rules[index].released = false;
            rules[index].releasedUntil = null;
            rules[index].blockCountSinceRelease = 0;
            await chrome.storage.local.set({ urlBlockingRules: rules });
        }
        await stopReminderSession(ruleUrl);
        await clearReleaseAlarm(ruleUrl);

        // 尝试将当前匹配该规则的标签页重定向
        const tabs = await chrome.tabs.query({});
        for (const tab of tabs) {
            if (tab.url && urlMatchesFilter(tab.url, ruleUrl) && !isUrlExempt(tab.url, rules)) {
                const validUrls = rules[index].redirectUrls.filter(isValidRedirectUrl);
                if (validUrls.length > 0) {
                    const chosen = validUrls[Math.floor(Math.random() * validUrls.length)];
                    chrome.tabs.update(tab.id, { url: chosen }).catch(() => {});
                }
                break;
            }
        }
    } else if (action === 'continue') {
        // 用户选择继续使用，记录本次提醒时间并继续下一次
        const sessions = (await chrome.storage.local.get(['reminderSessions'])).reminderSessions || {};
        if (sessions[ruleUrl]) {
            sessions[ruleUrl].lastRemindedAt = Date.now();
            sessions[ruleUrl].intervalMinutes = await getReminderInterval();
            await chrome.storage.local.set({ reminderSessions: sessions });
        }
        const interval = await getReminderInterval();
        await chrome.alarms.create(alarmNameForRule(ruleUrl), { delayInMinutes: interval });
    }
}

// ==================== 访问计时 ====================

const USAGE_TICK_MAX_GAP_MS = 5000;      // 两次前台心跳的最大有效间隔，超过视为休眠/挂起/中断
const USAGE_FLUSH_INTERVAL_MS = 4000;    // 累积数据写入存储的间隔
const USAGE_FLUSH_ALARM = 'usage-flush';

let rulesCache = null;
let rulesLoadPromise = null;
let rulesLoadSeq = 0;

// 读取规则缓存（包括已释放与未释放的所有规则）
async function getRules() {
    if (rulesCache) return rulesCache;
    if (!rulesLoadPromise) {
        const seq = rulesLoadSeq;
        rulesLoadPromise = chrome.storage.local.get(['urlBlockingRules']).then(result => {
            const loaded = (result.urlBlockingRules || []).map(normalizeRule);
            if (seq === rulesLoadSeq) {
                rulesCache = loaded;
                rulesLoadPromise = null;
                return rulesCache;
            }
            // 加载期间规则已被更新，丢弃旧结果
            return rulesCache || loaded;
        }).catch(err => {
            if (seq === rulesLoadSeq) {
                rulesLoadPromise = null;
            }
            throw err;
        });
    }
    return rulesLoadPromise;
}

function refreshRulesCache(newRules) {
    rulesLoadSeq++;
    rulesCache = (newRules || []).map(normalizeRule);
    rulesLoadPromise = null;
}

function invalidateRulesCache() {
    rulesLoadSeq++;
    rulesCache = null;
    rulesLoadPromise = null;
}

// 查找 URL 命中的第一条规则（忽略 released 状态，仅启用中的拦截规则）
async function findTrackingRule(url) {
    if (!url) return null;
    const rules = await getRules();
    for (const item of rules) {
        if (!item.enabled || item.exception) continue;
        if (urlMatchesFilter(url, item.url)) return item;
    }
    return null;
}

// 监视范围：'list' 仅列表网页（默认），'all' 监视所有网页
let monitorScopeCache = 'list';
let monitorScopeReady = false;
let monitorScopePromise = null;

async function getMonitorScope() {
    if (monitorScopeReady) return monitorScopeCache;
    if (!monitorScopePromise) {
        monitorScopePromise = chrome.storage.local.get(['monitorScope']).then(result => {
            monitorScopeCache = result.monitorScope === 'all' ? 'all' : 'list';
            monitorScopeReady = true;
            monitorScopePromise = null;
            return monitorScopeCache;
        }).catch(err => {
            monitorScopePromise = null;
            throw err;
        });
    }
    return monitorScopePromise;
}

function refreshMonitorScope(value) {
    monitorScopeCache = value === 'all' ? 'all' : 'list';
    monitorScopeReady = true;
    monitorScopePromise = null;
}

// 解析当前页面在对应监视模式下的计时键：
//   list -> 命中的列表规则表达式；all -> 站点域名（带统一前缀，避免与列表统计键冲突）
async function resolveTrackingKey(url) {
    if (!url) return null;
    const scope = await getMonitorScope();
    if (scope === 'all') {
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
            const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
            return host ? UsageCore.ALL_SITE_PREFIX + host : null;
        } catch {
            return null;
        }
    }
    const rule = await findTrackingRule(url);
    return rule ? rule.url : null;
}

// 当前前台计时会话（同一时刻最多一个页面在前台计时）
let activeUsage = null; // { tabId, windowId, ruleUrl, lastTick, sessionStart }

// 使用时长上限（每日 / 单次连续）设置缓存
let usageLimitCache = null;
async function getUsageLimits() {
    if (!usageLimitCache) {
        const result = await chrome.storage.local.get(['dailyLimitMinutes', 'continuousLimitMinutes']);
        usageLimitCache = {
            daily: parsePositiveInt(result.dailyLimitMinutes, 0),
            continuous: parsePositiveInt(result.continuousLimitMinutes, 0)
        };
    }
    return usageLimitCache;
}

const limitRevokeLocks = new Set();

// 已释放规则达到每日 / 连续使用上限时自动收回并跳转
async function maybeEnforceUsageLimits(tabId, trackingKey, usage) {
    if (!trackingKey || trackingKey.startsWith(UsageCore.ALL_SITE_PREFIX)) return;
    const limits = await getUsageLimits();
    if (!limits.daily && !limits.continuous) return;
    if (limitRevokeLocks.has(trackingKey)) return;

    const now = Date.now();
    let reason = '';
    if (limits.continuous > 0 && now - usage.sessionStart >= limits.continuous * 60 * 1000) {
        reason = 'continuous-limit';
    }
    if (!reason && limits.daily > 0) {
        const dayKey = UsageCore.dateKey(new Date(now));
        const stored = await chrome.storage.local.get(['usageStats']);
        const persisted = ((stored.usageStats || {})[trackingKey] || {})[dayKey] || 0;
        const pending = ((pendingUsage[trackingKey] || {})[dayKey]) || 0;
        if (persisted + pending >= limits.daily * 60 * 1000) {
            reason = 'daily-limit';
        }
    }
    if (!reason) return;

    const rules = await getRules();
    const rule = rules.find(r => r.enabled && !r.exception && r.url === trackingKey);
    if (!rule || !rule.released) return;

    limitRevokeLocks.add(trackingKey);
    try {
        await flushPendingUsage();
        await reblockRuleAndRedirect(trackingKey, reason);
    } finally {
        limitRevokeLocks.delete(trackingKey);
    }
}
let pendingUsage = {};  // { [key]: { [dateKey]: ms } }
let pendingHourly = {}; // { [key]: { [dateKey]: { [hour]: ms } } }
let lastFlushAt = 0;
let flushQueue = Promise.resolve();

function addPendingHourly(key, dayKey, hour, ms) {
    if (!(ms > 0)) return;
    if (!pendingHourly[key]) pendingHourly[key] = {};
    if (!pendingHourly[key][dayKey]) pendingHourly[key][dayKey] = {};
    pendingHourly[key][dayKey][hour] = (pendingHourly[key][dayKey][hour] || 0) + ms;
}

function addPendingUsage(key, dayKey, ms, hour) {
    if (!(ms > 0)) return;
    if (!pendingUsage[key]) pendingUsage[key] = {};
    pendingUsage[key][dayKey] = (pendingUsage[key][dayKey] || 0) + ms;
    if (typeof hour === 'number') {
        addPendingHourly(key, dayKey, hour, ms);
    }
}

function mergePendingSnapshot(snapshot, snapshotHourly) {
    Object.keys(snapshot || {}).forEach(key => {
        const dayMap = snapshot[key];
        Object.keys(dayMap).forEach(dayKey => addPendingUsage(key, dayKey, dayMap[dayKey]));
    });
    Object.keys(snapshotHourly || {}).forEach(key => {
        const dayMap = snapshotHourly[key];
        Object.keys(dayMap).forEach(dayKey => {
            const hourMap = dayMap[dayKey];
            Object.keys(hourMap).forEach(hour => addPendingHourly(key, dayKey, Number(hour), hourMap[hour]));
        });
    });
}

function flushPendingUsage() {
    const hasDaily = Object.keys(pendingUsage).length > 0;
    const hasHourly = Object.keys(pendingHourly).length > 0;
    if (!hasDaily && !hasHourly) return flushQueue;

    const snapshot = pendingUsage;
    const snapshotHourly = pendingHourly;
    pendingUsage = {};
    pendingHourly = {};
    lastFlushAt = Date.now();

    flushQueue = flushQueue.then(async () => {
        const result = await chrome.storage.local.get(['usageStats', 'usageHourly']);
        const stats = result.usageStats || {};
        const hourly = result.usageHourly || {};

        Object.keys(snapshot).forEach(key => {
            if (!stats[key]) stats[key] = {};
            const dayMap = snapshot[key];
            Object.keys(dayMap).forEach(dayKey => {
                stats[key][dayKey] = (stats[key][dayKey] || 0) + dayMap[dayKey];
            });
        });

        Object.keys(snapshotHourly).forEach(key => {
            if (!hourly[key]) hourly[key] = {};
            const dayMap = snapshotHourly[key];
            Object.keys(dayMap).forEach(dayKey => {
                if (!hourly[key][dayKey]) hourly[key][dayKey] = {};
                const hourMap = dayMap[dayKey];
                Object.keys(hourMap).forEach(hour => {
                    hourly[key][dayKey][hour] = (hourly[key][dayKey][hour] || 0) + hourMap[hour];
                });
            });
        });

        await chrome.storage.local.set({ usageStats: stats, usageHourly: hourly });
    }).catch(err => {
        console.warn('写入用时统计失败:', err);
        mergePendingSnapshot(snapshot, snapshotHourly);
    });
    return flushQueue;
}

// 结束当前会话：只追加 lastTick 到停止边界之间的尾段，且间隔必须有效
function finalizeActiveUsage(now) {
    if (!activeUsage) return false;
    const delta = now - activeUsage.lastTick;
    if (delta > 0 && delta <= USAGE_TICK_MAX_GAP_MS) {
        const date = new Date(now);
        addPendingUsage(activeUsage.ruleUrl, UsageCore.dateKey(date), delta, date.getHours());
    }
    activeUsage = null;
    return true;
}

async function stopUsageForTab(tabId, now) {
    if (!activeUsage || activeUsage.tabId !== tabId) return;
    finalizeActiveUsage(typeof now === 'number' ? now : Date.now());
    await flushPendingUsage();
}

async function stopAllUsage(now) {
    if (!activeUsage) return;
    finalizeActiveUsage(typeof now === 'number' ? now : Date.now());
    await flushPendingUsage();
}

// 内容脚本在前台每秒上报一次心跳；后台只累计相邻两次有效前台确认之间的时间
async function handleUsageTick(request, sender, sendResponse) {
    const tab = sender && sender.tab;
    if (!tab || typeof tab.id !== 'number' || (typeof sender.frameId === 'number' && sender.frameId !== 0)) {
        sendResponse({ tracked: false, ruleUrl: null });
        return;
    }

    const pageUrl = (request && request.url) || sender.url || tab.url || '';
    const trackingKey = await resolveTrackingKey(pageUrl);
    if (!trackingKey) {
        await stopUsageForTab(tab.id);
        sendResponse({ tracked: false, ruleUrl: null });
        return;
    }

    const now = Date.now();
    if (activeUsage && activeUsage.tabId === tab.id && activeUsage.ruleUrl === trackingKey) {
        const delta = now - activeUsage.lastTick;
        if (delta > 0 && delta <= USAGE_TICK_MAX_GAP_MS) {
            const date = new Date(now);
            addPendingUsage(trackingKey, UsageCore.dateKey(date), delta, date.getHours());
        }
        // 间隔过大时仅重置起点，不把休眠/挂起的时间计入
        activeUsage.lastTick = now;
        activeUsage.windowId = tab.windowId;
    } else {
        // 新会话从当前前台确认时刻开始计时
        activeUsage = {
            tabId: tab.id,
            windowId: tab.windowId,
            ruleUrl: trackingKey,
            lastTick: now,
            sessionStart: now
        };
    }

    if (now - lastFlushAt >= USAGE_FLUSH_INTERVAL_MS) {
        flushPendingUsage();
    }

    maybeEnforceUsageLimits(tab.id, trackingKey, activeUsage).catch(err => console.warn('检查使用上限失败:', err));
    maybePushWeeklyReport(tab.id).catch(err => console.warn('周报推送检查失败:', err));
    sendResponse({ tracked: true, ruleUrl: trackingKey });
}

async function handleUsageStop(sender) {
    const tab = sender && sender.tab;
    if (!tab || typeof tab.id !== 'number') return;
    await stopUsageForTab(tab.id, Date.now());
}

// 页面跳转 / SPA 路由变化时，更新内容脚本的计时跟踪状态
function notifyTrackingState(tabId, url) {
    resolveTrackingKey(url).then(trackingKey => {
        if (!trackingKey) {
            stopUsageForTab(tabId).catch(() => {});
        }
        chrome.tabs.sendMessage(tabId, {
            action: 'trackingState',
            ruleUrl: trackingKey || null
        }).catch(() => {});
    }).catch(() => {});
}

async function broadcastTrackingStates() {
    try {
        const tabs = await chrome.tabs.query({});
        await Promise.all(tabs.map(async tab => {
            if (!tab.url || !/^(https?|file):/i.test(tab.url)) return;
            const trackingKey = await resolveTrackingKey(tab.url);
            try {
                await chrome.tabs.sendMessage(tab.id, {
                    action: 'trackingState',
                    ruleUrl: trackingKey || null
                });
            } catch {
                // 页面可能没有内容脚本
            }
        }));
    } catch (err) {
        console.warn('广播计时状态失败:', err);
    }
}

chrome.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0) return;
    stopUsageForTab(details.tabId).catch(() => {});
    notifyTrackingState(details.tabId, details.url);
});

chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
    if (details.frameId !== 0) return;
    notifyTrackingState(details.tabId, details.url);
});

chrome.webNavigation.onReferenceFragmentUpdated.addListener((details) => {
    if (details.frameId !== 0) return;
    notifyTrackingState(details.tabId, details.url);
});

chrome.tabs.onActivated.addListener((activeInfo) => {
    if (activeUsage && activeUsage.tabId !== activeInfo.tabId) {
        stopUsageForTab(activeUsage.tabId).catch(() => {});
    }
});

chrome.tabs.onRemoved.addListener((tabId) => {
    if (activeUsage && activeUsage.tabId === tabId) {
        stopUsageForTab(tabId).catch(() => {});
    }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
    if (!activeUsage) return;
    if (windowId === chrome.windows.WINDOW_ID_NONE || activeUsage.windowId !== windowId) {
        stopUsageForTab(activeUsage.tabId).catch(() => {});
    }
});

// ==================== 周报推送 ====================

let weeklyReportState = null;
let weeklyReportStatePromise = null;
let weeklyPushInFlight = null;

async function getWeeklyReportState() {
    if (weeklyReportState) return weeklyReportState;
    if (!weeklyReportStatePromise) {
        weeklyReportStatePromise = chrome.storage.local.get(['weeklyReportState']).then(result => {
            weeklyReportState = result.weeklyReportState || {};
            weeklyReportStatePromise = null;
            return weeklyReportState;
        }).catch(err => {
            weeklyReportStatePromise = null;
            throw err;
        });
    }
    return weeklyReportStatePromise;
}

function pruneWeeklyReportState(state) {
    const keys = Object.keys(state).sort();
    while (keys.length > 8) {
        delete state[keys.shift()];
    }
}

// 当前应推送的周报：上一个完整自然周（周一为起点）
// 周一 00:00 起生效；周一未访问则整周内下次访问任意列表 URL 时顺延推送；到下一个周一切换为新一期周报
function getDueReportWeekStart(now) {
    const todayKey = UsageCore.dateKey(new Date(now));
    const currentWeekStart = UsageCore.weekStartKey(todayKey);
    return UsageCore.shiftDateKey(currentWeekStart, -7);
}

async function maybePushWeeklyReport(tabId) {
    if (weeklyPushInFlight) return;
    const reportId = getDueReportWeekStart(Date.now());
    weeklyPushInFlight = reportId;

    try {
        const state = await getWeeklyReportState();
        const entry = state[reportId];
        // 已推送过或用户已点击查看：不再推送
        if (entry && (entry.pushedAt || entry.viewedAt)) return;

        const scope = await getMonitorScope();
        let rules = [];
        if (scope === 'list') {
            rules = await getRules();
            if (!rules.length) return;
        }

        await flushPendingUsage();
        const result = await chrome.storage.local.get(['usageStats', 'usageHourly', 'blockStats']);
        const weekEnd = UsageCore.shiftDateKey(reportId, 6);
        const range = {
            period: 'week',
            startKey: reportId,
            endKey: weekEnd
        };
        const items = UsageCore.buildScopedUsageSummary(scope, rules, result.usageStats || {}, range);
        const totalMs = items.reduce((sum, item) => sum + item.ms, 0);
        const blockSummary = UsageCore.buildBlockSummary(result.blockStats || {}, range);
        const trend = UsageCore.buildTrendData({
            scope,
            rules,
            stats: result.usageStats || {},
            hourlyStats: result.usageHourly || {},
            range
        });

        try {
            await chrome.tabs.sendMessage(tabId, {
                action: 'showWeeklyReportPush',
                reportId,
                weekStart: reportId,
                weekEnd,
                items,
                totalMs,
                trend,
                blockTotal: blockSummary.total,
                blockTop: blockSummary.items[0] || null
            });
        } catch {
            return; // 标签页可能已关闭或正在跳转，下次访问再尝试
        }

        const latestState = await getWeeklyReportState();
        latestState[reportId] = Object.assign({}, latestState[reportId], { pushedAt: Date.now() });
        pruneWeeklyReportState(latestState);
        weeklyReportState = latestState;
        await chrome.storage.local.set({ weeklyReportState: latestState });
    } finally {
        if (weeklyPushInFlight === reportId) weeklyPushInFlight = null;
    }
}

async function handleWeeklyReportViewed(reportId, sendResponse) {
    if (!reportId) {
        sendResponse({ ok: false });
        return;
    }
    try {
        const now = Date.now();
        const state = await getWeeklyReportState();
        const entry = state[reportId] || {};
        entry.viewedAt = entry.viewedAt || now;
        entry.pushedAt = entry.pushedAt || now;
        state[reportId] = entry;
        pruneWeeklyReportState(state);
        weeklyReportState = state;
        await chrome.storage.local.set({ weeklyReportState: state });
        // 周报改为在当前页面的悬浮窗中展示，不再打开新标签页
        sendResponse({ ok: true });
    } catch (err) {
        console.warn('处理周报查看失败:', err);
        sendResponse({ ok: false });
    }
}

async function ensureUsageAlarm() {
    try {
        const existing = await chrome.alarms.get(USAGE_FLUSH_ALARM);
        if (!existing) {
            await chrome.alarms.create(USAGE_FLUSH_ALARM, { periodInMinutes: 1 });
        }
    } catch (err) {
        console.warn('创建计时刷新定时器失败:', err);
    }
}

// 监听 alarm
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === USAGE_FLUSH_ALARM) {
        if (activeUsage && Date.now() - activeUsage.lastTick > USAGE_TICK_MAX_GAP_MS) {
            activeUsage = null; // 长时间无前台心跳，视为已离开前台，不计入该段间隔
        }
        flushPendingUsage();
    } else if (alarm.name.startsWith(REMINDER_ALARM_PREFIX)) {
        const ruleUrl = decodeURIComponent(alarm.name.slice(REMINDER_ALARM_PREFIX.length));
        triggerReminder(ruleUrl);
    } else if (alarm.name.startsWith(RELEASE_ALARM_PREFIX)) {
        const ruleUrl = decodeURIComponent(alarm.name.slice(RELEASE_ALARM_PREFIX.length));
        expireReleaseCooldown(ruleUrl).catch(err => console.warn('处理释放冷却失败:', err));
    }
});

// 监听存储变化以保持规则/监视范围缓存同步
chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.urlBlockingRules) {
        refreshRulesCache(changes.urlBlockingRules.newValue || []);
        broadcastTrackingStates();
    }
    if (changes.monitorScope) {
        refreshMonitorScope(changes.monitorScope.newValue);
        broadcastTrackingStates();
    }
    if (changes.dailyLimitMinutes || changes.continuousLimitMinutes) {
        usageLimitCache = null;
    }
});

// 监听来自 popup / content / options 的消息
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if (request.action === 'updateRules') {
        invalidateRulesCache();
        getRules().then(() => broadcastTrackingStates()).catch(() => {});
        sendResponse({ status: 'rules_updated' });
        return true;
    } else if (request.action === 'getRulesInfo') {
        sendResponse({ activeRuleCount: 0, currentRuleIds: [] });
        return true;
    } else if (request.action === 'startReminderSession' && request.rule && request.rule.url) {
        startReminderSession(request.rule.url);
        sendResponse({ status: 'started' });
        return true;
    } else if (request.action === 'stopReminderSession' && request.rule && request.rule.url) {
        stopReminderSession(request.rule.url);
        sendResponse({ status: 'stopped' });
        return true;
    } else if (request.action === 'settingsUpdated') {
        rescheduleAllReminders();
        sendResponse({ status: 'rescheduled' });
        return true;
    } else if (request.action === 'releaseStateChanged') {
        rescheduleReleaseCooldowns().then(() => sendResponse({ status: 'ok' })).catch(() => sendResponse({ status: 'error' }));
        return true;
    } else if (request.action === 'reminderResponse' && request.url) {
        handleReminderResponse(request.url, request.response);
        sendResponse({ status: 'handled' });
        return true;
    } else if (request.action === 'getTrackingState') {
        const pageUrl = request.url || sender.url || (sender.tab && sender.tab.url) || '';
        resolveTrackingKey(pageUrl).then(trackingKey => {
            sendResponse({ ruleUrl: trackingKey || null });
        }).catch(() => {
            sendResponse({ ruleUrl: null });
        });
        return true;
    } else if (request.action === 'usageTick') {
        handleUsageTick(request, sender, sendResponse).catch(err => {
            console.warn('处理计时心跳失败:', err);
            try {
                sendResponse({ tracked: false, ruleUrl: null });
            } catch { /* ignore */ }
        });
        return true;
    } else if (request.action === 'usageStop') {
        handleUsageStop(sender).then(() => {
            sendResponse({ ok: true });
        }).catch(() => {
            sendResponse({ ok: false });
        });
        return true;
    } else if (request.action === 'weeklyReportViewed') {
        handleWeeklyReportViewed(request.reportId, sendResponse);
        return true;
    }
    return true;
});

// 扩展安装或启动时清理旧版 DNR 规则，并恢复提醒调度
chrome.runtime.onStartup.addListener(() => {
    clearDynamicRules();
    rescheduleAllReminders();
    rescheduleReleaseCooldowns();
    ensureUsageAlarm();
});
chrome.runtime.onInstalled.addListener(() => {
    clearDynamicRules();
    rescheduleAllReminders();
    rescheduleReleaseCooldowns();
    ensureUsageAlarm();
});

ensureUsageAlarm();
