import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Compass, PiggyBank, RefreshCw, HandCoins, ShieldCheck, Bell, Lightbulb, UserPlus, LogIn, LayoutDashboard, LifeBuoy,
} from "lucide-react";
import { Page, Card } from "../components/ui";
import rolesArt from "../media/guide-roles.svg";

const sections = {
  'getting-started': {
    title: 'Getting started',
    icon: Compass,
    content: [
      {
        subtitle: 'What Jaza Nyumba does',
        text: 'Jaza Nyumba keeps your chama\'s records in one place. The group admin records each member\'s savings and runs loans and the merry-go-round. Members see their own records. The app is free during early access.'
      },
      {
        subtitle: '1. Create an account',
        text: 'Register with your name, phone number and an email address. Notifications go to that email address.'
      },
      {
        subtitle: '2. Admin or member',
        text: 'Each group has one admin. If you register as an admin, you create the group. If you are a member, join with the invite link your admin sends you.'
      },
      {
        subtitle: '3. If your savings were recorded before you joined',
        text: 'Admins can record savings for people who are not on the app yet. When you sign up with the invite link they send you, those savings move to your account.'
      }
    ]
  },
  'saving': {
    title: 'Savings and withdrawals',
    icon: PiggyBank,
    content: [
      {
        subtitle: 'Your savings',
        text: 'Your dashboard shows your total savings and each amount the admin has recorded for you. If a payment is missing, tell your admin.'
      },
      {
        subtitle: 'Savings goals',
        text: 'On your dashboard, under My savings goals, set a target amount and, if you like, a date. The page shows how much you have saved towards it and how much is left.'
      },
      {
        subtitle: 'Taking money out',
        text: 'Send a withdrawal request with the amount and the reason. You can also ask to use your savings to pay off a loan. Your admin approves or rejects each request, and you can see the answer on the same page.'
      },
      {
        subtitle: 'The assistant',
        text: 'The assistant answers questions about your own savings and loans and your group\'s rules. It can be wrong, so check anything important with your admin.'
      }
    ]
  },
  'merry-go-round': {
    title: 'Merry-go-round',
    icon: RefreshCw,
    content: [
      {
        subtitle: 'How it works',
        text: 'Each turn, every member pays the same amount and one member receives the pot. The turns continue until everyone has received once.'
      },
      {
        subtitle: 'The order of turns',
        text: 'When the admin starts a round, they choose whether the app picks a random order or they set the order themselves. Later, the admin can change the order of the turns still to come. Turns already paid out stay as they are.'
      },
      {
        subtitle: 'Paying in and paying out',
        text: 'The admin records each payment as it comes in, including part payments. When the money for a turn is in, the admin pays it out and the rotation moves to the next person.'
      },
      {
        subtitle: 'Payment timing',
        text: 'The admin rates each payment as early, on time or late. Your merry-go-round page shows your place in the order, whether it is your turn, and your timing record.'
      }
    ]
  },
  'loans': {
    title: 'Loans and guarantors',
    icon: HandCoins,
    content: [
      {
        subtitle: 'Asking for a loan',
        text: 'Request a loan from the Loans page with the amount you need. The admin reviews it and sends you an offer with the interest and repayment plan. You then accept or decline the offer.'
      },
      {
        subtitle: 'Guarantors',
        text: 'Your group decides how many guarantors a loan needs, from none up to three. Each guarantor accepts or declines. When a guarantor accepts, their share is held from their savings until the loan is repaid.'
      },
      {
        subtitle: 'If a guarantor declines',
        text: 'You can ask another member to guarantee the loan instead.'
      },
      {
        subtitle: 'Repayments',
        text: 'Record each repayment you make. The admin approves it and rates whether it was early, on time or late. The Loans page shows how much you have left to pay.'
      }
    ]
  },
  'admin': {
    title: 'For admins',
    icon: ShieldCheck,
    content: [
      {
        subtitle: 'Recording savings',
        text: 'Record each member\'s savings as they pay. You can also record savings for people who are not on the app yet.'
      },
      {
        subtitle: 'Inviting members',
        text: 'Create an invite link for a member, then copy it or share it on WhatsApp. When they sign up with the link, they join your group and any savings you recorded for them move to their account.'
      },
      {
        subtitle: 'Running the merry-go-round',
        text: 'Start a round, choose a random order or set it yourself, record payments, pay out each turn and rate each payment as early, on time or late.'
      },
      {
        subtitle: 'Loans',
        text: 'Set how many guarantors a loan needs (0 to 3), review requests, send offers with the interest and repayment plan, and approve repayments.'
      },
      {
        subtitle: 'Withdrawals',
        text: 'Approve or reject members\' withdrawal requests, with a note if you want to explain.'
      },
      {
        subtitle: 'Group rules',
        text: 'Write down your group\'s rules, with penalties if you have them. The assistant can use them when members ask questions.'
      }
    ]
  },
  'notifications': {
    title: 'Notifications',
    icon: Bell,
    content: [
      {
        subtitle: 'How you hear from the app',
        text: 'Jaza Nyumba sends notifications by email and shows them inside the app. Text messages (SMS) are switched off for now.'
      },
      {
        subtitle: 'Your email address',
        text: 'If your account has no email address yet, the app asks you to add one when you log in.'
      }
    ]
  },
  'tips': {
    title: 'Tips',
    icon: Lightbulb,
    content: [
      {
        subtitle: 'Pay on time',
        text: 'Your admin rates merry-go-round payments and loan repayments as early, on time or late, and that record builds up over time.'
      },
      {
        subtitle: 'Check your records',
        text: 'Look at your savings now and then. If something is missing or wrong, tell your admin while the payment is still fresh in everyone\'s mind.'
      },
      {
        subtitle: 'Set a goal',
        text: 'A savings goal with a target date makes it easier to see whether you are on track.'
      }
    ]
  }
};

function UserGuide() {
  const [activeSection, setActiveSection] = useState('getting-started');
  const loggedIn = !!localStorage.getItem('token');

  useEffect(() => {
    document.title = "User Guide - Jaza Nyumba | How to Use Our Platform";
  }, []);

  const active = sections[activeSection];
  const ActiveIcon = active.icon;

  return (
    <Page>
      <header className="ui-hero">
        <div>
          <h1>User guide</h1>
          <p>
            The admin records the money: savings, loans and merry-go-round payments. Members check their own
            records on their phone. Pick a topic below.
          </p>
        </div>
        <img
          className="ui-art"
          src={rolesArt}
          width="600"
          height="320"
          alt="The admin writes a payment in the record book, and a member sees it ticked on their phone."
        />
      </header>

      <div className="ui-tabs" role="tablist" aria-label="Guide sections">
        {Object.entries(sections).map(([key, section]) => {
          const Icon = section.icon;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              id={`guide-tab-${key}`}
              aria-selected={activeSection === key}
              aria-controls="guide-panel"
              className="ui-tab"
              onClick={() => setActiveSection(key)}
            >
              <Icon size={16} aria-hidden="true" />
              {section.title}
            </button>
          );
        })}
      </div>

      <section id="guide-panel" role="tabpanel" aria-labelledby={`guide-tab-${activeSection}`}>
        <h2 className="ui-row" style={{ fontSize: '1.35rem', fontWeight: 700, margin: '0 0 16px', gap: 10 }}>
          <ActiveIcon size={22} aria-hidden="true" style={{ color: 'var(--brand)' }} />
          {active.title}
        </h2>

        <div style={{ display: 'grid', gap: 12, maxWidth: 760 }}>
          {active.content.map((item, index) => (
            <div key={index} className="ui-card" style={{ margin: 0 }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 6px' }}>
                {item.subtitle}
              </h3>
              <p style={{ color: 'var(--ink-2)', lineHeight: 1.65, margin: 0 }}>
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      <Card title="Next steps" style={{ marginTop: 32, maxWidth: 760 }}>
        <div className="ui-row">
          {!loggedIn && (
            <>
              <Link to="/register" className="ui-btn ui-btn-primary">
                <UserPlus size={17} aria-hidden="true" />
                Create an account
              </Link>
              <Link to="/login" className="ui-btn ui-btn-secondary">
                <LogIn size={17} aria-hidden="true" />
                Log in
              </Link>
            </>
          )}
          {loggedIn && (
            <Link to="/dashboard" className="ui-btn ui-btn-primary">
              <LayoutDashboard size={17} aria-hidden="true" />
              Go to dashboard
            </Link>
          )}
          <Link to="/contact" className="ui-btn ui-btn-secondary">
            <LifeBuoy size={17} aria-hidden="true" />
            Contact support
          </Link>
        </div>

        <nav aria-label="More information" className="ui-row" style={{ gap: '8px 20px', marginTop: 18, fontSize: '0.925rem' }}>
          <Link to="/why-us" style={{ color: 'var(--brand)', fontWeight: 600 }}>Why Jaza Nyumba</Link>
          <Link to="/terms" style={{ color: 'var(--brand)', fontWeight: 600 }}>Terms and conditions</Link>
          <Link to="/privacy" style={{ color: 'var(--brand)', fontWeight: 600 }}>Privacy policy</Link>
          <Link to="/contact" style={{ color: 'var(--brand)', fontWeight: 600 }}>Contact us</Link>
        </nav>
      </Card>
    </Page>
  );
}

export default UserGuide;
