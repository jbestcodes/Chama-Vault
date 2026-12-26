import React, { useState, useEffect } from "react";
import { Send, Inbox, Reply, Bug } from "lucide-react";
import { Page, PageHeader, Card, Alert, Field } from "../components/ui";
import contactArt from "../media/contact-help.svg";

function ContactUs() {
  const [form, setForm] = useState({
    full_name: "",
    contact_info: "",
    group_name: "",
    message: "",
    reason: "Reporting a bug",
  });
  const [status, setStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Contact us - Jaza Nyumba";
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatus("");

    try {
      const response = await fetch("https://formspree.io/f/mwprvzne", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: form.full_name,
          contact_info: form.contact_info,
          group_name: form.group_name,
          message: form.message,
          reason: form.reason,
          subject: `Jaza Nyumba Contact: ${form.reason}`,
        })
      });

      if (response.ok) {
        setStatus("success");
        setForm({
          full_name: "",
          contact_info: "",
          group_name: "",
          message: "",
          reason: "Reporting a bug"
        });
      } else {
        setStatus("error");
      }
    } catch (error) {
      console.error("Form submission error:", error);
      setStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Values are sent as-is to the form service, so they stay unchanged.
  const reasonOptions = [
    "Reporting a bug",
    "Suggesting a new feature",
    "Rating the app",
    "General inquiry",
    "Technical support",
    "Other",
  ];

  return (
    <Page>
      <PageHeader
        title="Contact us"
        intro="Found a bug, missing a feature, or stuck on something? Jaza Nyumba is in early access and your message goes straight to the people building it."
      />

      {status === "success" && (
        <Alert tone="ok" onClose={() => setStatus("")}>
          <strong>Message sent.</strong> We will reply to the phone number or email you gave.
        </Alert>
      )}
      {status === "error" && (
        <Alert tone="danger" onClose={() => setStatus("")}>
          <strong>Your message was not sent.</strong> Check your internet connection and try again. Your text is still in the form.
        </Alert>
      )}

      <div className="ui-split">
      <Card>
        <form onSubmit={handleSubmit}>
          <Field label="Your name" htmlFor="contact-name">
            <input
              id="contact-name"
              type="text"
              name="full_name"
              className="ui-input"
              value={form.full_name}
              onChange={handleChange}
              placeholder="e.g. Wanjiru Kamau"
              autoComplete="name"
              required
            />
          </Field>

          <Field label="Phone number or email" hint="So we can reply to you." htmlFor="contact-info">
            <input
              id="contact-info"
              type="text"
              name="contact_info"
              className="ui-input"
              value={form.contact_info}
              onChange={handleChange}
              placeholder="e.g. 0712 345 678 or you@example.com"
              required
            />
          </Field>

          <Field label="Group name" htmlFor="contact-group">
            <input
              id="contact-group"
              type="text"
              name="group_name"
              className="ui-input"
              value={form.group_name}
              onChange={handleChange}
              placeholder="e.g. Umoja Women Group"
              required
            />
          </Field>

          <Field label="What is it about?" htmlFor="contact-reason">
            <select
              id="contact-reason"
              name="reason"
              className="ui-input"
              value={form.reason}
              onChange={handleChange}
              required
            >
              {reasonOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </Field>

          <Field
            label="Message"
            hint={`${form.message.length}/1000 characters`}
            htmlFor="contact-message"
          >
            <textarea
              id="contact-message"
              name="message"
              className="ui-input"
              value={form.message}
              onChange={handleChange}
              placeholder="What happened, or what would help your group?"
              required
              rows={6}
              maxLength={1000}
              style={{ resize: "vertical" }}
            />
          </Field>

          <button type="submit" className="ui-btn ui-btn-primary" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <span className="ui-spinner" style={{ width: 16, height: 16, borderWidth: 2, borderTopColor: "#fff" }} aria-hidden="true" />
                Sending
              </>
            ) : (
              <>
                <Send size={17} aria-hidden="true" />
                Send message
              </>
            )}
          </button>
        </form>
      </Card>

      <aside>
        <img
          className="ui-art"
          src={contactArt}
          width="360"
          height="300"
          loading="lazy"
          alt="A member sends a message from their phone and gets a reply."
          style={{ maxWidth: 360, margin: "0 auto 20px" }}
        />
        <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 14px" }}>What happens next</h2>
        <ul className="ui-points">
          <li>
            <span className="ui-icon-tile"><Inbox size={19} aria-hidden="true" /></span>
            <div><strong>We read every message</strong><span>It comes straight to the people building the app.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><Reply size={19} aria-hidden="true" /></span>
            <div><strong>We reply to you</strong><span>On the phone number or email you give.</span></div>
          </li>
          <li>
            <span className="ui-icon-tile"><Bug size={19} aria-hidden="true" /></span>
            <div><strong>Reporting a bug?</strong><span>Say which page you were on and what you pressed.</span></div>
          </li>
        </ul>
      </aside>
      </div>
    </Page>
  );
}

export default ContactUs;
