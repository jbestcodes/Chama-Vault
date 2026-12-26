import React from "react";
import { Link } from "react-router-dom";
import { Page, PageHeader, Card } from "../components/ui";
import useSEO from "../hooks/useSEO";

const points = [
  {
    title: "Savings records, even for people not on the app yet",
    text: "The admin records each member's savings. Members who have not joined yet still get a record, and you can invite them later with a link you copy or share on WhatsApp.",
  },
  {
    title: "Loans with guarantors",
    text: "Your group decides how many guarantors a loan needs, from none to three. Each guarantor accepts or declines. An accepted share is held from the guarantor's savings until the loan is repaid.",
  },
  {
    title: "A merry-go-round with a clear order",
    text: "The order can be random or set by the admin. For each payment, the admin notes whether it came early, on time or late.",
  },
  {
    title: "Members see their own records",
    text: "Each member can check their savings, loans and merry-go-round turn without asking the treasurer. Notifications come by email and in the app.",
  },
];

function WhyUs() {
  useSEO({
    title: "Why Jaza Nyumba: chama records for savings, loans and merry-go-round",
    description:
      "What Jaza Nyumba does for a chama: savings records for every member, loans with guarantors, a merry-go-round with a clear order, and a view for members of their own records. Free during early access.",
    keywords:
      "chama records, chama loans, guarantors, merry-go-round, group savings Kenya, savings group app",
    url: "https://jazanyumba.vercel.app/why-us",
    type: "website",
  });

  return (
    <Page narrow>
      <PageHeader
        title="Why Jaza Nyumba"
        intro="If your chama keeps its books in a notebook, a spreadsheet or a WhatsApp group, Jaza Nyumba puts the same records in one place. The admin keeps them up to date, and each member can see their own."
      />

      <Card>
        <div style={{ display: "grid", gap: 20 }}>
          {points.map((p) => (
            <div key={p.title}>
              <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 6px" }}>{p.title}</h2>
              <p style={{ margin: 0, color: "var(--ink-2)", lineHeight: 1.6 }}>{p.text}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 6px" }}>Free during early access</h2>
        <p style={{ margin: "0 0 16px", color: "var(--ink-2)", lineHeight: 1.6 }}>
          The app is new. If something is wrong or missing, tell us on the <Link to="/contact">Contact page</Link>.
        </p>
        <div className="ui-row">
          <Link to="/register" className="ui-btn ui-btn-primary">Start a group</Link>
          <Link to="/login" className="ui-btn ui-btn-ghost">Log in</Link>
        </div>
      </Card>
    </Page>
  );
}

export default WhyUs;
