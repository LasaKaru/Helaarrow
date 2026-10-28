"use client";

import { useState, useEffect, useCallback } from "react";

/* ── Types ── */
interface SiteSettings {
  /* Company / Brand */
  companyName: string;
  companyTagline: string;
  companyWebsite: string;
  companyLogo: string;

  /* Links */
  steamLink: string;
  epicLink: string;
  xboxLink: string;
  androidLink: string;
  buyMeCoffeeLink: string;
  patreonLink: string;

  /* Social */
  twitterHandle: string;
  discordLink: string;
  youtubeLink: string;
  instagramLink: string;
  facebookLink: string;
  redditLink: string;
  tiktokLink: string;

  /* Support */
  supportEmail: string;

  /* Analytics & SEO */
  gaTrackingId: string;
  gtagId: string;
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string;
  ogImageUrl: string;

  /* Admin */
  adminEmail: string;
  adminPassword: string;
}

const DEFAULT_SETTINGS: SiteSettings = {
  companyName: "HelaO2",
  companyTagline: "Solo Game Development Studio",
  companyWebsite: "https://helao2.com",
  companyLogo: "/brand/helao2-light.webp",
  steamLink: "",
  epicLink: "",
  xboxLink: "",
  androidLink: "",
  buyMeCoffeeLink: "",
  patreonLink: "",
  twitterHandle: "@helarrowgame",
  discordLink: "",
  youtubeLink: "",
  instagramLink: "",
  facebookLink: "",
  redditLink: "",
  tiktokLink: "",
  supportEmail: "support@helao2.com",
  gaTrackingId: "",
  gtagId: "",
  metaTitle: "HELARROW — Draw the Line. Loose the Arrow. Become the Crow.",
  metaDescription: "A stylised ink-and-paper action-archery game with co-op & PvP. By HelaO2.",
  metaKeywords: "HELARROW, action archery, ink game, open world, co-op, PvP, Steam, HelaO2",
  ogImageUrl: "/images/og-image.jpg",
  adminEmail: "admin@helao2.com",
  adminPassword: "Lasakaru@199823",
};

/* ═══════════════════════════════════════
   ADMIN PANEL PAGE
   ═══════════════════════════════════════ */
export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState("company");
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [mounted, setMounted] = useState(false);

  /* ── Load persisted settings & theme ── */
  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem("helarrow_admin_settings");
      if (saved) setSettings(JSON.parse(saved));
      const session = sessionStorage.getItem("helarrow_admin_auth");
      if (session === "true") setAuthed(true);

      const curTheme = document.documentElement.getAttribute("data-theme") as "dark" | "light" | null;
      if (curTheme === "light" || curTheme === "dark") {
        setTheme(curTheme);
      } else {
        const savedTheme = (localStorage.getItem("helarrow_theme") as "dark" | "light") || "dark";
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      }
    } catch { /* ignore */ }
  }, []);

  const toggleTheme = () => {
    const current = (document.documentElement.getAttribute("data-theme") as "dark" | "light") || theme;
    const next = current === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("helarrow_theme", next);
    } catch { /* ignore */ }
    document.documentElement.setAttribute("data-theme", next);
  };

  /* ── Login handler ── */
  const handleLogin = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    const storedSettings = (() => {
      try {
        const s = localStorage.getItem("helarrow_admin_settings");
        return s ? JSON.parse(s) : DEFAULT_SETTINGS;
      } catch {
        return DEFAULT_SETTINGS;
      }
    })();

    if (loginEmail === storedSettings.adminEmail && loginPass === storedSettings.adminPassword) {
      setAuthed(true);
      sessionStorage.setItem("helarrow_admin_auth", "true");
    } else {
      setLoginError("Invalid email or password.");
    }
  }, [loginEmail, loginPass]);

  /* ── Save handler ── */
  const handleSave = useCallback(() => {
    setSaving(true);
    try {
      localStorage.setItem("helarrow_admin_settings", JSON.stringify(settings));
      setToast("Settings saved successfully!");
      setTimeout(() => setToast(""), 3000);
    } catch {
      setToast("Failed to save settings.");
    }
    setSaving(false);
  }, [settings]);

  /* ── Update field helper ── */
  const updateField = useCallback(<K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  /* ── Logout ── */
  const handleLogout = useCallback(() => {
    setAuthed(false);
    sessionStorage.removeItem("helarrow_admin_auth");
  }, []);

  /* ═══ SSR SAFE SHELL ═══ */
  if (!mounted) {
    return <div className="admin-page" style={{ minHeight: "100vh" }} />;
  }

  /* ═══ LOGIN SCREEN ═══ */
  if (!authed) {
    return (
      <div className="admin-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", maxWidth: "420px", margin: "2rem auto 0" }}>
          <a href="/" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}>
            ← Return to Website
          </a>
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>

        <form className="admin-login" onSubmit={handleLogin} style={{ marginTop: "2rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>🔐</div>
            <h1>Admin Panel</h1>
            <p>HELARROW Website Administration</p>
          </div>

          {loginError && (
            <div style={{
              background: "rgba(224, 16, 47, 0.1)",
              border: "1px solid rgba(224, 16, 47, 0.3)",
              borderRadius: "8px",
              padding: "0.8rem 1rem",
              marginBottom: "1.2rem",
              fontSize: "0.9rem",
              color: "var(--vermilion)",
            }}>
              {loginError}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              className="form-input"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="admin@helao2.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="admin-pass">Password</label>
            <input
              id="admin-pass"
              type="password"
              className="form-input"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", justifyContent: "center", marginTop: "0.5rem" }}
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  /* ═══ ADMIN DASHBOARD ═══ */
  const TABS = [
    { id: "company", label: "🏢 Company" },
    { id: "links", label: "🔗 Store Links" },
    { id: "social", label: "📱 Social Media" },
    { id: "support", label: "💬 Support" },
    { id: "analytics", label: "📊 Analytics & SEO" },
    { id: "security", label: "🔒 Security" },
  ];

  return (
    <div className="admin-page">
      <div className="admin-panel">
        {/* Header */}
        <div className="admin-header">
          <div>
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: "1.6rem" }}>
              🏹 HELARROW Admin
            </h1>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Manage your website settings securely
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.8rem", alignItems: "center" }}>
            <a href="/" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}>
              ← View Site
            </a>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving…" : "💾 Save All"}
            </button>
            <button className="btn btn-secondary" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="admin-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`admin-tab${activeTab === t.id ? " active" : ""}`}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Company Tab ── */}
        {activeTab === "company" && (
          <div className="admin-section">
            <h3>Company / Brand Settings</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>Company Name</label>
                <input className="form-input" value={settings.companyName} onChange={(e) => updateField("companyName", e.target.value)} />
              </div>
              <div className="form-group">
                <label>Company Tagline</label>
                <input className="form-input" value={settings.companyTagline} onChange={(e) => updateField("companyTagline", e.target.value)} />
              </div>
              <div className="form-group">
                <label>Company Website URL</label>
                <input className="form-input" value={settings.companyWebsite} onChange={(e) => updateField("companyWebsite", e.target.value)} placeholder="https://helao2.com" />
              </div>
              <div className="form-group">
                <label>Company Logo Path</label>
                <input className="form-input" value={settings.companyLogo} onChange={(e) => updateField("companyLogo", e.target.value)} placeholder="/brand/helao2-light.webp" />
              </div>
            </div>
          </div>
        )}

        {/* ── Store Links Tab ── */}
        {activeTab === "links" && (
          <div className="admin-section">
            <h3>Store & Download Links</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>🎮 Steam Store Link</label>
                <input className="form-input" value={settings.steamLink} onChange={(e) => updateField("steamLink", e.target.value)} placeholder="https://store.steampowered.com/app/..." />
              </div>
              <div className="form-group">
                <label>🎮 Epic Games Store Link</label>
                <input className="form-input" value={settings.epicLink} onChange={(e) => updateField("epicLink", e.target.value)} placeholder="https://store.epicgames.com/..." />
              </div>
              <div className="form-group">
                <label>🎮 Xbox Store Link</label>
                <input className="form-input" value={settings.xboxLink} onChange={(e) => updateField("xboxLink", e.target.value)} placeholder="https://www.xbox.com/..." />
              </div>
              <div className="form-group">
                <label>📱 Google Play Link</label>
                <input className="form-input" value={settings.androidLink} onChange={(e) => updateField("androidLink", e.target.value)} placeholder="https://play.google.com/store/apps/details?id=..." />
              </div>
              <div className="form-group">
                <label>☕ Buy Me a Coffee Link</label>
                <input className="form-input" value={settings.buyMeCoffeeLink} onChange={(e) => updateField("buyMeCoffeeLink", e.target.value)} placeholder="https://buymeacoffee.com/..." />
              </div>
              <div className="form-group">
                <label>🎨 Patreon Link</label>
                <input className="form-input" value={settings.patreonLink} onChange={(e) => updateField("patreonLink", e.target.value)} placeholder="https://patreon.com/..." />
              </div>
            </div>
          </div>
        )}

        {/* ── Social Media Tab ── */}
        {activeTab === "social" && (
          <div className="admin-section">
            <h3>Social Media Handles</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>𝕏 Twitter / X Handle</label>
                <input className="form-input" value={settings.twitterHandle} onChange={(e) => updateField("twitterHandle", e.target.value)} placeholder="@helarrowgame" />
              </div>
              <div className="form-group">
                <label>🎮 Discord Invite Link</label>
                <input className="form-input" value={settings.discordLink} onChange={(e) => updateField("discordLink", e.target.value)} placeholder="https://discord.gg/..." />
              </div>
              <div className="form-group">
                <label>▶ YouTube Channel URL</label>
                <input className="form-input" value={settings.youtubeLink} onChange={(e) => updateField("youtubeLink", e.target.value)} placeholder="https://youtube.com/@helarrow" />
              </div>
              <div className="form-group">
                <label>📷 Instagram Handle</label>
                <input className="form-input" value={settings.instagramLink} onChange={(e) => updateField("instagramLink", e.target.value)} placeholder="https://instagram.com/helarrow" />
              </div>
              <div className="form-group">
                <label>📘 Facebook Page</label>
                <input className="form-input" value={settings.facebookLink} onChange={(e) => updateField("facebookLink", e.target.value)} placeholder="https://facebook.com/helarrow" />
              </div>
              <div className="form-group">
                <label>🤖 Reddit</label>
                <input className="form-input" value={settings.redditLink} onChange={(e) => updateField("redditLink", e.target.value)} placeholder="https://reddit.com/r/helarrow" />
              </div>
              <div className="form-group">
                <label>🎵 TikTok</label>
                <input className="form-input" value={settings.tiktokLink} onChange={(e) => updateField("tiktokLink", e.target.value)} placeholder="https://tiktok.com/@helarrow" />
              </div>
            </div>
          </div>
        )}

        {/* ── Support Tab ── */}
        {activeTab === "support" && (
          <div className="admin-section">
            <h3>Support Settings</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>Support Email</label>
                <input className="form-input" type="email" value={settings.supportEmail} onChange={(e) => updateField("supportEmail", e.target.value)} placeholder="support@helao2.com" />
              </div>
            </div>
          </div>
        )}

        {/* ── Analytics & SEO Tab ── */}
        {activeTab === "analytics" && (
          <div className="admin-section">
            <h3>Google Analytics</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>GA Tracking ID (UA-xxx)</label>
                <input className="form-input" value={settings.gaTrackingId} onChange={(e) => updateField("gaTrackingId", e.target.value)} placeholder="UA-XXXXXXXXX-X" />
              </div>
              <div className="form-group">
                <label>Google Tag (G-xxx)</label>
                <input className="form-input" value={settings.gtagId} onChange={(e) => updateField("gtagId", e.target.value)} placeholder="G-XXXXXXXXXX" />
              </div>
            </div>

            <h3 style={{ marginTop: "2rem" }}>SEO Settings</h3>
            <div className="admin-grid">
              <div className="form-group">
                <label>Meta Title</label>
                <input className="form-input" value={settings.metaTitle} onChange={(e) => updateField("metaTitle", e.target.value)} />
              </div>
              <div className="form-group">
                <label>OG Image URL</label>
                <input className="form-input" value={settings.ogImageUrl} onChange={(e) => updateField("ogImageUrl", e.target.value)} />
              </div>
            </div>
            <div className="form-group" style={{ marginTop: "1rem" }}>
              <label>Meta Description</label>
              <textarea className="form-input form-textarea" value={settings.metaDescription} onChange={(e) => updateField("metaDescription", e.target.value)} />
            </div>
            <div className="form-group">
              <label>Meta Keywords (comma-separated)</label>
              <textarea className="form-input form-textarea" value={settings.metaKeywords} onChange={(e) => updateField("metaKeywords", e.target.value)} />
            </div>
          </div>
        )}

        {/* ── Security Tab ── */}
        {activeTab === "security" && (
          <div className="admin-section">
            <h3>Admin Credentials</h3>
            <div style={{
              background: "rgba(224, 16, 47, 0.06)",
              border: "1px solid rgba(224, 16, 47, 0.2)",
              borderRadius: "8px",
              padding: "1rem",
              marginBottom: "1.5rem",
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
            }}>
              ⚠️ Changing these credentials will take effect after saving. Make sure to remember your new credentials.
            </div>
            <div className="admin-grid">
              <div className="form-group">
                <label>Admin Email</label>
                <input className="form-input" type="email" value={settings.adminEmail} onChange={(e) => updateField("adminEmail", e.target.value)} />
              </div>
              <div className="form-group">
                <label>Admin Password</label>
                <input className="form-input" type="password" value={settings.adminPassword} onChange={(e) => updateField("adminPassword", e.target.value)} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
