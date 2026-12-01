// dsh-balance-chip — browser half: a compact balance pill in the composer's right slot,
// left of the dictation / voice buttons. Data source: the dsh-bot-tokeninfo plugin
// (GET /plugins/dsh-bot-tokeninfo/status?sessionId=…), which resolves the channel,
// reads the real balance and caches it for up to 60s.
window.__ModuleLoader__.load({ id: "dsh-balance-chip", factory(require) {
    const React = require("react");
    const h = React.createElement;

    const SLOT = "conversation.input.right";
    const ENTRY_ID = "balance-chip";
    const ORDER = -10;
    const REFRESH_MS = 60000;
    const STATUS_URL = "/plugins/dsh-bot-tokeninfo/status";
    const nf = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

    function installStyles() {
      if (document.querySelector('style[data-plugin="dsh-balance-chip"]')) return;
      const style = document.createElement("style");
      style.dataset.plugin = "dsh-balance-chip";
      style.textContent =
        ".dsh-balance-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 9px;" +
        "border-radius:999px;border:1px solid rgba(128,128,128,.28);font-size:12px;line-height:1;" +
        "opacity:.75;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:default;transition:opacity .15s ease}" +
        ".dsh-balance-chip:hover{opacity:1}" +
        ".dsh-balance-chip[data-state=error]{color:#e5484d;opacity:.9}" +
        ".dsh-balance-chip[data-state=loading]{opacity:.5}" +
        ".dsh-balance-chip[data-state=neutral]{opacity:.55}" +
        ".dsh-balance-amount{color:#4d6bfe;font-weight:600}" +
        ".dsh-balance-tip{position:fixed;top:0;left:0;z-index:9999;visibility:hidden;" +
        "min-width:210px;padding:9px 11px;border-radius:10px;font-size:12px;line-height:1.6;" +
        "background:var(--dsw-alias-bg-elevated,#232630);color:var(--dsw-alias-text-primary,#e8e8ea);" +
        "border:1px solid rgba(128,128,128,.3);box-shadow:0 8px 24px rgba(0,0,0,.28);pointer-events:none;" +
        "font-variant-numeric:tabular-nums}" +
        ".dsh-balance-tip-row{display:flex;justify-content:space-between;gap:18px}" +
        ".dsh-balance-tip-k{opacity:.62}" +
        ".dsh-balance-tip-v{font-weight:600;color:#4d6bfe}" +
        ".dsh-balance-tip-muted{opacity:.5;margin-top:4px;display:block}";
      document.head.appendChild(style);
    }

    function symbolOf(currency) {
      const code = String(currency || "").toUpperCase();
      if (code === "CNY") return "¥";
      if (code === "USD") return "$";
      if (code === "EUR") return "€";
      if (code === "CREDITS") return "";
      return code ? code + " " : "";
    }

    // dsh-bot-tokeninfo 的 /status 返回：
    // { provider, model, label, status: ok|stale|unsupported|unknown|error,
    //   balances: [{currency, amount}], credits?, updatedAt?, reason? }
    // 有余额来源就显示真实金额；该渠道没有已确认的余额接口时显示「暂不可查」，不报红。
    function viewModel(state) {
      if (!state) return { state: "loading", text: "余额 …" };
      if (state.error) return { state: "error", text: "余额 读取失败" };
      const status = state.status;
      if (status === "unsupported") return { state: "neutral", text: "余额 暂不可查" };
      if (status === "unknown") return { state: "neutral", text: "余额 未选模型" };
      if (status === "error") return { state: "error", text: "余额 读取失败" };
      const credits = typeof state.credits === "number" && Number.isFinite(state.credits) ? state.credits : null;
      const balances = Array.isArray(state.balances) ? state.balances : [];
      const parts = balances.map((item) => symbolOf(item.currency) + nf.format(item.amount));
      const stale = status === "stale";
      if (parts.length) {
        return { state: "ok", label: "余额 ", amount: parts.join(" · "), stale };
      }
      if (credits !== null) {
        return { state: "ok", label: "积分 ", amount: nf.format(credits), stale };
      }
      return { state: "error", text: "余额 读取失败" };
    }

    function tipRow(label, value, colored, key) {
      return h("div", { className: "dsh-balance-tip-row", key: key || label },
        h("span", { className: "dsh-balance-tip-k" }, label),
        h("span", { className: colored ? "dsh-balance-tip-v" : "dsh-balance-tip-k" }, value));
    }

    const REASON_TEXT = {
      UNSUPPORTED_PROVIDER: "该渠道尚无已确认的余额查询接口",
      MISSING_CREDENTIAL: "未配置该渠道的 API Key",
      MISSING_KEY: "未配置该渠道的 API Key",
      NOT_SIGNED_IN: "请先登录该渠道账号",
      RATE_LIMIT: "查询过于频繁，请稍后",
      UPSTREAM_ERROR: "上游查询失败",
      INVALID_RESPONSE: "渠道返回了无法识别的数据",
      NO_REQUEST_CONTEXT: "选择一个模型后即可确定渠道",
    };

    function Chip(props) {
        const [state, setState] = React.useState(null);
        const [anchor, setAnchor] = React.useState(null);
        const chipRef = React.useRef(null);
        const tipRef = React.useRef(null);

        React.useEffect(() => {
          const sessionId = props.sessionId;
          if (!sessionId) return;
          let alive = true;
          let controller;
          const pull = async () => {
            controller = typeof AbortController === "function" ? new AbortController() : void 0;
            try {
              const res = await fetch(
                STATUS_URL + "?sessionId=" + encodeURIComponent(sessionId),
                { method: "GET", cache: "no-store", credentials: "same-origin", signal: controller ? controller.signal : void 0 }
              );
              if (!res.ok) throw new Error("HTTP " + res.status);
              const json = await res.json();
              if (!alive) return;
              setState(json && typeof json === "object" ? json : { error: true });
            } catch (e) {
              if (!alive || (e && e.name === "AbortError")) return;
              setState({ error: true });
            }
          };
          pull();
          const timer = setInterval(pull, REFRESH_MS);
          return () => { alive = false; clearInterval(timer); if (controller) controller.abort(); };
        }, [props.sessionId]);

        React.useLayoutEffect(() => {
          if (!anchor) return;
          const tip = tipRef.current;
          const chip = chipRef.current;
          if (!tip || !chip) return;
          tip.style.visibility = "hidden";
          tip.style.transform = "none";
          const t = tip.getBoundingClientRect();
          const c = chip.getBoundingClientRect();
          const dx = c.left - t.left;
          const dy = (c.top - 8) - t.bottom;
          tip.style.transform = "translate(" + dx + "px," + dy + "px)";
          tip.style.visibility = "visible";
        }, [anchor, state]);

        const vm = viewModel(state);

        const show = (e) => {
          const node = (e && e.currentTarget) || chipRef.current ||
            (typeof document !== "undefined" ? document.querySelector(".dsh-balance-chip") : null);
          if (!node) return;
          const r = node.getBoundingClientRect();
          const width = 240;
          const left = Math.max(8, Math.min(r.left, (window.innerWidth || 1024) - width - 8));
          setAnchor({ top: r.top - 8, left });
        };
        const hide = () => setAnchor(null);

        const rows = [];
        if (state && !state.error) {
          rows.push(tipRow("渠道", state.label || state.provider || "—", false));
          if (state.model) rows.push(tipRow("模型", state.model, false));
          const balances = Array.isArray(state.balances) ? state.balances : [];
          for (const item of balances) {
            rows.push(tipRow(item.currency === "CNY" ? "余额" : item.currency + " 余额",
              symbolOf(item.currency) + nf.format(item.amount), true, "bal-" + item.currency));
          }
          if (typeof state.credits === "number" && Number.isFinite(state.credits)) {
            rows.push(tipRow("剩余积分", nf.format(state.credits), true));
          }
          if (state.status === "stale") rows.push(tipRow("状态", "旧数据（上游未刷新）", false));
          if (state.status === "unsupported") rows.push(tipRow("状态", "余额暂不可查", false));
          if (state.reason) {
            rows.push(h("div", { className: "dsh-balance-tip-muted", key: "reason" },
              REASON_TEXT[state.reason] || state.reason));
          }
          if (state.updatedAt) {
            rows.push(h("div", { className: "dsh-balance-tip-muted", key: "ts" },
              "更新于 " + new Date(state.updatedAt).toLocaleTimeString()));
          }
        } else {
          rows.push(tipRow("余额", "服务不可用", false));
        }

        const tip = anchor ? h("div", { ref: tipRef, className: "dsh-balance-tip" }, rows) : null;

        return h(React.Fragment, null,
          h("span", {
            ref: chipRef,
            className: "dsh-balance-chip",
            role: "status",
            "data-state": vm.state,
            "aria-label": "本会话渠道余额",
            onMouseEnter: show,
            onMouseLeave: hide,
            onFocus: show,
            onBlur: hide,
          },
            vm.amount
              ? [vm.label, h("span", { className: "dsh-balance-amount", key: "a" }, vm.amount)]
              : vm.text,
            vm.stale ? h("span", { key: "s", style: { opacity: 0.6 } }, "·旧") : null),
          tip);
      }

    return {
      inject: ["slots"],
      apply(ctx) {
        installStyles();
        ctx.slots.inject(SLOT, () =>
          ctx.slots.register({ name: SLOT, id: ENTRY_ID, order: ORDER }, Chip));
      },
    };
  } });
