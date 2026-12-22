import { useState } from "react";
import { Sparkles, TrendingUp, PiggyBank, MessageCircle, Send, Loader2 } from "lucide-react";
import SEO from "../components/SEO";
import ThemeToggle from "../components/ThemeToggle";
import { buildAiSummary } from "../expenseUtils";

const ask = async (mode, summary, question) => {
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

const Bullets = ({ text }) => {
  const lines = text.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
  return (
    <ul className="space-y-2.5 text-sm leading-relaxed">
      {lines.map((l, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
          <span>{l.replace(/\*\*/g, "")}</span>
        </li>
      ))}
    </ul>
  );
};

function AiCard({ Icon, title, hint, cta, expenses, mode }) {
  const [state, setState] = useState({ loading: false, text: "", error: "" });
  const run = async () => {
    setState({ loading: true, text: "", error: "" });
    try {
      setState({ loading: false, text: await ask(mode, buildAiSummary(expenses)), error: "" });
    } catch (e) {
      setState({ loading: false, text: "", error: e.message });
    }
  };
  return (
    <section className="card rounded-[2rem] p-5 mb-4">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-11 h-11 rounded-2xl bg-accent-soft text-accent flex items-center justify-center"><Icon size={20} /></div>
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-xs text-muted">{hint}</p>
        </div>
      </div>
      {state.text && <Bullets text={state.text} />}
      {state.error && <p role="alert" className="text-sm text-red-500">{state.error}</p>}
      <button
        onClick={run}
        disabled={state.loading || expenses.length === 0}
        className="mt-4 w-full min-h-11 rounded-full bg-linear-to-br from-primary to-primary-2 text-on-primary text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2 active:scale-95 transition-transform"
      >
        {state.loading ? <><Loader2 size={16} className="animate-spin" /> Thinking…</> : state.text ? "Refresh" : cta}
      </button>
      {expenses.length === 0 && <p className="text-xs text-muted text-center mt-2">Add some expenses first.</p>}
    </section>
  );
}

function Analyser({ expenses }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState({ loading: false, text: "", error: "", asked: "" });
  const examples = ["Where did most money go this month?", "Can I cut my food spending?", "Am I spending more on weekends?"];

  const submit = async (question) => {
    const text = (question ?? q).trim();
    if (!text || state.loading) return;
    setState({ loading: true, text: "", error: "", asked: text });
    try {
      setState({ loading: false, text: await ask("ask", buildAiSummary(expenses), text), error: "", asked: text });
    } catch (e) {
      setState({ loading: false, text: "", error: e.message, asked: text });
    }
  };

  return (
    <section className="card rounded-[2rem] p-5">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-11 h-11 rounded-2xl bg-accent-soft text-accent flex items-center justify-center"><MessageCircle size={20} /></div>
        <div>
          <h2 className="font-semibold">AI analyser</h2>
          <p className="text-xs text-muted">Ask anything about your spending</p>
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={300}
          placeholder="e.g. How much on food this month?"
          aria-label="Ask about your spending"
          className="flex-1 min-w-0 min-h-11 px-4 rounded-full bg-surface-2 border border-line text-sm outline-none focus:border-accent"
        />
        <button
          type="submit"
          aria-label="Ask"
          disabled={state.loading || !q.trim() || expenses.length === 0}
          className="w-11 h-11 shrink-0 rounded-full bg-linear-to-br from-primary to-primary-2 text-on-primary flex items-center justify-center disabled:opacity-50 active:scale-95 transition-transform"
        >
          <Send size={16} />
        </button>
      </form>
      {!state.asked && (
        <div className="flex flex-wrap gap-2 mt-3">
          {examples.map((ex) => (
            <button key={ex} onClick={() => { setQ(ex); submit(ex); }} disabled={expenses.length === 0}
              className="text-xs px-3 py-1.5 rounded-full bg-surface-2 border border-line text-muted disabled:opacity-50">
              {ex}
            </button>
          ))}
        </div>
      )}
      {state.asked && <p className="mt-4 mb-2 text-xs font-semibold text-muted">“{state.asked}”</p>}
      {state.loading && <p className="text-sm text-muted flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Thinking…</p>}
      {state.text && <Bullets text={state.text} />}
      {state.error && <p role="alert" className="text-sm text-red-500">{state.error}</p>}
    </section>
  );
}

export default function Insights({ expenses = [] }) {
  return (
    <div className="min-h-screen px-4 pt-safe pb-nav max-w-md mx-auto">
      <SEO title="AI Insights – Expensio" description="AI spending insights, budget tips and an analyser for your expenses." />
      <header className="flex justify-between items-center mb-6 px-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted flex items-center gap-1.5">
            <Sparkles size={12} className="text-accent" /> Powered by AI
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Insights<span className="text-accent">.</span></h1>
        </div>
        <ThemeToggle />
      </header>
      <AiCard Icon={TrendingUp} title="Spending insights" hint="Patterns in your expenses" cta="Analyse my spending" expenses={expenses} mode="insights" />
      <AiCard Icon={PiggyBank} title="Budget tips" hint="Ways to save more" cta="Get budget tips" expenses={expenses} mode="tips" />
      <Analyser expenses={expenses} />
      <p className="text-xs text-muted text-center mt-4 px-4">Sends a summary of your expenses to an AI service. Advice is a guide, not financial advice.</p>
    </div>
  );
}
