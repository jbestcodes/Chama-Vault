import React, { useEffect } from "react";
import { UserRound, ShieldCheck, Mail } from "lucide-react";
import { Page, PageHeader, Card } from "../components/ui";

function PrivacyPolicy() {
  useEffect(() => {
    document.title = "Privacy Policy - Jaza Nyumba | Your Data Protection";
  }, []);

  return (
    <Page narrow>
      <PageHeader
        title="Privacy policy"
        intro="Jaza Nyumba values your privacy. This policy explains how we collect, use, and protect your information."
      />
      <Card title="In short">
        <ul className="ui-points">
          <li>
            <span className="ui-icon-tile"><UserRound size={19} aria-hidden="true" /></span>
            <div><strong>What we keep</strong><span>Your name, phone number, email and group details, plus the records your admin enters.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><ShieldCheck size={19} aria-hidden="true" /></span>
            <div><strong>We don't sell it</strong><span>We share it only where the law requires or to run the service.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><Mail size={19} aria-hidden="true" /></span>
            <div><strong>Questions?</strong><span>Ask us on the <a href="/contact" style={{ color: "var(--brand)" }}>Contact page</a>.</span></div>
          </li>
        </ul>
      </Card>
      <Card title="The full policy">
        <ul style={{ paddingLeft: 20, margin: 0, display: "grid", gap: 12, lineHeight: 1.65, color: "var(--ink)" }}>
          <li>
            <strong>Information collection:</strong> We collect personal information you provide when creating an account, such as your name, phone number, and group details.
          </li>
          <li>
            <strong>Use of information:</strong> Your information is used to provide and improve our services, communicate with you, and ensure security.
          </li>
          <li>
            <strong>Sharing:</strong> We do not sell or share your personal information with third parties except as required by law or to provide our services.
          </li>
          <li>
            <strong>Security:</strong> We implement reasonable measures to protect your data, but cannot guarantee absolute security.
          </li>
          <li>
            <strong>Changes:</strong> We may update this policy. Continued use of our services means you accept the changes.
          </li>
          <li>
            <strong>Contact:</strong> For privacy questions, please <a href="/contact" style={{ color: "var(--brand)" }}>contact us here</a>.
          </li>
        </ul>
      </Card>
    </Page>
  );
}

export default PrivacyPolicy;
