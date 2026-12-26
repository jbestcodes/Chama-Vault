import { Link } from "react-router-dom";
import {
  PiggyBank, HandCoins, RefreshCw, Users, Link2, ClipboardCheck, Bell, ShieldCheck, Check,
} from "lucide-react";
import { Badge } from "../components/ui";
import { money } from "../lib/format";
import useSEO from "../hooks/useSEO";
import meetingArt from "../media/chama-meeting.svg";
import merryArt from "../media/merry-go-round.svg";

// Everything shown in the previews is made up and labelled "Example" on the page.
const exampleSavings = [
  { name: "Wanjiru Kamau", amount: 2000, tone: "ok", label: "Paid" },
  { name: "Brian Otieno", amount: 2000, tone: "ok", label: "Paid" },
  { name: "Akinyi Achieng", amount: 1500, tone: "warn", label: "500 short" },
  { name: "Joseph Mwangi", amount: 0, tone: "neutral", label: "Not yet" },
];

// Inline styles cannot hold media queries, so page layout lives here.
const css = `
.home { color: var(--ink); }
.home-wrap { max-width: 1120px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }

.home-hero { background: var(--brand); color: #fff; overflow: hidden; }
.home-hero-grid { display: grid; gap: 40px; padding: 56px 0 0; }
.home-hero h1 { color: #fff; font-size: clamp(2rem, 6.5vw, 3rem); line-height: 1.1; font-weight: 700; margin: 0 0 14px; max-width: 15ch; letter-spacing: -0.02em; }
.home-hero .home-lead { color: #DDEFE7; font-size: 1.15rem; line-height: 1.55; margin: 0 0 22px; max-width: 40ch; }
.home-pill { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; font-size: 0.875rem; color: #fff; background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.25); border-radius: 999px; padding: 4px 12px; margin-bottom: 18px; }
.home-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.home-actions .ui-btn { min-height: 48px; padding: 0 24px; font-size: 1rem; }
.home-hero .ui-btn-login { color: #fff; border: 1px solid rgba(255,255,255,0.45); background: transparent; }
.home-hero .ui-btn-login:hover { background: rgba(255,255,255,0.1); color: #fff; }
.home-invited { margin: 16px 0 0; color: #CBE6DA; font-size: 0.95rem; }
.home-invited svg { vertical-align: -3px; margin-right: 4px; }

/* Phone mock-up: a member's home screen */
.home-phone-wrap { display: flex; justify-content: center; align-items: flex-end; }
.home-phone { width: 290px; background: #0B1F18; border-radius: 34px 34px 0 0; padding: 12px 12px 0; box-shadow: 0 24px 60px rgba(0,0,0,0.35); position: relative; }
.home-phone-screen { background: var(--surface); border-radius: 24px 24px 0 0; padding: 18px 14px 20px; min-height: 420px; color: var(--ink); }
.home-phone-notch { width: 90px; height: 6px; border-radius: 6px; background: #2A3B34; margin: 0 auto 12px; }
.home-phone-hello { font-weight: 700; font-size: 1.05rem; }
.home-phone-sub { font-size: 0.8rem; color: var(--ink-3); margin-bottom: 14px; }
.home-phone-card { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-bottom: 10px; }
.home-phone-label { font-size: 0.75rem; color: var(--ink-2); display: flex; align-items: center; gap: 6px; }
.home-phone-big { font-size: 1.4rem; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 2px; }
.home-turns { display: flex; gap: 6px; margin-top: 8px; }
.home-turns span { flex: 1; height: 6px; border-radius: 3px; background: var(--brand-tint-2); }
.home-turns span.done { background: var(--brand); }
.home-turns span.me { background: var(--accent); }
.home-phone-ask { font-size: 0.85rem; line-height: 1.4; margin: 6px 0 10px; }
.home-phone-btns { display: flex; gap: 6px; }
.home-phone-btns span { flex: 1; text-align: center; font-size: 0.8rem; font-weight: 600; border-radius: 6px; padding: 6px 0; }
.home-phone-btns .yes { background: var(--brand); color: #fff; }
.home-phone-btns .no { border: 1px solid var(--line-strong); color: var(--ink); }
.home-example { position: absolute; top: 22px; right: -10px; transform: rotate(4deg); font-size: 0.75rem; font-weight: 700; color: var(--ink); background: #FFF5D6; border: 1px solid #F2DFA6; border-radius: 6px; padding: 2px 8px; }

/* Feature rows */
.home-features { padding: 56px 0 24px; }
.home-feature { display: grid; gap: 22px; align-items: center; padding: 28px 0; }
.home-feature + .home-feature { border-top: 1px solid var(--line); }
.home-icon { width: 48px; height: 48px; border-radius: 12px; background: var(--brand-tint); color: var(--brand); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 14px; }
.home-feature h2 { font-size: clamp(1.35rem, 4vw, 1.7rem); font-weight: 700; margin: 0 0 8px; }
.home-feature p { margin: 0; color: var(--ink-2); font-size: 1.05rem; line-height: 1.55; max-width: 44ch; }
.home-mini { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); padding: 14px 16px; position: relative; min-width: 0; }
.home-mini-tag { position: absolute; top: -10px; right: 12px; font-size: 0.7rem; font-weight: 700; color: var(--ink-2); background: var(--panel-2); border: 1px dashed var(--line-strong); border-radius: 6px; padding: 1px 7px; }
.home-rows { list-style: none; margin: 0; padding: 0; }
.home-rows li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 0.95rem; }
.home-rows li:last-child { border-bottom: none; }
.home-rows .amt { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--ink-2); white-space: nowrap; }
.home-art { display: block; width: 100%; height: auto; border-radius: 20px; }
.home-art-wide { max-width: 560px; margin: 0 auto 28px; }

/* Steps */
.home-start { background: var(--panel); border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); padding: 52px 0; }
.home-start h2 { font-size: clamp(1.35rem, 4vw, 1.7rem); font-weight: 700; margin: 0 0 24px; }
.home-steps { list-style: none; padding: 0; margin: 0; display: grid; gap: 22px; }
.home-steps li { display: flex; gap: 14px; align-items: flex-start; }
.home-steps .home-icon { margin: 0; flex-shrink: 0; width: 44px; height: 44px; }
.home-steps strong { display: block; font-size: 1.05rem; margin-bottom: 2px; }
.home-steps span { color: var(--ink-2); line-height: 1.5; }

.home-close { padding: 56px 0 24px; text-align: center; }
.home-close h2 { font-size: clamp(1.4rem, 4vw, 1.8rem); font-weight: 700; margin: 0 0 8px; }
.home-close p { color: var(--ink-2); margin: 0 auto 22px; max-width: 46ch; line-height: 1.55; }
.home-close .home-actions { justify-content: center; }

@media (min-width: 900px) {
  .home-hero-grid { grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); align-items: end; padding-top: 72px; gap: 48px; }
  .home-hero-grid > div:first-child { padding-bottom: 72px; }
  .home-feature { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 56px; padding: 40px 0; }
  .home-feature.flip > :first-child { order: 2; }
  .home-steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; }
}
@media (max-width: 420px) {
  .home-wrap { padding: 0 16px; }
  .home-actions .ui-btn-primary { flex: 1 1 100%; }
  .home-phone { width: 260px; }
}
`;

function Mini({ label, children }) {
  return (
    <div className="home-mini" role="img" aria-label={label}>
      <span className="home-mini-tag" aria-hidden="true">Example</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function PhonePreview() {
  return (
    <div className="home-phone-wrap">
      <div
        className="home-phone"
        role="img"
        aria-label="Example of a member's screen: savings of KSh 24,000, their merry-go-round turn in two weeks, and a request to guarantee a loan."
      >
        <span className="home-example" aria-hidden="true">Example</span>
        <div className="home-phone-screen" aria-hidden="true">
          <div className="home-phone-notch" />
          <div className="home-phone-hello">Hello, Wanjiru</div>
          <div className="home-phone-sub">Umoja Women Group</div>
          <div className="home-phone-card">
            <div className="home-phone-label"><PiggyBank size={14} /> Your savings</div>
            <div className="home-phone-big">{money(24000)}</div>
          </div>
          <div className="home-phone-card">
            <div className="home-phone-label"><RefreshCw size={14} /> Merry-go-round</div>
            <div style={{ fontWeight: 600, marginTop: 2 }}>Your turn in 2 weeks</div>
            <div className="home-turns"><span className="done" /><span className="done" /><span /><span className="me" /><span /></div>
          </div>
          <div className="home-phone-card">
            <div className="home-phone-label"><Bell size={14} /> New request</div>
            <div className="home-phone-ask">Peter asked you to guarantee a loan of {money(15000)}. Your share: {money(7500)}.</div>
            <div className="home-phone-btns"><span className="yes">Accept</span><span className="no">Decline</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}

const Home = () => {
  const isLoggedIn = !!localStorage.getItem("token");

  useSEO({
    title: "Jaza Nyumba: savings, loans and merry-go-round records for chamas",
    description:
      "Keep your chama's records in one place: each member's savings, loans with guarantors, and merry-go-round turns. Free during early access.",
    keywords:
      "chama, chama records, savings group, Kenya chama, group savings, merry-go-round, chama loans, guarantors, contribution tracking",
    url: "https://jazanyumba.vercel.app",
    type: "website",
  });

  return (
    <div className="home">
      <style>{css}</style>

      <section className="home-hero">
        <div className="home-wrap home-hero-grid">
          <div>
            <span className="home-pill"><Check size={15} aria-hidden="true" /> Free during early access</span>
            <h1>Your chama's books, in one place</h1>
            <p className="home-lead">
              Savings, loans and merry-go-round turns. The admin records, and every member can check.
            </p>
            <div className="home-actions">
              {isLoggedIn ? (
                <Link to="/dashboard" className="ui-btn ui-btn-light">Go to your dashboard</Link>
              ) : (
                <>
                  <Link to="/register" className="ui-btn ui-btn-light">Start a group</Link>
                  <Link to="/login" className="ui-btn ui-btn-login">Log in</Link>
                </>
              )}
            </div>
            <p className="home-invited">
              <Link2 size={16} aria-hidden="true" />
              Joining a group? Open the invite link your admin sent you.
            </p>
          </div>
          <PhonePreview />
        </div>
      </section>

      <div className="home-wrap home-features">
        <section className="home-feature">
          <div>
            <span className="home-icon"><PiggyBank size={24} aria-hidden="true" /></span>
            <h2>Every shilling, recorded</h2>
            <p>Record each member's savings, even for people not on the app yet. Their records wait for them when they join.</p>
          </div>
          <Mini label="Example savings record for four members">
            <ul className="home-rows">
              {exampleSavings.map((r) => (
                <li key={r.name}>
                  <span>{r.name}</span>
                  <span className="amt">{r.amount ? money(r.amount) : "—"}</span>
                  <Badge tone={r.tone}>{r.label}</Badge>
                </li>
              ))}
            </ul>
          </Mini>
        </section>

        <section className="home-feature flip">
          <div>
            <span className="home-icon"><HandCoins size={24} aria-hidden="true" /></span>
            <h2>Loans with guarantors</h2>
            <p>Your group decides how many guarantors a loan needs. Each one accepts or declines, and their share is held until the loan is repaid.</p>
          </div>
          <Mini label="Example loan request with one guarantor accepted and one not answered yet">
            <div style={{ fontWeight: 700, marginBottom: 2 }}>Faith Chebet · {money(15000)}</div>
            <div className="ui-muted" style={{ fontSize: "0.85rem", marginBottom: 6 }}>Repaid over 3 months</div>
            <ul className="home-rows">
              <li><span><ShieldCheck size={15} style={{ verticalAlign: -2, color: "var(--brand)" }} /> Peter Kiprotich</span><Badge tone="ok">Accepted</Badge></li>
              <li><span><ShieldCheck size={15} style={{ verticalAlign: -2, color: "var(--ink-3)" }} /> Grace Mutua</span><Badge tone="warn">Not answered</Badge></li>
            </ul>
          </Mini>
        </section>

        <section className="home-feature">
          <div>
            <span className="home-icon"><RefreshCw size={24} aria-hidden="true" /></span>
            <h2>A fair merry-go-round</h2>
            <p>Draw the order at random or set it yourself. Everyone sees whose turn it is and who is next.</p>
          </div>
          <img className="home-art" src={merryArt} width="520" height="400" loading="lazy" alt="Six members in a circle pass the pot. Akinyi and Brian have received it, and it is Wanjiru's turn." />
        </section>
      </div>

      <section className="home-start">
        <div className="home-wrap">
          <h2>Start in three steps</h2>
          <ol className="home-steps">
            <li>
              <span className="home-icon"><Users size={22} aria-hidden="true" /></span>
              <div><strong>Create your group</strong><span>Set the contribution and loan rules.</span></div>
            </li>
            <li>
              <span className="home-icon"><Link2 size={22} aria-hidden="true" /></span>
              <div><strong>Invite members</strong><span>Share a link on WhatsApp.</span></div>
            </li>
            <li>
              <span className="home-icon"><ClipboardCheck size={22} aria-hidden="true" /></span>
              <div><strong>Record as you go</strong><span>Members see their records straight away.</span></div>
            </li>
          </ol>
        </div>
      </section>

      <section className="home-wrap home-close">
        <img className="home-art home-art-wide" src={meetingArt} width="640" height="420" loading="lazy" alt="A chama meeting: five members around a table with the record book, savings and a phone." />
        <h2>Free while we are in early access</h2>
        <p>
          The app is new. If something is missing, <Link to="/contact">tell us</Link> and we will look at it.
        </p>
        {!isLoggedIn && (
          <div className="home-actions">
            <Link to="/register" className="ui-btn ui-btn-primary">Start a group</Link>
          </div>
        )}
      </section>
    </div>
  );
};

export default Home;
