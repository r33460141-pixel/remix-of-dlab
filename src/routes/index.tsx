import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nightshift — Game Launcher" },
      { name: "description", content: "A clean web game launcher with tab disguises, popup cloaking and a panic key." },
      { property: "og:title", content: "Nightshift — Game Launcher" },
      { property: "og:description", content: "A clean web game launcher with tab disguises, popup cloaking and a panic key." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const fav = (d: string) => `https://www.google.com/s2/favicons?domain=${d}&sz=64`;

const CLOAKS = [
  { id: "none", label: "None", title: "Nightshift — Game Launcher", icon: "/favicon.ico" },
  { id: "classroom", label: "Google Classroom", title: "Home", icon: fav("classroom.google.com") },
  { id: "drive", label: "Google Drive", title: "My Drive - Google Drive", icon: fav("drive.google.com") },
  { id: "docs", label: "Google Docs", title: "Untitled document - Google Docs", icon: fav("docs.google.com") },
  { id: "canvas", label: "Canvas", title: "Dashboard", icon: fav("instructure.com") },
  { id: "khan", label: "Khan Academy", title: "Dashboard | Khan Academy", icon: fav("khanacademy.org") },
];

const GAMES = [
  { name: "2048", url: "https://play2048.co/", tag: "Puzzle" },
  { name: "Slither.io", url: "https://slither.io/", tag: "Arcade" },
  { name: "Krunker", url: "https://krunker.io/", tag: "Shooter" },
  { name: "Shell Shockers", url: "https://shellshock.io/", tag: "Shooter" },
  { name: "Wordle", url: "https://www.nytimes.com/games/wordle/index.html", tag: "Word" },
  { name: "Chess", url: "https://www.chess.com/play/computer", tag: "Strategy" },
  { name: "Tetris", url: "https://tetris.com/play-tetris", tag: "Puzzle" },
  { name: "Geoguessr", url: "https://www.geoguessr.com/", tag: "Explore" },
  { name: "Paper.io 2", url: "https://paper-io.com/", tag: "Arcade" },
  { name: "Little Alchemy 2", url: "https://littlealchemy2.com/", tag: "Puzzle" },
  { name: "Agar.io", url: "https://agar.io/", tag: "Arcade" },
  { name: "Skribbl.io", url: "https://skribbl.io/", tag: "Party" },
];

type Settings = { cloak: string; panicKey: string; panicUrl: string };
const DEFAULTS: Settings = { cloak: "none", panicKey: "`", panicUrl: "https://www.khanacademy.org/" };

function applyCloak(id: string) {
  const c = CLOAKS.find((x) => x.id === id) ?? CLOAKS[0]!;
  document.title = c.title;
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
  if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
  link.removeAttribute("type");
  link.href = c.icon;
}

function openBlank(url: string) {
  const w = window.open("about:blank", "_blank");
  if (!w) { alert("Popup blocked — allow popups for this site."); return; }
  w.document.title = "Home";
  const d = w.document;
  d.body.style.margin = "0";
  const f = d.createElement("iframe");
  f.src = url;
  f.style.cssText = "border:0;width:100vw;height:100vh;display:block";
  f.allow = "fullscreen; autoplay; gamepad";
  d.body.appendChild(f);
}

function Index() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [q, setQ] = useState("");
  const [listening, setListening] = useState(false);
  const frameWrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { const raw = localStorage.getItem("ns-settings"); if (raw) setS({ ...DEFAULTS, ...JSON.parse(raw) }); } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem("ns-settings", JSON.stringify(s));
    applyCloak(s.cloak);
  }, [s, loaded]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (listening) { e.preventDefault(); setS((p) => ({ ...p, panicKey: e.key })); setListening(false); return; }
      if (e.key === s.panicKey) window.location.replace(s.panicUrl);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [s, listening]);

  const normalize = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);
  const games = GAMES.filter((g) => g.name.toLowerCase().includes(q.toLowerCase()));

  if (playing) {
    return (
      <div className="flex h-screen flex-col bg-background">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <button className="btn" onClick={() => setPlaying(null)}>← Back</button>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{playing}</span>
          <button className="btn" onClick={() => frameWrap.current?.requestFullscreen()}>Fullscreen</button>
          <button className="btn" onClick={() => openBlank(playing)}>Open in about:blank</button>
        </div>
        <div ref={frameWrap} className="flex-1 bg-card">
          <iframe title="game" src={playing} className="h-full w-full border-0" allow="fullscreen; autoplay; gamepad" allowFullScreen />
        </div>
        <p className="px-4 py-1 text-xs text-muted-foreground">Blank screen? Some sites refuse to be embedded — try “Open in about:blank” or a different link.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto max-w-6xl px-6 pt-12 pb-8">
        <p className="text-xs uppercase tracking-[0.3em] text-primary">Nightshift</p>
        <h1 className="mt-2 font-display text-5xl font-bold">Play quietly.</h1>
        <p className="mt-2 text-muted-foreground">Press <kbd className="kbd">{s.panicKey === " " ? "Space" : s.panicKey}</kbd> anytime to jump to your safe site.</p>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 pb-16 lg:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <input className="field flex-1" placeholder="Search games" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {games.map((g) => (
              <div key={g.name} className="group rounded-xl border border-border bg-card p-4 transition hover:border-primary">
                <div className="flex items-center gap-3">
                  <img src={fav(new URL(g.url).hostname)} alt="" className="h-8 w-8 shrink-0 rounded" loading="lazy" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{g.name}</p>
                    <p className="text-xs text-muted-foreground">{g.tag}</p>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button className="btn btn-primary flex-1" onClick={() => setPlaying(g.url)}>Play</button>
                  <button className="btn" title="Open in about:blank" onClick={() => openBlank(g.url)}>↗</button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">Custom URL</h2>
            <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (custom) setPlaying(normalize(custom)); }}>
              <input className="field flex-1" placeholder="example.com/game" value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button className="btn btn-primary" type="submit">Launch</button>
              <button className="btn" type="button" onClick={() => custom && openBlank(normalize(custom))}>about:blank</button>
            </form>
          </div>
        </section>

        <aside className="space-y-6">
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">Tab disguise</h2>
            <div className="mt-3 grid gap-2">
              {CLOAKS.map((c) => (
                <button key={c.id} onClick={() => setS({ ...s, cloak: c.id })}
                  className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm ${s.cloak === c.id ? "border-primary bg-accent" : "border-border"}`}>
                  <img src={c.icon} alt="" className="h-4 w-4 shrink-0" />
                  <span className="truncate">{c.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="font-semibold">Panic key</h2>
            <button className="btn mt-3 w-full" onClick={() => setListening(true)}>
              {listening ? "Press any key…" : <>Key: <kbd className="kbd">{s.panicKey === " " ? "Space" : s.panicKey}</kbd> (change)</>}
            </button>
            <label className="mt-3 block text-xs text-muted-foreground" htmlFor="panic-url">Safe site</label>
            <input id="panic-url" className="field mt-1 w-full" value={s.panicUrl} onChange={(e) => setS({ ...s, panicUrl: e.target.value })} />
          </div>
          <button className="btn w-full" onClick={() => openBlank(window.location.href)}>Relaunch this launcher in about:blank</button>
        </aside>
      </main>
    </div>
  );
}
