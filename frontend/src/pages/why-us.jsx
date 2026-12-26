import React from "react";
import { Link } from "react-router-dom";
import { PiggyBank, HandCoins, RefreshCw, Eye } from "lucide-react";
import { Page, Card } from "../components/ui";
import useSEO from "../hooks/useSEO";
import beforeAfterArt from "../media/notebook-to-phone.svg";

const points = [
  {
    icon: PiggyBank,
    title: "Savings records for everyone",
    text: "Record each member's savings, even for people not on the app yet. Invite them later with a link you share on WhatsApp.",
  },
  {
    icon: HandCoins,
    title: "Loans with guarantors",
    text: "Your group picks how many guarantors a loan needs, from none to three. An accepted share is held from the guarantor's savings until the loan is repaid.",
  },
  {
    icon: RefreshCw,
    title: "A merry-go-round with a clear order",
    text: "Random order or set by the admin. Each payment is marked early, on time or late.",
  },
  {
    icon: Eye,
    title: "Members see their own records",
    text: "Savings, loans and merry-go-round turns, without asking the treasurer. Notifications come by email and in the app.",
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
    <Page>
      <header className="ui-hero">
        <div>
          <h1>From the notebook to everyone's phone</h1>
          <p>
            If your chama keeps its books in a notebook, a spreadsheet or the WhatsApp group, Jaza Nyumba puts
            the same records in one place. The admin keeps them up to date, and each member can see their own.
          </p>
        </div>
        <img
          className="ui-art"
          src={beforeAfterArt}
          width="640"
          height="360"
          alt="Before: a notebook full of crossed-out sums and questions like 'Did Akinyi pay?'. After: the same month's savings listed neatly on a phone, with a total."
        />
      </header>

      <div className="ui-tiles">
        {points.map(({ icon: Icon, title, text }) => (
          <section key={title} className="ui-tile">
            <span className="ui-icon-tile"><Icon size={22} aria-hidden="true" /></span>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </div>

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
