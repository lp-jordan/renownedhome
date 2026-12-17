import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { AdminHeader } from "./AdminUI";

const SECTION_LABELS = [
  ["intro", "Intro"],
  ["team", "Team"],
  ["offer", "Email offer"],
  ["reader", "Reader"],
  ["cta", "CTA"],
];

const CTA_LABELS = [
  ["buy", "Shop the series"],
  ["tip", "Tip the team"],
  ["mailing", "Email submitted"],
  ["bundle", "Bundle checkout"],
];

function formatRate(count, total) {
  if (!total) return "0%";
  return `${Math.round((count / total) * 100)}%`;
}

function formatSeconds(seconds) {
  if (!seconds) return "0s";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}m ${remainder}s`;
}

export default function FunnelAdmin() {
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getFunnelAnalytics()
      .then((d) => setAnalytics(d.analytics))
      .catch((err) => setError(err.message));
  }, []);

  const shell = (body, meta) => (
    <div className="adm-page">
      <AdminHeader title="/read funnel" meta={meta} />
      {body}
    </div>
  );

  if (error) return shell(<p className="adm-empty">{error}</p>);
  if (!analytics) return shell(<p className="adm-empty">Loading…</p>);
  if (!analytics.totalSessions) {
    return shell(<p className="adm-empty">No /read visits yet. Numbers appear once people start arriving.</p>);
  }

  const introCount = analytics.sections.intro || analytics.totalSessions;
  const maxPageSessions = analytics.pageDropoff.reduce((max, row) => Math.max(max, row.sessions), 0);

  return (
    <div className="adm-page">
      <AdminHeader
        title="/read funnel"
        meta={<span>{analytics.totalSessions} visit{analytics.totalSessions !== 1 ? "s" : ""} to /read</span>}
      />
      <div>
      </div>

      <div className="dashboard-stat-grid">
        <div className="dashboard-stat-card">
          <span className="dashboard-stat-card__label">Avg time on page</span>
          <span className="dashboard-stat-card__value">{formatSeconds(analytics.avgTimeOnPageSeconds)}</span>
        </div>
        {SECTION_LABELS.map(([key, label]) => (
          <div key={key} className="dashboard-stat-card">
            <span className="dashboard-stat-card__label">{label} reached</span>
            <span className="dashboard-stat-card__value">{formatRate(analytics.sections[key], introCount)}</span>
            <span className="dashboard-stat-card__hint">{analytics.sections[key]} sessions</span>
          </div>
        ))}
      </div>

      <section className="dashboard-section">
        <h3>CTA clicks</h3>
        <div className="adm-table-wrap"><table className="orders-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Clicks</th>
              <th>% of sessions reaching CTA</th>
            </tr>
          </thead>
          <tbody>
            {CTA_LABELS.map(([key, label]) => (
              <tr key={key}>
                <td>{label}</td>
                <td>{analytics.ctaClicks[key] || 0}</td>
                <td>{formatRate(analytics.ctaClicks[key], analytics.sections.cta)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      {analytics.pageDropoff.length ? (
        <section className="dashboard-section">
          <h3>Reader page drop-off</h3>
          <p className="field-help">Sessions that reached each page of the issue.</p>
          <div className="funnel-admin__page-list">
            {analytics.pageDropoff.map((row) => (
              <div key={row.page} className="funnel-admin__page-row">
                <span className="funnel-admin__page-label">Page {row.page}</span>
                <div className="funnel-admin__bar-track">
                  <div
                    className="funnel-admin__bar-fill"
                    style={{ width: formatRate(row.sessions, maxPageSessions) }}
                  />
                </div>
                <span className="funnel-admin__page-value">{row.sessions}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
