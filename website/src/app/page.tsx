"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";
import InkCanvas3D from "../components/InkCanvas3D";

/* ───────── Gallery Data ───────── */
const SCREENSHOTS = [
  { src: "/screenshots/intro-sigiriya.jpg", alt: "Sigiriya's Lion Rock with a colossus walking on the horizon" },
  { src: "/screenshots/nine-arch.jpg", alt: "The Nine Arch Bridge with the blue-and-red train crossing" },
  { src: "/screenshots/colosseum.jpg", alt: "The Colosseum in the Atlas of Wonders" },
  { src: "/screenshots/taj.jpg", alt: "The Taj Mahal gardens" },
  { src: "/screenshots/title-attract.jpg", alt: "Title screen with the live attract-mode battle" },
  { src: "/screenshots/heroes.jpg", alt: "The playable heroes" },
  { src: "/screenshots/battle.jpg", alt: "Archer loosing ink arrows at a Yaksha pack" },
  { src: "/screenshots/powers.jpg", alt: "Crow Swarm power stunning Yakshas" },
  { src: "/screenshots/elephant-ride.jpg", alt: "Riding a caparisoned elephant through Lanka" },
  { src: "/screenshots/yamato-castle.jpg", alt: "White Heron Castle in Yamato Province" },
  { src: "/screenshots/joseon-palace.jpg", alt: "Gyeongbok Palace in the Joseon Valley" },
  { src: "/screenshots/anuradhapura-ruwanweli.jpg", alt: "Ruwanweli Seya in the Kingdom of Anuradhapura" },
  { src: "/screenshots/angkor-temple.jpg", alt: "The Angkor temple-mountain inside its moat" },
  { src: "/screenshots/himalaya-chorten.jpg", alt: "The Great Chorten in the High Himalaya" },
  { src: "/screenshots/margin-islands.jpg", alt: "Paper islands floating above the Margin" },
  { src: "/screenshots/night-lamps.jpg", alt: "Lamplit streets in a secret city at night" },
  { src: "/screenshots/harbour-battle.jpg", alt: "The harbour sloop firing at Red Quill smuggler boats" },
  { src: "/screenshots/pets.jpg", alt: "Companion pets: dog, cat, mongoose, peacock, elephant calf" },
  { src: "/screenshots/silkroad-marakanda.jpg", alt: "Marakanda, the Silk Road oasis city" },
  { src: "/screenshots/highlands-castle.jpg", alt: "Eilean Mhor Castle in the Northern Highlands" },
  { src: "/screenshots/cave-dambulla.jpg", alt: "Inside the Dambulla Cave Temple" },
  { src: "/screenshots/season-joseon-winter.jpg", alt: "Winter snowfall on the Joseon palace" },
  { src: "/screenshots/festival-obon.jpg", alt: "The Bon dance at Obon" },
  { src: "/screenshots/voiced-cutscene.jpg", alt: "A voiced cutscene with speaker's ink name plate" },
];

/* ───────── Features Data ───────── */
const FEATURES = [
  { icon: "🏹", title: "Action Archery", text: "Feel the draw, the tension, the perfect release. Every arrow leaves an ink trail and every headshot banishes. Five bow inks, seven melee weapons, and ink reactions that chain." },
  { icon: "🐦", title: "Crow Form Flight", text: "Shapeshift into a black crow and soar across the ink-painted world. Speed boost with manga radial lines. Land and reform in an explosion of ink shards." },
  { icon: "🌏", title: "15 Massive Zones", text: "From the Bone Meadows to ancient Japan, Korea, Sri Lanka, the Silk Road, Angkor, the Himalayas and the surreal Margin — each with its own palette, landmarks and secrets." },
  { icon: "⚔️", title: "12-Act Campaign", text: "Fifty-seven chapters across twelve acts. Hunt the Red Quill, explore secret cities, and uncover the Scribe's past. Voiced cutscenes, story choices with lasting consequences." },
  { icon: "🤝", title: "4-Player Co-op & PvP", text: "Team up in co-op with host migration, boss raids, clans and contracts. Or clash in Banner War, Wanted, ranked duels and yabusame races." },
  { icon: "🏰", title: "Secret Cities", text: "Discover eleven hidden walled cities — from Tudor Ravensmoor to Sinhala Vijithapura — each with townsfolk routines, market days, restoration projects and named regulars." },
  { icon: "🗡️", title: "Stealth & Parkour", text: "Silent takedowns, air assassinations, hay cart hiding, disguises, alarm bells. Mantle, climb, wall-run, zipline and leap of faith from viewpoints." },
  { icon: "🐎", title: "Mounts & Vehicles", text: "Tame wild horses and elephants, ride trains, drive jeeps and tuk-tuks, sail the harbour sloop, and fly the Dandu Monara peacock chariot." },
  { icon: "🎨", title: "Living Ink Art", text: "Every pixel is drawn in ink on paper. Toon ramp shading, depth outlines, paper grain, hatching, weather washes, and manga speed lines. A moving sketchbook." },
  { icon: "🌤️", title: "Dynamic World", text: "Four seasons with snow, cherry blossom and monsoons. Day-night cycles with lantern-lit nights. Weather changes the ink. Natural disasters reshape the land." },
  { icon: "🎵", title: "Adaptive Soundtrack", text: "A procedural band plays in each zone's scale — bansuri flute, Geta Bera drums, koto, gayageum — following the action through explore, combat and festival cues." },
  { icon: "🏆", title: "Endless Content", text: "Daily Ink Vaults, weekly raid rotations, the Ink Tower roguelike, Warden Gauntlet boss rush, seasonal pass, photo contests, fishing, cooking and hunting." },
];

/* ───────── Zones Data ───────── */
const ZONES = [
  { name: "Bone Meadows", warden: "Maha Kola", desc: "Mesa castle, cathedrals, gothic gates and obelisk forests" },
  { name: "Lanka Highlands", warden: "Mahasona", desc: "Sigiriya's Lion Rock, the Nine Arch Bridge, tea terraces" },
  { name: "Atlas of Wonders", warden: "The Ash Gladiator", desc: "Colosseum, Taj Mahal, El Castillo, the Great Wall" },
  { name: "Northern Highlands", warden: "The Cailleach", desc: "Eilean Mhor Castle, loch, standing stones, snow-capped bens" },
  { name: "Yamato Province", warden: "Ō-Tengu", desc: "Golden Pavilion, White Heron Castle, torii and pagodas" },
  { name: "Kingdom of Anuradhapura", warden: "Riri Yaka", desc: "Ruwanweli Seya, Sri Maha Bodhi, ancient dagobas" },
  { name: "The Silk Road", warden: "Azhdaha", desc: "Dune sea, caravanserai, turquoise-domed citadel" },
  { name: "Angkor Jungle", warden: "Kala Rahu", desc: "Temple-mountain, Bayon's smiling faces, Ta Prohm's roots" },
  { name: "High Himalaya", warden: "The Migoi", desc: "Tiger's Nest, White Dzong, rope bridges, glaciers" },
  { name: "The Margin", warden: "The Blot", desc: "Paper islands above a blank page, fading to pencil sketch" },
  { name: "Joseon Valley", warden: "Bulgasari", desc: "Gyeongbok Palace, Temple of the Buddha Land, Hwaseong Fortress" },
  { name: "Bagan", warden: "Bilu Ma", desc: "Two hundred temples, Mount Popa, Irrawaddy, hot-air balloons" },
  { name: "Ravana's Kingdom", warden: "Ten-Faced Shadow", desc: "Ravana Falls, golden palace on Trikuta, the Dandu Monara" },
  { name: "Hill Country", warden: "Andhakara", desc: "Kandy Lake, Temple of the Tooth, Sri Pada pilgrimage by lantern" },
  { name: "Southern Shore", warden: "Lunu Yakinni", desc: "Yala leopards, Hikkaduwa coral, Trincomalee wreck, stilt fishermen" },
];

const LANGUAGES = [
  "English", "简体中文", "繁體中文", "Русский", "Español", "Português (BR)",
  "Deutsch", "日本語", "Français", "Polski", "한국어", "Türkçe",
  "Italiano", "Українська", "ไทย", "Tiếng Việt", "සිංහල", "தமிழ்", "हिन्दी"
];

/* ───────── Changelog History ───────── */
const CHANGELOG = [
  {
    version: "v0.6.0",
    title: "The Margin & Walled Secret Cities",
    date: "Current Release",
    badge: "Latest Release",
    tags: ["🗺️ 11 Open Zones", "⚔️ PvP & Co-op", "🐾 Companion Pets", "🎨 4 Seasons"],
    highlights: [
      "Added 11 Open Zones, including The Margin (floating paper islands fading to pencil sketch at world's edge).",
      "Walled secret cities with daily routines for townsfolk, city notoriety, and restoration mechanics.",
      "Companion Pets with outfits (dog, cat, mongoose, peacock, and elephant calf) with command controls.",
      "15 Playable Heroes with unique talent trees, plus 7 melee and thrown weapons alongside the signature bow.",
      "4-player co-op contracts and PvP modes: Banner War, Wanted (hide & hunt), and Yabusame mounted archery races.",
      "Dynamic weather with lamplit nights, rain puddle reflections, and 4 distinct seasons (Snow, Cherry Blossom, Maple, Monsoon).",
      "Full localization support for 19 languages across all dialogue, codex, and missions.",
    ],
  },
  {
    version: "v0.5.0",
    title: "Citadels of Japan, Korea & Lanka",
    date: "Major Milestone",
    badge: "Milestone",
    tags: ["🗺️ World Expansion", "🥷 Stealth Takedowns", "🐎 Mounts"],
    highlights: [
      "Added Yamato Province (ancient Japan) with White Heron Castle, Inari torii tunnels, and Shirakawa-gō farmhouses.",
      "Added Joseon Valley (ancient Korea) featuring Gyeongbok Palace, royal tombs, and Han River ferry rafts.",
      "Added ancient Kingdom of Anuradhapura (Sri Lanka) with Ruwanweli Seya elephant-wall courts and Sri Maha Bodhi terraces.",
      "Deep stealth mechanics: assassinations, smoke distractions, rooftop parkour, and hay cart hideaways.",
      "Ridable caparisoned elephants, warhorses, carriages, and harbour sloops.",
    ],
  },
  {
    version: "v0.4.0",
    title: "The Silk Road & Himalayan Dzongs",
    date: "Expansion Update",
    badge: "Content Update",
    tags: ["🏜️ Silk Road", "🏔️ Himalayas", "🏹 Ink Sigils"],
    highlights: [
      "Added Marakanda oasis city with the Blue Minaret and Silk Road Caravanserai trading posts.",
      "Added High Himalaya region with Great Chorten prayer flags and the fortress city of Dzongkhar.",
      "Expanded ink powers: Crimson piercing fire, Bone barrier ward, Azure frost slowing, and Dream phantom decoys.",
      "Dambulla Cave Temples lit by lantern light and Catacombs of the Bone Saints flooded with crimson ink.",
    ],
  },
  {
    version: "v0.3.0",
    title: "Crow Familiar & Aerial Gliding",
    date: "Core Systems",
    badge: "Gameplay",
    tags: ["🦅 Crow Shapeshifting", "🎵 Soundtrack", "🌐 Networking"],
    highlights: [
      "Real-time Crow Transformation: take flight, glide across mountain thermal updrafts, and scout Yaksha camps.",
      "Viewpoint synchronization from ancient spires revealing map sectors and hidden ink wells.",
      "Adaptive orchestral soundtrack dynamically layering traditional eastern instruments during combat encounters.",
      "Multiplayer networking framework with regional room matchmaking and telemetry.",
    ],
  },
  {
    version: "v0.2.0",
    title: "The Sigil-Archer's Arsenal",
    date: "Alpha Update",
    badge: "Combat",
    tags: ["🏹 Archery Physics", "👹 Yaksha Bosses"],
    highlights: [
      "Kinetic action-archery physics: dynamic arrow drop, bow tension charging curve, and precision hitboxes.",
      "First Yaksha boss battles: Maha Sona and Ravana's shadowy ink sentinels with telegraph attack patterns.",
      "Attract-mode cinematic title sequence showcasing live simulated combat.",
    ],
  },
  {
    version: "v0.1.0",
    title: "Genesis of the Ink Wilds",
    date: "Initial Prototype",
    badge: "Prototype",
    tags: ["🏛️ Sigiriya Citadel", "📜 Ink Art Style"],
    highlights: [
      "First playable prototype featuring Sigiriya's Lion Rock citadel rising above crimson mist.",
      "Foundational ink-and-paper hand-drawn aesthetic inspired by classical Asian calligraphy and woodblock prints.",
      "Solo studio founding by HelaO2 in Sri Lanka.",
    ],
  },
];

/* ═══════════════════════════════════════
   MAIN PAGE COMPONENT
   ═══════════════════════════════════════ */
export default function HomePage() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [galleryPage, setGalleryPage] = useState(1);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [mounted, setMounted] = useState(false);
  const [heroTilt, setHeroTilt] = useState({ rx: 0, ry: 0, bgX: 0, bgY: 0 });
  const animRef = useRef<(HTMLElement | null)[]>([]);

  const GALLERY_PER_PAGE = 12;
  const totalPages = Math.ceil(SCREENSHOTS.length / GALLERY_PER_PAGE);
  const paginatedScreenshots = SCREENSHOTS.slice(0, galleryPage * GALLERY_PER_PAGE);

  /* ── 3D Hero Parallax Handlers ── */
  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      rx: -y * 14,
      ry: x * 14,
      bgX: -x * 28,
      bgY: -y * 28,
    });
  };

  const handleHeroMouseLeave = () => {
    setHeroTilt({ rx: 0, ry: 0, bgX: 0, bgY: 0 });
  };

  /* ── 3D Card Tilt Handlers ── */
  const handleCardMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const rx = ((y - cy) / cy) * -8;
    const ry = ((x - cx) / cx) * 8;
    card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(8px)`;
    card.style.setProperty("--mouse-x", `${((x / rect.width) * 100).toFixed(1)}%`);
    card.style.setProperty("--mouse-y", `${((y / rect.height) * 100).toFixed(1)}%`);
  };

  const handleCardMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
    const card = e.currentTarget;
    card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)";
  };

  /* ── Theme synchronisation ── */
  useEffect(() => {
    setMounted(true);
    try {
      const current = document.documentElement.getAttribute("data-theme") as "dark" | "light" | null;
      if (current === "light" || current === "dark") {
        setTheme(current);
      } else {
        const saved = (localStorage.getItem("helarrow_theme") as "dark" | "light") || "dark";
        setTheme(saved);
        document.documentElement.setAttribute("data-theme", saved);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const toggleTheme = () => {
    const current = (document.documentElement.getAttribute("data-theme") as "dark" | "light") || theme;
    const next = current === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem("helarrow_theme", next);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute("data-theme", next);
  };

  /* ── Scroll listener ── */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* ── Intersection Observer for animations ── */
  const observeRef = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    animRef.current.push(el);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("visible");
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );
    animRef.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* ═══ NAVIGATION ═══ */}
      <nav className={`nav${scrolled ? " scrolled" : ""}`} id="nav">
        <div className="nav-inner">
          <a href="#" className="nav-logo" aria-label="HelaO2 Home">
            <Image
              src={mounted && theme === "light" ? "/brand/helao2.webp" : "/brand/helao2-light.webp"}
              alt="HelaO2 Logo"
              width={120}
              height={36}
              style={{ height: "auto" }}
              priority
            />
          </a>
          <div className="nav-links">
            <a href="#features" className="nav-link">Features</a>
            <a href="#gallery" className="nav-link">Gallery</a>
            <a href="#zones" className="nav-link">World</a>
            <a href="#platforms" className="nav-link">Platforms</a>
            <a href="#changelog" className="nav-link">Changelog</a>
            <a href="#support" className="nav-link">Support</a>

            {/* Dark / Light Mode Toggle Button */}
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${mounted && theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${mounted && theme === "light" ? "dark" : "light"} mode`}
            >
              {mounted && theme === "light" ? (
                /* Moon Icon */
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
                /* Sun Icon */
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
              )}
            </button>

            <a href="#platforms" className="btn btn-primary nav-cta">Play Now</a>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            {/* Quick theme toggle for mobile viewports next to burger */}
            <button
              type="button"
              className="theme-toggle nav-mobile-toggle"
              onClick={toggleTheme}
              aria-label={`Switch to ${mounted && theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${mounted && theme === "light" ? "dark" : "light"} mode`}
            >
              {mounted && theme === "light" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              ) : (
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
              )}
            </button>

            <button
              className="nav-burger"
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label="Toggle menu"
            >
              <span style={mobileMenu ? { transform: "rotate(45deg) translate(5px,5px)" } : {}} />
              <span style={mobileMenu ? { opacity: 0 } : {}} />
              <span style={mobileMenu ? { transform: "rotate(-45deg) translate(5px,-5px)" } : {}} />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      <div className={`nav-mobile${mobileMenu ? " open" : ""}`}>
        <a href="#features" onClick={() => setMobileMenu(false)}>Features</a>
        <a href="#gallery" onClick={() => setMobileMenu(false)}>Gallery</a>
        <a href="#zones" onClick={() => setMobileMenu(false)}>World</a>
        <a href="#platforms" onClick={() => setMobileMenu(false)}>Platforms</a>
        <a href="#changelog" onClick={() => setMobileMenu(false)}>Changelog</a>
        <a href="#support" onClick={() => setMobileMenu(false)}>Support</a>
        <button
          type="button"
          className="theme-toggle-mobile"
          onClick={() => {
            toggleTheme();
          }}
        >
          {theme === "dark" ? "☀️ Switch to Light Mode" : "🌙 Switch to Dark Mode"}
        </button>
        <a href="#platforms" className="btn btn-primary" onClick={() => setMobileMenu(false)}>Play Now</a>
      </div>

      {/* ═══ HERO SECTION ═══ */}
      <section
        className="hero"
        id="hero"
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
      >
        <div
          className="hero-bg"
          style={{
            transform: `scale(1.08) translate(${heroTilt.bgX}px, ${heroTilt.bgY}px)`,
          }}
        >
          <Image
            src="/images/hero-banner.jpg"
            alt="HELARROW hero artwork"
            fill
            style={{ objectFit: "cover" }}
            priority
          />
        </div>
        <div className="hero-overlay" />
        <InkCanvas3D />
        <div
          className="hero-content"
          style={{
            transform: `perspective(1000px) rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg) translateZ(20px)`,
          }}
        >
          <div className="hero-badge">🏹 HelaO2 Presents</div>
          <h1 className="heading-hero floating-3d">HELARROW</h1>
          <p className="hero-tagline">Draw the line. Loose the arrow. Become the crow.</p>
          <p className="hero-description">
            A stylised ink-and-paper action-archery game — open fields, battles against masked
            Yakshas, shapeshifting into a crow, and co-op &amp; PvP multiplayer across fifteen
            breathtaking zones.
          </p>
          <div className="hero-actions">
            <a href="#platforms" className="btn btn-primary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              Play Now
            </a>
            <a href="#features" className="btn btn-secondary">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              Learn More
            </a>
          </div>
        </div>
        <div className="hero-scroll-indicator">
          <span>Scroll</span>
          <div className="arrow" />
        </div>
      </section>

      {/* ═══ GENRE BAR ═══ */}
      <section style={{ background: "var(--bg-section)", padding: "1.5rem 0", borderBottom: "1px solid var(--border-subtle)" }}>
        <div className="container" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "2rem", fontSize: "0.85rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
          <span>Third / First-Person</span>
          <span style={{ color: "var(--vermilion)" }}>•</span>
          <span>Action-Archery</span>
          <span style={{ color: "var(--vermilion)" }}>•</span>
          <span>Open-Zone Adventure</span>
          <span style={{ color: "var(--vermilion)" }}>•</span>
          <span>Co-op &amp; PvP</span>
          <span style={{ color: "var(--vermilion)" }}>•</span>
          <span>Ink Art Style</span>
        </div>
      </section>

      {/* ═══ INTRO / ABOUT ═══ */}
      <section className="section" style={{ background: "var(--bg-dark)" }}>
        <div className="container">
          <div ref={observeRef} className="animate-in" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3rem", alignItems: "center" }}>
            <div>
              <div className="ink-line" />
              <h2 className="heading-section" style={{ marginBottom: "1rem" }}>A World Sketched in Ink</h2>
              <p className="text-body" style={{ marginBottom: "1.5rem" }}>
                The world of Hela was drawn by the First Scribe. When the scribe&apos;s ink spilled, the
                Yakshas crawled out of the red stains and began painting the world crimson. You are a
                Sigil-Archer, one of the few who can still draw on reality.
              </p>
              <p className="text-body" style={{ marginBottom: "1.5rem" }}>
                Every arrow you loose redraws the world. The four inks — Bone, Crimson, Azure and Dream —
                change the landscape, your outfit, and the rules of the fight. The crow is your ink-familiar.
              </p>
              <p className="text-body">
                With fifteen heroes, eleven secret cities, mounted combat, stealth, parkour, and a twelve-act
                campaign, HELARROW is a hand-drawn open-world adventure unlike anything else.
              </p>
            </div>
            <div style={{ position: "relative", borderRadius: "16px", overflow: "hidden", border: "1px solid var(--border-subtle)" }}>
              <Image src="/screenshots/title-attract.jpg" alt="HELARROW Title Screen" width={640} height={360} style={{ width: "100%", height: "auto" }} />
              <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, transparent 60%, rgba(224,16,47,0.15))" }} />
            </div>
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ FEATURES ═══ */}
      <section className="section" id="features" style={{ background: "var(--bg-section)", position: "relative" }}>
        <div style={{ position: "absolute", inset: 0, opacity: 0.08, backgroundImage: "url(/images/features-bg.jpg)", backgroundSize: "cover", backgroundPosition: "center" }} />
        <div className="container" style={{ position: "relative", zIndex: 1 }}>
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">Features</h2>
            <p className="text-body">Everything that makes HELARROW a world you won&apos;t want to leave.</p>
          </div>
          <div ref={observeRef} className="features-grid animate-in">
            {FEATURES.map((f, i) => (
              <div
                className="feature-card card-3d"
                key={i}
                style={{ animationDelay: `${i * 0.05}s` }}
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
              >
                <div className="card-3d-glare" />
                <div className="feature-icon">{f.icon}</div>
                <h3 className="feature-title">{f.title}</h3>
                <p className="feature-text">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ GALLERY ═══ */}
      <section className="section" id="gallery">
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">Gallery</h2>
            <p className="text-body">Moments captured from across the Ink Wilds.</p>
          </div>
          <div ref={observeRef} className="gallery-grid animate-in">
            {paginatedScreenshots.map((s, i) => (
              <div className="gallery-item" key={i} onClick={() => setLightbox(s.src)}>
                <Image src={s.src} alt={s.alt} width={640} height={360} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <p className="gallery-caption">{s.alt}</p>
              </div>
            ))}
          </div>
          {galleryPage < totalPages && (
            <div style={{ textAlign: "center", marginTop: "2rem" }}>
              <button className="btn btn-secondary" onClick={() => setGalleryPage((p) => p + 1)}>
                Load More Screenshots
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Lightbox */}
      <div className={`lightbox${lightbox ? " active" : ""}`} onClick={() => setLightbox(null)}>
        <button className="lightbox-close" onClick={() => setLightbox(null)}>✕</button>
        {lightbox && <Image src={lightbox} alt="Screenshot" width={1280} height={720} style={{ maxWidth: "90vw", maxHeight: "85vh", objectFit: "contain" }} />}
      </div>

      <div className="section-divider" />

      {/* ═══ ZONES / WORLD MAP ═══ */}
      <section className="section" id="zones">
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">The Ink Wilds</h2>
            <p className="text-body">Fifteen vast zones, each with its own palette, landmarks, secret city and Zone Warden.</p>
          </div>

          <div ref={observeRef} className="animate-in map-image-wrapper" style={{ marginBottom: "3rem" }}>
            <Image src="/images/world-map.jpg" alt="HELARROW World Map" width={1280} height={720} style={{ width: "100%", height: "auto" }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
            {ZONES.map((z, i) => (
              <div key={i} className="feature-card" style={{ padding: "1.2rem 1.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.4rem" }}>
                  <h3 style={{ fontSize: "1rem", fontWeight: 700 }}>{z.name}</h3>
                  <span style={{ fontSize: "0.7rem", color: "var(--vermilion)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>⚔️ {z.warden}</span>
                </div>
                <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{z.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ PLATFORMS ═══ */}
      <section className="section" id="platforms" style={{ background: "var(--bg-section)" }}>
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">Play Now</h2>
            <p className="text-body">Available on your favourite platform. Pick your battlefield.</p>
          </div>
          <div ref={observeRef} className="stores-grid animate-in">
            {/* Steam */}
            <a
              href="#"
              className="btn-store card-3d"
              target="_blank"
              rel="noopener noreferrer"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <svg className="store-icon" viewBox="0 0 32 32" fill="currentColor">
                <path d="M16 0C7.16 0 0 7.16 0 16c0 7.56 5.24 13.88 12.28 15.56l5.08-7.24c.24.04.44.04.64.04 3.52 0 6.4-2.88 6.4-6.4 0-3.52-2.88-6.4-6.4-6.4-.28 0-.56.04-.84.08L12.28 7.2A8 8 0 0 1 16 0zM18 12.8c2.64 0 4.8 2.16 4.8 4.8s-2.16 4.8-4.8 4.8-4.8-2.16-4.8-4.8 2.16-4.8 4.8-4.8z"/>
              </svg>
              <div className="store-text">
                <div className="store-label">Available on</div>
                <div className="store-name">Steam</div>
              </div>
            </a>

            {/* Epic Games */}
            <a
              href="#"
              className="btn-store card-3d"
              target="_blank"
              rel="noopener noreferrer"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <svg className="store-icon" viewBox="0 0 32 32" fill="currentColor">
                <path d="M2 2v28h28V2H2zm6.4 4.8h3.2v12.8l-3.2 1.6V6.8zm4.8 0h3.2v11.2l-3.2 1.6V6.8zm4.8 0h3.2v9.6l-3.2 1.6V6.8zm4.8 0H26v8l-3.2 1.6V6.8z"/>
              </svg>
              <div className="store-text">
                <div className="store-label">Available on</div>
                <div className="store-name">Epic Games</div>
              </div>
            </a>

            {/* Xbox */}
            <a
              href="#"
              className="btn-store card-3d"
              target="_blank"
              rel="noopener noreferrer"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <svg className="store-icon" viewBox="0 0 32 32" fill="currentColor">
                <path d="M16 2C8.28 2 2 8.28 2 16s6.28 14 14 14 14-6.28 14-14S23.72 2 16 2zm-4.8 5.6c1.6-1.2 3.2-1.6 4.8-1.6s3.2.4 4.8 1.6c-1.2 1.2-3.6 3.6-4.8 6.4-1.2-2.8-3.6-5.2-4.8-6.4zM6 16c0-2.4.8-4.8 2.4-6.4 1.6 1.6 4.8 5.6 6 10.4-3.6 1.2-6.8.8-8.4-4zM16 28c-2 0-4-.4-5.6-1.2 2-1.6 5.2-4.4 5.6-5.2.4.8 3.6 3.6 5.6 5.2C20 27.6 18 28 16 28zm10-12c-1.6 4.8-4.8 5.2-8.4 4 1.2-4.8 4.4-8.8 6-10.4C25.2 11.2 26 13.6 26 16z"/>
              </svg>
              <div className="store-text">
                <div className="store-label">Available on</div>
                <div className="store-name">Xbox</div>
              </div>
            </a>

            {/* Android */}
            <a
              href="#"
              className="btn-store card-3d"
              target="_blank"
              rel="noopener noreferrer"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <svg className="store-icon" viewBox="0 0 32 32" fill="currentColor">
                <path d="M20.16 6.64l1.52-2.64c.16-.24.08-.56-.16-.72-.24-.16-.56-.08-.72.16l-1.56 2.68c-1.04-.44-2.16-.68-3.24-.68s-2.2.24-3.24.68L11.2 3.44c-.16-.24-.48-.32-.72-.16-.24.16-.32.48-.16.72l1.52 2.64C8.64 8.32 6.4 11.6 6.4 15.2h19.2c0-3.6-2.24-6.88-5.44-8.56zM12 12.4c-.56 0-1.04-.48-1.04-1.04 0-.56.48-1.04 1.04-1.04s1.04.48 1.04 1.04c0 .56-.48 1.04-1.04 1.04zm8 0c-.56 0-1.04-.48-1.04-1.04 0-.56.48-1.04 1.04-1.04s1.04.48 1.04 1.04c0 .56-.48 1.04-1.04 1.04zM6.4 16v9.6c0 .88.72 1.6 1.6 1.6h1.6v3.2c0 .88.72 1.6 1.6 1.6s1.6-.72 1.6-1.6v-3.2h3.2v3.2c0 .88.72 1.6 1.6 1.6s1.6-.72 1.6-1.6v-3.2H21c.88 0 1.6-.72 1.6-1.6V16H6.4zM4 16c-.88 0-1.6.72-1.6 1.6v6.4c0 .88.72 1.6 1.6 1.6s1.6-.72 1.6-1.6v-6.4c0-.88-.72-1.6-1.6-1.6zm24 0c-.88 0-1.6.72-1.6 1.6v6.4c0 .88.72 1.6 1.6 1.6s1.6-.72 1.6-1.6v-6.4c0-.88-.72-1.6-1.6-1.6z"/>
              </svg>
              <div className="store-text">
                <div className="store-label">Available on</div>
                <div className="store-name">Google Play</div>
              </div>
            </a>
          </div>

          <p style={{ textAlign: "center", marginTop: "1.5rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Coming to PC, Consoles, and Mobile platforms. Add to your wishlist today.
          </p>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ LANGUAGES ═══ */}
      <section className="section" id="languages">
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">19 Languages</h2>
            <p className="text-body">Fully localised — story, missions, achievements, lore codex and all UI.</p>
          </div>
          <div ref={observeRef} className="languages-grid animate-in">
            {LANGUAGES.map((lang, i) => (
              <span className="language-tag" key={i}>{lang}</span>
            ))}
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ SUPPORT SECTION ═══ */}
      <section className="section" id="support" style={{ background: "var(--bg-section)" }}>
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">Support &amp; Community</h2>
            <p className="text-body">Get help, report issues, or support the development of HELARROW.</p>
          </div>
          <div ref={observeRef} className="support-grid animate-in">
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">📧</div>
              <h3>Contact Support</h3>
              <p>For any technical issues, account help or general questions.</p>
              <a href="mailto:support@helao2.com" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                support@helao2.com
              </a>
            </div>
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">🐛</div>
              <h3>Report a Bug</h3>
              <p>Found a glitch in the ink? Help us squash it by reporting the issue.</p>
              <a href="mailto:support@helao2.com?subject=Bug Report" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                Report Bug
              </a>
            </div>
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">💡</div>
              <h3>Feature Requests</h3>
              <p>Have an idea for a new feature or improvement? We&apos;d love to hear it.</p>
              <a href="mailto:support@helao2.com?subject=Feature Request" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                Suggest Feature
              </a>
            </div>
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">☕</div>
              <h3>Buy Me a Coffee</h3>
              <p>Support our solo development journey with a virtual cup of Ceylon tea.</p>
              <a href="#" className="btn btn-primary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                Buy Me a Coffee
              </a>
            </div>
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">🎨</div>
              <h3>Patreon</h3>
              <p>Become a patron for exclusive behind-the-scenes updates and early access.</p>
              <a href="#" className="btn btn-primary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                Support on Patreon
              </a>
            </div>
            <div
              className="support-card card-3d"
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
            >
              <div className="card-3d-glare" />
              <div className="icon">💬</div>
              <h3>Suggestions</h3>
              <p>Share your ideas, feedback or anything else to help shape the game.</p>
              <a href="mailto:support@helao2.com?subject=Suggestion" className="btn btn-secondary" style={{ fontSize: "0.85rem", padding: "0.6rem 1.2rem" }}>
                Send Suggestion
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ CHANGELOG SECTION ═══ */}
      <section className="section changelog-section" id="changelog">
        <div className="container">
          <div className="section-header">
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section">Changelog &amp; Updates</h2>
            <p className="text-body">
              Chronicles of development — every zone, power, and patch loosed upon the canvas.
            </p>
          </div>

          <div ref={observeRef} className="changelog-timeline animate-in">
            {CHANGELOG.map((item, idx) => (
              <div className="changelog-item" key={idx}>
                <div className="changelog-node" />
                <div
                  className="changelog-card card-3d"
                  onMouseMove={handleCardMouseMove}
                  onMouseLeave={handleCardMouseLeave}
                >
                  <div className="card-3d-glare" />
                  <div className="changelog-header">
                    <div className="changelog-version">
                      <span className="changelog-badge">{item.version}</span>
                      <span className="changelog-title">{item.title}</span>
                    </div>
                    <span className="changelog-date">{item.date}</span>
                  </div>

                  <div className="changelog-tags">
                    {item.tags.map((tag, tIdx) => (
                      <span className="changelog-tag" key={tIdx}>
                        {tag}
                      </span>
                    ))}
                  </div>

                  <ul className="changelog-list">
                    {item.highlights.map((highlight, hIdx) => (
                      <li key={hIdx}>{highlight}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="section-divider" />

      {/* ═══ ABOUT / DEVELOPER ═══ */}
      <section className="section" id="developer">
        <div className="container">
          <div style={{ maxWidth: "700px", margin: "0 auto", textAlign: "center" }}>
            <Image src="/brand/helao2-light.webp" alt="HelaO2" width={160} height={48} style={{ margin: "0 auto 1.5rem" }} />
            <div className="ink-line ink-line-center" />
            <h2 className="heading-section" style={{ marginBottom: "1rem" }}>Fueled by HelaO2</h2>
            <p className="text-body" style={{ marginBottom: "1rem" }}>
              HELARROW is developed and published by <strong style={{ color: "var(--text-primary)" }}>HelaO2</strong>,
              a Sri Lankan registered solo game development company. Every line of code, every landmark,
              every piece of music — crafted by one person with a passion for ink, arrows and the stories
              of ancient worlds.
            </p>
            <p className="text-body">
              An epic hand-drawn action-archery journey crafted for Steam, Epic Games, Xbox, and Android.
            </p>
          </div>
        </div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="footer" id="footer">
        <div className="container">
          <div className="footer-inner">
            <div className="footer-brand">
              <Image
                src={mounted && theme === "light" ? "/brand/helao2.webp" : "/brand/helao2-light.webp"}
                alt="HelaO2"
                width={120}
                height={36}
                style={{ height: "auto" }}
              />
              <p>
                HELARROW — a stylised ink-and-paper action-archery game by HelaO2. A Sri Lankan
                registered solo game development company.
              </p>
              <div className="social-links">
                <a href="#" className="social-link" aria-label="Twitter">𝕏</a>
                <a href="#" className="social-link" aria-label="Discord">🎮</a>
                <a href="#" className="social-link" aria-label="YouTube">▶</a>
                <a href="#" className="social-link" aria-label="Instagram">📷</a>
              </div>
            </div>
            <div className="footer-column">
              <h4>Game</h4>
              <a href="#features">Features</a>
              <a href="#gallery">Gallery</a>
              <a href="#zones">World Map</a>
              <a href="#platforms">Platforms</a>
              <a href="#changelog">Changelog</a>
              <a href="#languages">Languages</a>
            </div>
            <div className="footer-column">
              <h4>Support</h4>
              <a href="mailto:support@helao2.com">Contact</a>
              <a href="mailto:support@helao2.com?subject=Bug Report">Report Bug</a>
              <a href="mailto:support@helao2.com?subject=Feature Request">Feature Request</a>
              <a href="mailto:support@helao2.com?subject=Suggestion">Suggestions</a>
            </div>
            <div className="footer-column">
              <h4>Company</h4>
              <a href="#developer">About HelaO2</a>
              <a href="#">Privacy Policy</a>
              <a href="#">Terms of Service</a>
              <a href="#">Press Kit</a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© 2026 HelaO2. All rights reserved. HELARROW™</span>
            <span>Made with 🏹 in Sri Lanka</span>
          </div>
        </div>
      </footer>
    </>
  );
}
