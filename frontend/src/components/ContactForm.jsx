"use client";

import { useState } from "react";
import { useForm, ValidationError } from "@formspree/react";
import { site } from "@/lib/site";

const projectTypes = [
  "Small business website",
  "Landing page",
  "Fixes + refresh",
  "Web app",
  "Something else",
];

const budgets = ["Under $1,000", "$1,000–$2,500", "$2,500+", "Not sure yet"];

const nextSteps = [
  "I reply with a few questions, usually within a day.",
  "We have a quick call about your goals.",
  "You get a fixed price and timeline before any work starts.",
];

export default function ContactForm() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    subject: "",
    projectType: "",
    budget: "",
    message: ""
  });

  // Formspree hook
  const [state, handleSubmit] = useForm("xgvggoza");

  const handleChange = (e) => {
    const { name, value } = e.target;
    // Handle the _replyto field specially
    const fieldName = name === "_replyto" ? "email" : name;

    setFormData((prev) => ({
      ...prev,
      [fieldName]: value
    }));
  };

  if (state.succeeded) {
    return (
      <main className="wrap contact">
        <div className="contact-intro" role="status">
          <h1>Message sent.</h1>
          <p className="lede">
            It&apos;s in my inbox. I usually reply within a day, with a few
            questions about what you need.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap contact">
      <div className="contact-intro">
        <h1>Let&apos;s build something.</h1>
        <p className="lede">
          Tell me about your project. You say the word, and I&apos;ll get to coding.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="contact-form on-bone">
        {/* Optional: Honeypot anti-spam field */}
        <input
          type="text"
          name="_gotcha"
          tabIndex="-1"
          autoComplete="off"
          style={{ display: "none" }}
        />
        {/* Optional: override email subject in what Formspree sends you */}
        <input type="hidden" name="_subject" value={`Maroon Raccoon: ${formData.subject || "New message"}`} />

        <div className="form-field">
          <label htmlFor="name">Name (required)</label>
          <input
            type="text"
            id="name"
            name="name"
            required
            placeholder="Your name"
            value={formData.name}
            onChange={handleChange}
          />
          <ValidationError prefix="Name" field="name" errors={state.errors} className="form-error" />
        </div>

        <div className="form-field">
          <label htmlFor="email">Email (required)</label>
          <input
            type="email"
            id="email"
            name="_replyto"
            required
            placeholder="you@example.com"
            value={formData.email}
            onChange={handleChange}
          />
          <ValidationError prefix="Email" field="_replyto" errors={state.errors} className="form-error" />
        </div>

        <div className="form-field">
          <label htmlFor="subject">Subject</label>
          <input
            type="text"
            id="subject"
            name="subject"
            placeholder="What's this about?"
            value={formData.subject}
            onChange={handleChange}
          />
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="projectType">Project type</label>
            <select id="projectType" name="projectType" value={formData.projectType} onChange={handleChange}>
              <option value="">Choose one…</option>
              {projectTypes.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="budget">Budget</label>
            <select id="budget" name="budget" value={formData.budget} onChange={handleChange}>
              <option value="">Choose one…</option>
              {budgets.map((budget) => (
                <option key={budget}>{budget}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="message">Message (required)</label>
          <textarea
            id="message"
            name="message"
            required
            rows="6"
            placeholder="Tell me about your project, timeline, and goals…"
            value={formData.message}
            onChange={handleChange}
          />
          <ValidationError prefix="Message" field="message" errors={state.errors} className="form-error" />
        </div>

        <button
          type="submit"
          disabled={state.submitting}
          className="cta-button"
        >
          {state.submitting ? "Sending…" : "Send message"}
        </button>

        {/* General (non-field-specific) errors */}
        <ValidationError errors={state.errors} className="form-error" />
      </form>

      <div className="contact-aside">
        <h2>What happens next</h2>
        <ol className="contact-steps">
          {nextSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>

        <h2>Rather email?</h2>
        <p className="contact-links">
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a href={site.founder.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href={site.founder.github} target="_blank" rel="noopener noreferrer">GitHub</a>
        </p>
      </div>
    </main>
  );
}
