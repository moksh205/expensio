import { useMemo, useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, TrendingUp, TrendingDown, PiggyBank, MessageCircle, Send, RefreshCw, Lightbulb, Wand2, CheckCircle2, AlertTriangle, Info } from "lucide-react";
import SEO from "../components/SEO";
import ThemeToggle from "../components/ThemeToggle";
import { buildAiSummary, getCategoryStyle, normalizeCategory, parseDate } from "../expenseUtils";

const inr = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const callAi = async (mode, summary, question) => {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, summary, question }),
  });
  let json = {};
  try { json = await res.json(); } catch { /* non-JSON (e.g. dev without API) */ }
  if (!res.ok) throw new Error(json.error || "AI is unavailable. Try again later.");
  return json.text || "";
};

const toLines = (text) =>
  text.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").replace(/\*\*/g, "").trim()).filter(Boolean);

const STYLES = {
  good: { Icon: CheckCircle2, chip: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400", bar: "bg-emerald-500" },
  warn: { Icon: AlertTriangle, chip: "bg-amber-500/15 text-amber-600 dark:text-amber-400", bar: "bg-amber-500" },
  info: { Icon: Info, chip: "bg-blue-500/12 text-blue-600 dark:text-blue-400", bar: "bg-blue-500" },
  tip: { Icon: Lightbulb, chip: "bg-accent-soft text-accent", bar: "bg-accent" },
};

const parseCards = (text) =>
  toLines(text).map((l) => {
    const [type, title, ...rest] = l.split("|").map((p) => p.trim());
    if (rest.length && STYLES[type.toLowerCase()]) return { type: type.toLowerCase(), title, body: rest.join(" | ") };
    return { type: "tip", title: "", body: l };
  });

const Money = ({ text }) =>
  text.split(/(₹\s?[\d,]+(?:\.\d+)?)/g).map((p, i) =>
    /^₹/.test(p) ? <strong key={i} className="font-bold tabular-nums text-accent">{p}</strong> : p
  );

const cacheGet = (k) => { try { return sessionStorage.getItem(k) || ""; } catch { return ""; } };
const cacheSet = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } };

const TABS = [
  { id: "insights", label: "Insights", Icon: TrendingUp },
  { id: "tips", label: "Budget", Icon: PiggyBank },
  { id: "ask", label: "Ask AI", Icon: MessageCircle },
];

function Snapshot({ expenses }) {
  const s = useMemo(() => {
    const now = new Date();
    const m = now.getMonth(), y = now.getFullYear();
    const pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y;
    let cur = 0, prev = 0;
    const cats = {};
    for (const e of expenses) {
      const d = parseDate(e), a = Number(e.amount) || 0;
      if (d.getMonth() === m && d.getFullYear() === y) {
        cur += a;
        const c = normalizeCategory(e);
        cats[c] = (cats[c] || 0) + a;
      } else if (d.getMonth() === pm && d.getFullYear() === py) prev += a;
    }
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
    const change = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
    const dayAvg = cur / Math.max(1, now.getDate());
    return { cur, change, top, dayAvg, month: now.toLocaleDateString("en-IN", { month: "long" }) };
  }, [expenses]);

  const topStyle = s.top ? getCategoryStyle(s.top[0], 16) : null;
  const up = s.change !== null && s.change > 0;

  return (
    <section className="card rounded-[2rem] p-5 mb-4 relative overflow-hidden">
      <div className="absolute -right-14 -top-14 w-48 h-48 rounded-full bg-accent-soft blur-3xl pointer-events-none" />
      <p className="relative text-xs font-semibold uppercase tracking-[0.18em] text-muted">{s.month} so far</p>
      <div className="relative mt-1 flex items-end justify-between gap-3">
        <p className="font-display text-4xl font-extrabold tabular-nums text-gradient">{inr(s.cur)}</p>
        {s.change !== null && (
          <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-surface-2 border border-line ${up ? "text-red-500 dark:text-red-400" : "text-cash dark:text-emerald-400"}`}>
            {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {up ? "+" : ""}{s.change}%
          </span>
        )}
      </div>
      <div className="relative mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="text-[11px] uppercase tracking-wider text-muted">Daily avg</p>
          <p className="font-semibold tabular-nums mt-0.5">{inr(s.dayAvg)}</p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-muted">Top category</p>
          {s.top ? (
            <p className="font-semibold mt-0.5 flex items-center gap-1.5 truncate">
              <span className={`w-6 h-6 shrink-0 rounded-lg flex items-center justify-center ${topStyle.color}`}>{topStyle.icon}</span>
              <span className="truncate">{s.top[0]}</span>
            </p>
          ) : <p className="text-muted mt-0.5">—</p>}
        </div>
      </div>
    </section>
  );
}

const Skeleton = () => (
  <div className="space-y-3" role="status" aria-label="AI is thinking">
    {[90, 75, 85, 60].map((w, i) => (
      <div key={i} className="h-14 rounded-2xl bg-surface-2 animate-pulse" style={{ width: `${w}%` }} />
    ))}
  </div>
);

function Results({ cards }) {
  return (
    <ul className="space-y-3">
      {cards.map((c, i) => {
        const st = STYLES[c.type];
        return (
          <motion.li
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            className="card rounded-3xl p-4 flex gap-3.5 relative overflow-hidden"
          >
            <span className={`absolute left-0 top-4 bottom-4 w-1 rounded-r-full ${st.bar}`} />
            <span className={`w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center ${st.chip}`}>
              <st.Icon size={18} />
            </span>
            <div className="min-w-0">
              {c.title && <p className="font-semibold leading-snug">{c.title}</p>}
              <p className={`text-sm leading-relaxed ${c.title ? "text-muted mt-0.5" : ""}`}><Money text={c.body} /></p>
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}

function Report({ mode, expenses, title, desc, cta, Icon }) {
  const cacheKey = `ai2:${mode}:${expenses.length}:${expenses[0]?.id ?? ""}`;
  const [state, setState] = useState(() => ({ loading: false, text: cacheGet(cacheKey), error: "" }));

  const run = async () => {
    setState({ loading: true, text: "", error: "" });
    try {
      const text = await callAi(mode, buildAiSummary(expenses));
      cacheSet(cacheKey, text);
      setState({ loading: false, text, error: "" });
    } catch (e) {
      setState({ loading: false, text: "", error: e.message });
    }
  };

  const empty = expenses.length === 0;
  return (
    <div>
      {!state.text && !state.loading && (
        <div className="card border-dashed rounded-[2rem] p-7 text-center">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-accent-soft text-accent flex items-center justify-center"><Icon size={24} /></div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted mt-1 mb-5">{empty ? "Add a few expenses first, then come back." : desc}</p>
          <button
            onClick={run}
            disabled={empty}
            className="inline-flex items-center gap-2 px-6 min-h-11 rounded-full bg-linear-to-br from-primary to-primary-2 text-on-primary text-sm font-semibold disabled:opacity-50 active:scale-95 transition-transform"
          >
            <Wand2 size={16} /> {cta}
          </button>
        </div>
      )}
      {state.loading && <Skeleton />}
      {state.text && !state.loading && (
        <>
          <Results cards={parseCards(state.text)} />
          <button onClick={run} className="mt-4 mx-auto flex items-center gap-1.5 text-xs font-semibold text-muted min-h-11 px-4 active:scale-95 transition-transform">
            <RefreshCw size={13} /> Refresh
          </button>
        </>
      )}
      {state.error && <p role="alert" className="mt-3 text-sm text-red-500 text-center">{state.error}</p>}
    </div>
  );
}

const SUGGESTIONS = ["Where did most money go this month?", "Can I cut my food spending?", "Do I spend more on weekends?"];

function Chat({ expenses }) {
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs, loading]);

  const send = async (text) => {
    const question = (text ?? q).trim();
    if (!question || loading || expenses.length === 0) return;
    setQ("");
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setLoading(true);
    try {
      const answer = await callAi("ask", buildAiSummary(expenses), question);
      setMsgs((m) => [...m, { role: "ai", text: answer }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "error", text: e.message }]);
    }
    setLoading(false);
  };

  return (
    <div className="card rounded-[2rem] p-4 flex flex-col h-[calc(100dvh-17rem)] min-h-[26rem]">
      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1">
        {msgs.length === 0 && (
          <div className="text-center py-4">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-accent-soft text-accent flex items-center justify-center"><MessageCircle size={22} /></div>
            <p className="font-semibold text-sm">Ask about your money</p>
            <p className="text-xs text-muted mt-1 mb-4">{expenses.length ? "Try one of these" : "Add expenses first"}</p>
            <div className="flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} disabled={!expenses.length}
                  className="text-sm text-left px-4 py-3 rounded-2xl bg-surface-2 border border-line disabled:opacity-50 active:scale-[0.98] transition-transform">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-linear-to-br from-primary to-primary-2 text-on-primary text-[15px] px-4 py-2.5">{m.text}</p>
            </div>
          ) : m.role === "error" ? (
            <p key={i} role="alert" className="text-sm text-red-500">{m.text}</p>
          ) : (
            <div key={i} className="max-w-[92%] rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3 text-[15px] leading-relaxed space-y-2">
              {toLines(m.text).map((l, j) => (
                <p key={j} className="flex gap-2"><span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent shrink-0" /><span><Money text={l} /></span></p>
              ))}
            </div>
          )
        )}
        {loading && (
          <div className="inline-flex gap-1 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3" role="status" aria-label="AI is thinking">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-2 h-2 rounded-full bg-accent animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 mt-3 pt-3 border-t border-line">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={300}
          placeholder="Ask anything…"
          aria-label="Ask about your spending"
          className="flex-1 min-w-0 min-h-12 px-4 rounded-full bg-surface-2 border border-line text-base outline-none focus:border-accent"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={loading || !q.trim() || expenses.length === 0}
          className="w-12 h-12 shrink-0 rounded-full bg-linear-to-br from-primary to-primary-2 text-on-primary flex items-center justify-center disabled:opacity-50 active:scale-95 transition-transform"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}

export default function Insights({ expenses = [] }) {
  const [tab, setTab] = useState("insights");
  const dataKey = `${expenses.length}:${expenses[0]?.id ?? ""}`;

  return (
    <div className="min-h-screen px-4 pt-safe pb-nav max-w-md mx-auto">
      <SEO title="AI Insights – Expensio" description="AI spending insights, budget tips and an analyser for your expenses." />

      <header className="flex justify-between items-center mb-6 px-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted flex items-center gap-1.5">
            <Sparkles size={12} className="text-accent" /> AI coach
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Insights<span className="text-accent">.</span></h1>
        </div>
        <ThemeToggle />
      </header>

      {tab !== "ask" && <Snapshot expenses={expenses} />}

      <div role="tablist" className="glass rounded-full p-1 flex mb-4 border border-line">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className="relative flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-sm font-semibold outline-none"
            >
              {active && (
                <motion.span layoutId="aiTab" className="absolute inset-0 rounded-full bg-accent-soft" transition={{ type: "spring", stiffness: 400, damping: 30 }} />
              )}
              <Icon size={15} className={`relative ${active ? "text-accent" : "text-muted"}`} />
              <span className={`relative ${active ? "text-accent" : "text-muted"}`}>{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {tab === "insights" && (
            <Report key={dataKey} mode="insights" expenses={expenses} Icon={TrendingUp}
              title="Spending insights" desc="Spot patterns, big purchases and how this month compares." cta="Analyse my spending" />
          )}
          {tab === "tips" && (
            <Report key={dataKey} mode="tips" expenses={expenses} Icon={PiggyBank}
              title="Budget tips" desc="Get a realistic budget and where you can save." cta="Get budget tips" />
          )}
          {tab === "ask" && <Chat expenses={expenses} />}
        </motion.div>
      </AnimatePresence>

      {tab !== "ask" && <p className="text-xs text-muted text-center mt-5 px-4">
        Sends a summary of your expenses to an AI service. Advice is a guide, not financial advice.
      </p>}
    </div>
  );
}
