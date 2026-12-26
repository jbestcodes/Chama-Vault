import React from "react";
import { Link } from "react-router-dom";
import {
  Badge,
} from '../components/ui';
import { money } from '../lib/format';
import useSEO from "../hooks/useSEO";

// Example rows for the preview table. Illustrative only, labelled "Example" on the page.
const exampleSavings = [
  { name: "Wanjiru Kamau", amount: 2000, state: "paid" },
  { name: "Brian Otieno", amount: 2000, state: "paid" },
  { name: "Akinyi Achieng", amount: 1500, state: "short" },
  { name: "Joseph Mwangi", amount: 0, state: "none" },
];

const savingsBadge = {
  paid: { tone: "ok", label: "Paid" },
  short: { tone: "warn", label: "KSh 500 short" },
  none: { tone: "neutral", label: "Not recorded yet" },
};

// Page-level layout rules. Inline styles cannot hold media queries, so they live here.
const css = `
.home { background: var(--surface); color: var(--ink); }
.home-wrap { max-width: 1120px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }
.home-hero { padding: 40px 0 48px; display: grid; gap: 36px; }
.home-hero h1 { font-size: clamp(1.85rem, 6vw, 2.75rem); line-height: 1.15; font-weight: 700; margin: 0 0 16px; max-width: 18ch; }
.home-lead { font-size: 1.1rem; line-height: 1.6; color: var(--ink-2); margin: 0 0 14px; max-width: 56ch; }
.home-free { display: inline-block; font-weight: 600; color: var(--brand-strong); background: var(--brand-tint); border: 1px solid var(--brand-tint-2); border-radius: 999px; padding: 3px 12px; font-size: 0.9rem; margin-bottom: 22px; }
.home-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.home-actions .ui-btn { min-height: 46px; padding: 0 22px; font-size: 1rem; }
.home-invited { margin: 16px 0 0; color: var(--ink-2); font-size: 0.95rem; }
.home-previews { display: grid; gap: 16px; align-content: start; min-width: 0; }
.home-preview { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); padding: 16px; min-width: 0; }
.home-preview-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 12px; }
.home-preview-head strong { font-size: 0.975rem; }
.home-preview-head span { font-size: 0.85rem; color: var(--ink-3); }
.home-example { font-size: 0.75rem; font-weight: 700; color: var(--ink-2); background: var(--panel-2); border: 1px dashed var(--line-strong); border-radius: var(--radius-sm); padding: 1px 8px; white-space: nowrap; }
.home-guarantors { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
.home-guarantors li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 6px 10px; padding-top: 10px; border-top: 1px solid var(--line); }
.home-section { padding: 48px 0; border-top: 1px solid var(--line); }
.home-section h2 { font-size: clamp(1.4rem, 4vw, 1.75rem); font-weight: 700; margin: 0 0 12px; }
.home-section > .home-wrap > p { color: var(--ink-2); max-width: 62ch; line-height: 1.6; margin: 0 0 24px; }
.home-steps { list-style: none; padding: 0; margin: 0; display: grid; gap: 0; max-width: 760px; }
.home-steps li { padding: 18px 0; border-bottom: 1px solid var(--line); }
.home-steps li:first-child { padding-top: 4px; }
.home-steps h3 { font-size: 1.1rem; font-weight: 700; margin: 0 0 6px; }
.home-steps p { margin: 0; color: var(--ink-2); line-height: 1.6; }
.home-split { display: grid; gap: 28px; }
.home-member-list { margin: 0; padding-left: 20px; color: var(--ink-2); line-height: 1.7; }
.home-member-list li { margin-bottom: 6px; }
.home-member-list strong { color: var(--ink); }
.home-note { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 22px 20px; max-width: 760px; }
.home-note h2 { margin-bottom: 8px; }
.home-note p { margin: 0 0 10px; color: var(--ink-2); line-height: 1.6; }
.home-note p:last-child { margin-bottom: 0; }
@media (min-width: 900px) {
  .home-hero { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); align-items: center; gap: 56px; padding: 72px 0 80px; }
  .home-split { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 56px; align-items: start; }
  .home-section { padding: 64px 0; }
}
@media (max-width: 420px) {
  .home-wrap { padding: 0 16px; }
  .home-actions .ui-btn-primary { flex: 1 1 100%; }
}
`;

function ExampleTag() {
  return <span className="home-example">Example</span>;
}

function SavingsPreview() {
  return (
    <section className="home-preview" aria-label="Example savings record">
      <div className="home-preview-head">
        <div>
          <strong>Umoja Women Group</strong>
          <br />
          <span>Savings for March, KSh 2,000 each</span>
        </div>
        <ExampleTag />
      </div>
      <div className="ui-table-wrap">
        <table className="ui-table">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col" className="num">Saved</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {exampleSavings.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                <td className="num">{row.amount ? money(row.amount) : "—"}</td>
                <td>
                  <Badge tone={savingsBadge[row.state].tone}>{savingsBadge[row.state].label}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LoanPreview() {
  return (
    <section className="home-preview" aria-label="Example loan request">
      <div className="home-preview-head">
        <div>
          <strong>Loan request from Faith Chebet</strong>
          <br />
          <span>{money(15000)}, repaid over 3 months</span>
        </div>
        <ExampleTag />
      </div>
      <div className="ui-label" style={{ marginBottom: 2 }}>Guarantors</div>
      <ul className="home-guarantors">
        <li>
          <span>
            Peter Kiprotich
            <span className="ui-muted"> · holds {money(7500)}</span>
          </span>
          <Badge tone="ok">Accepted</Badge>
        </li>
        <li>
          <span>
            Grace Mutua
            <span className="ui-muted"> · would hold {money(7500)}</span>
          </span>
          <Badge tone="warn">Not answered yet</Badge>
        </li>
      </ul>
    </section>
  );
}

const Home = () => {
  const isLoggedIn = !!localStorage.getItem("token");

  useSEO({
    title: "Jaza Nyumba: savings, loans and merry-go-round records for chamas",
    description:
      "Keep your chama's records in one place: each member's savings, loans with guarantors, and merry-go-round turns. For chama admins, treasurers and members in Kenya. Free during early access.",
    keywords:
      "chama, chama records, savings group, Kenya chama, group savings, merry-go-round, chama loans, guarantors, contribution tracking",
    url: "https://jazanyumba.vercel.app",
    type: "website",
  });

  return (
    <div className="home">
      <style>{css}</style>

      <div className="home-wrap">
        <section className="home-hero">
          <div>
            <h1>Savings, loans and merry-go-round records for your chama</h1>
            <p className="home-lead">
              Jaza Nyumba keeps your group's books in one place: what each member has saved, loans and
              who guaranteed them, and whose turn it is to receive the pot. It is for chama admins and
              treasurers in Kenya, and for members who want to see their own records.
            </p>
            <span className="home-free">Free during early access</span>
            <div className="home-actions">
              {isLoggedIn ? (
                <Link to="/dashboard" className="ui-btn ui-btn-primary">Go to your dashboard</Link>
              ) : (
                <>
                  <Link to="/register" className="ui-btn ui-btn-primary">Start a group</Link>
                  <Link to="/login" className="ui-btn ui-btn-ghost">Log in</Link>
                </>
              )}
            </div>
            <p className="home-invited">
              Joining a group? Open the invite link your admin sent you.
            </p>
          </div>

          <div className="home-previews">
            <SavingsPreview />
            <LoanPreview />
          </div>
        </section>
      </div>

      <section className="home-section">
        <div className="home-wrap">
          <h2>How it works for the admin</h2>
          <p>Whoever keeps the group's books sets it up.</p>
          <ol className="home-steps">
            <li>
              <h3>Create the group and set its rules</h3>
              <p>
                Choose the contribution amount, how many guarantors a loan needs (none, or up to three),
                and whether the merry-go-round order is random or set by you.
              </p>
            </li>
            <li>
              <h3>Add members and record savings</h3>
              <p>
                Record savings for every member, including people who are not on the app yet. Invite them
                with a link you copy or share on WhatsApp, and their records are waiting when they join.
              </p>
            </li>
            <li>
              <h3>Run loans and the merry-go-round</h3>
              <p>
                Guarantors accept or decline each loan request. An accepted share is held from the
                guarantor's savings until the loan is repaid. For each merry-go-round payment, you note
                whether it came early, on time or late.
              </p>
            </li>
          </ol>
        </div>
      </section>

      <section className="home-section">
        <div className="home-wrap home-split">
          <div>
            <h2>What members see</h2>
            <p style={{ color: "var(--ink-2)", lineHeight: 1.6, margin: 0, maxWidth: "56ch" }}>
              Members log in to check their own records instead of asking the treasurer. They do not see
              anything the admin has not recorded.
            </p>
          </div>
          <ul className="home-member-list">
            <li><strong>Their savings</strong>, as the admin recorded them.</li>
            <li><strong>Their loans</strong>: what is owed, what has been repaid, and who guaranteed it.</li>
            <li><strong>Guarantor requests</strong> from other members, to accept or decline.</li>
            <li><strong>Their merry-go-round turn</strong> and the order of the group.</li>
            <li><strong>Notifications</strong> by email and in the app when something needs them.</li>
          </ul>
        </div>
      </section>

      <section className="home-section">
        <div className="home-wrap">
          <div className="home-note">
            <h2>Early access</h2>
            <p>
              Jaza Nyumba is free while it is in early access. The app is new, so some things will be
              rough or missing.
            </p>
            <p>
              If something is wrong or you need a feature, tell us on the{" "}
              <Link to="/contact">Contact page</Link>.
            </p>
            {!isLoggedIn && (
              <div className="home-actions" style={{ marginTop: 18 }}>
                <Link to="/register" className="ui-btn ui-btn-primary">Start a group</Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
