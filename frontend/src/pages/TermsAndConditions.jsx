import React, { useEffect } from "react";
import { UserCheck, KeyRound, Info } from "lucide-react";
import { Page, PageHeader, Card } from "../components/ui";

const section = { marginBottom: 4 };

function TermsAndConditions() {
  useEffect(() => {
    document.title = "Terms & Conditions - Jaza Nyumba | User Agreement";
  }, []);

  return (
    <Page narrow>
      <PageHeader title="Terms and conditions" />
      <Card title="In short">
        <ul className="ui-points">
          <li>
            <span className="ui-icon-tile"><UserCheck size={19} aria-hidden="true" /></span>
            <div><strong>18 and over</strong><span>You must be at least 18 to create an account.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><KeyRound size={19} aria-hidden="true" /></span>
            <div><strong>Keep your login safe</strong><span>Tell us straight away if someone else gets into your account.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><Info size={19} aria-hidden="true" /></span>
            <div><strong>Provided as it is</strong><span>The app comes without warranties. The full terms below explain the limits.</span></div>
          </li>
        </ul>
      </Card>
      <Card title="The full terms">
        <ol style={{ paddingLeft: 20, margin: 0, display: "grid", gap: 16, lineHeight: 1.65, color: "var(--ink)" }}>
          <li>
            <strong style={section}>Introduction</strong><br />
            Welcome to Jaza Nyumba ("us", "we", or "our"). Our platform enables users to manage group savings and investments. These Terms of Service ("Terms") govern your access and use of our website, app, and services.
          </li>
          <li>
            <strong style={section}>Acceptance of Terms</strong><br />
            By creating an account, accessing, or using our services, you agree to be bound by these Terms and our Privacy Policy. If you disagree with any part of the Terms, do not use our services.
          </li>
          <li>
            <strong style={section}>User Accounts and Security</strong>
            <ul style={{ paddingLeft: 20, marginTop: 4 }}>
              <li>You must be at least 18 years old to create an account.</li>
              <li>You're responsible for maintaining account confidentiality and security.</li>
              <li>Notify us immediately of any unauthorized access or breach.</li>
            </ul>
          </li>
          <li>
            <strong style={section}>Intellectual Property</strong><br />
            Our services and content are protected by copyright, trademark, and other laws. You may not reproduce, modify, or distribute our intellectual property without permission.
          </li>
          <li>
            <strong style={section}>Disclaimers and Limitation of Liability</strong>
            <ul style={{ paddingLeft: 20, marginTop: 4 }}>
              <li>We provide services on an "as is" and "as available" basis without warranties of any kind.</li>
              <li>We're not liable for indirect, incidental, or consequential damages arising from use of our services.</li>
            </ul>
          </li>
          <li>
            <strong style={section}>Termination</strong><br />
            We may terminate or suspend your account and access to our services without notice if you breach these Terms.
          </li>
          <li>
            <strong style={section}>Governing Law</strong><br />
            These Terms shall be governed by and construed in accordance with Kenyan laws. Any disputes will be resolved through arbitration.
          </li>
          <li>
            <strong style={section}>Changes to Terms</strong><br />
            We reserve the right to modify these Terms at any time. Your continued use of our services after changes constitutes acceptance.
          </li>
          <li>
            <strong style={section}>Contact Us</strong><br />
            For questions or concerns, please <a href="/contact" style={{ color: "var(--brand)" }}>contact us here</a>.
          </li>
        </ol>
      </Card>
    </Page>
  );
}

export default TermsAndConditions;
