import React, { useEffect } from "react";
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
      <Card>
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
