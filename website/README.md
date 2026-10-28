# HELARROW — Official Game Promotional Website 🏹

> **Draw the Line. Loose the Arrow. Become the Crow.**  
> A high-performance, responsive Next.js promotional web application for the game **HELARROW**, fueled by Sri Lankan registered solo development studio **HelaO2**.

---

## 🌟 Overview

This website serves as the primary storefront and promotional hub for **HELARROW**, featuring:
- **Atmospheric Visual Identity**: Ink-and-paper aesthetic, rich calligraphy accents, dark theme with vermilion red & royal blue highlights.
- **Dynamic Platform Stores**: Call-to-action badges for Steam, Epic Games, Xbox, and Android Google Play.
- **Rich Screenshot Gallery**: 50+ curated game scenes with filter tabs (All, World, Combat, Culture) and an interactive fullscreen lightbox with keyboard navigation.
- **Interactive World Map & Act Guides**: Detailed breakdown of regions across Sri Lanka, Yamato Japan, Joseon Korea, Himalayas, and Silk Road.
- **Global Localization Showcase**: 10 fully supported languages (English, Sinhala, Tamil, Japanese, Korean, Simplified Chinese, German, French, Spanish, Russian).
- **HelaO2 Solo Studio & Support Hub**: Buy Me a Coffee, Patreon support links, Discord, and direct email (`support@helao2.com`) for bug reporting, suggestions, and feature requests.
- **Secret Admin Control Center (`/h2ox`)**: Secure management portal to configure store links, social handles, support channels, Google Analytics (GA4 / GTM), and SEO metadata dynamically with localStorage persistence and export/import capability.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18.x or 20.x+
- npm (or pnpm / yarn)

### Development

```bash
cd website
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the website.

### Production Build

```bash
npm run build
npm start
```

---

## 🔐 Secret Admin Portal

The site includes an integrated configuration dashboard at:
```
http://localhost:3000/h2ox
```
*(or `https://helarrow.com/h2ox` in production)*

Default credentials:
- **Email**: `admin@helao2.com`
- **Password**: `Lasakaru@199823`

Features available in the admin panel:
1. **Company & Brand**: Edit studio name, tagline, website, and company logo.
2. **Store Links**: Update Steam, Epic Games Store, Xbox, and Android Play Store URLs.
3. **Crowdfunding & Community**: Manage Buy Me a Coffee, Patreon, Discord, and social media handles.
4. **Analytics & SEO**: Setup Google Analytics measurement ID (`G-XXXXXXXXXX`), Google Tag Manager container, custom meta descriptions, and OpenGraph images.
5. **Security & Credentials**: Change the admin login credentials directly from the settings panel.

---

## 🌐 Custom Domain & Deployment

The website is optimized for deployment on Vercel, Cloudflare Pages, or any Node.js hosting platform, pointed to your custom domain `helarrow.com`:

```bash
# Vercel deployment
vercel --prod
```

Configure your DNS records:
- **A Record**: `@` → `76.76.21.21` (or your host IP)
- **CNAME**: `www` → `cname.vercel-dns.com`

---

## 🛡️ License & Credits

© 2026 **HelaO2**. All rights reserved.  
Made with 🏹 in Sri Lanka.
