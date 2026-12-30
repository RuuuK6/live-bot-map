/* Shared helpers for Live Bot Map pages. */
(function () {
  const TZ = window.DISPLAY_TZ || "Asia/Shanghai";
  const DOING = new Set(["刚刚活跃", "近期活跃", "空闲", "暂无活动", "处理中"]);
  const WHAT = new Set(["刚刚活跃", "近期活跃", "有新动态", "暂无活动"]);

  function feedUrl() {
    const base = window.FEED_URL || "status.json";
    return base + (base.includes("?") ? "&" : "?") + "t=" + Date.now();
  }

  async function loadFeed() {
    const res = await fetch(feedUrl(), { cache: "no-store", credentials: "omit" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    return sanitizeFeed(data);
  }

  function str(v, max) {
    if (typeof v !== "string") return "";
    return v.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
  }

  function sanitizeFeed(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.bots) || !Array.isArray(d.clusters)) throw new Error("bad feed");
    const clusters = d.clusters.map(c => ({
      id: str(c.id, 40),
      name: str(c.name, 60),
      color: /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : "#94a3b8",
      count: Number(c.count) || 0,
    }));
    const cids = new Set(clusters.map(c => c.id));
    const bots = d.bots.filter(b => b && /^[0-9a-f]{8}$/.test(b.id)).map(b => ({
      id: b.id,
      name: str(b.name, 48) || "未命名 Bot",
      role: str(b.role, 110),
      cluster: cids.has(b.cluster) ? b.cluster : clusters[clusters.length - 1].id,
      last_active_ms: typeof b.last_active_ms === "number" ? b.last_active_ms : null,
      doing: DOING.has(b.doing) ? b.doing : "暂无活动",
      events_1h: Number(b.events_1h) || 0,
      events_24h: Number(b.events_24h) || 0,
      routines: Number(b.routines) || 0,
      activity: Number(b.activity) || 0,
    }));
    const ids = new Set(bots.map(b => b.id));
    const ticker = (Array.isArray(d.ticker) ? d.ticker : []).filter(t => t && ids.has(t.id)).map(t => ({
      id: t.id, name: str(t.name, 48), what: WHAT.has(t.what) ? t.what : "有新动态", at_ms: Number(t.at_ms) || 0,
    }));
    const projects = (Array.isArray(d.projects) ? d.projects : []).map(p => ({
      id: str(p.id, 40), name: str(p.name, 40), bots: (Array.isArray(p.bots) ? p.bots : []).filter(x => ids.has(x)),
    }));
    return {
      generated_at_ms: Number(d.generated_at_ms) || 0,
      stats: d.stats || {},
      clusters, bots, ticker, projects,
    };
  }

  function signature(feed) {
    return JSON.stringify([feed.generated_at_ms, feed.bots.map(b => [b.id, b.last_active_ms, b.doing, b.events_24h, b.routines]), feed.projects.length]);
  }

  function fmtTime(ms) {
    if (!ms) return "暂无记录";
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: TZ, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ms));
    } catch (e) {
      return new Date(ms).toISOString();
    }
  }

  function ago(ms, now) {
    if (!ms) return "暂无记录";
    const s = Math.max(0, Math.round(((now || Date.now()) - ms) / 1000));
    if (s < 60) return s + " 秒前";
    const m = Math.floor(s / 60);
    if (m < 60) return m + " 分钟前";
    const h = Math.floor(m / 60);
    if (h < 24) return h + " 小时前";
    return Math.floor(h / 24) + " 天前";
  }

  function state(bot, now) {
    if (!bot.last_active_ms) return "idle";
    const age = (now || Date.now()) - bot.last_active_ms;
    if (age < 10 * 60_000) return "live";
    if (age < 24 * 3600_000) return "recent";
    return "idle";
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function clusterMap(feed) {
    const m = {};
    feed.clusters.forEach(c => { m[c.id] = c; });
    return m;
  }

  window.BotMap = { TZ, loadFeed, signature, fmtTime, ago, state, esc, clusterMap };
})();
