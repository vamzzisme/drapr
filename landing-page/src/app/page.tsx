import Image from "next/image";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col justify-between items-center selection:bg-[var(--accent)] selection:text-white">
      {/* Navigation */}
      <nav className="w-full max-w-5xl mx-auto px-6 py-6 flex justify-between items-center z-10">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--text-primary)]">
            <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
            <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
            <line x1="6" y1="6" x2="6.01" y2="6" />
            <line x1="6" y1="18" x2="6.01" y2="18" />
          </svg>
          <span className="font-semibold text-[var(--text-primary)] tracking-tight">DClutter</span>
        </div>
        <div className="flex gap-4">
          <a href="#features" className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">Features</a>
          <a href="#download" className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">Download</a>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-grow flex flex-col items-center justify-center w-full px-6 py-24 text-center z-10 relative">
        <div className="absolute inset-0 -z-10 flex items-center justify-center pointer-events-none opacity-40 dark:opacity-20 blur-3xl">
           <div className="w-96 h-96 bg-[var(--accent)] rounded-full mix-blend-multiply filter opacity-20 animate-blob"></div>
        </div>

        <h1 className="text-5xl md:text-7xl font-bold tracking-tighter mb-6 bg-clip-text text-transparent bg-gradient-to-b from-[var(--text-primary)] to-[var(--text-secondary)]">
          Reclaim your Mac.
        </h1>
        <p className="text-lg md:text-xl text-[var(--text-muted)] max-w-2xl mb-12 font-medium">
          A premium, blazing-fast macOS storage visualizer and system doctor. Find hidden cache, unused dependencies, and forgotten installers in seconds.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 items-center">
          <a 
            href="/DClutter-2.1.7-arm64.dmg" 
            className="group relative inline-flex items-center justify-center px-8 py-3.5 text-base font-semibold text-white bg-[var(--accent)] rounded-full overflow-hidden transition-all hover:scale-[0.98] hover:bg-[var(--accent-hover)] shadow-lg shadow-[var(--accent)]/20"
          >
            <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download for macOS
          </a>
          <span className="text-xs text-[var(--text-muted)] font-mono">Apple Silicon (M1/M2/M3)</span>
        </div>
      </main>

      {/* Features Showcase */}
      <section id="features" className="w-full max-w-6xl mx-auto px-6 py-24 grid grid-cols-1 md:grid-cols-3 gap-8">
        {[
          { title: "Deep Clean", desc: "Instantly locate abandoned node_modules, rogue derived data, and duplicate files taking up precious space." },
          { title: "Native Feel", desc: "Built for macOS. Frameless transparent windows, Apple-native typography, and Trash integration." },
          { title: "Vibe Coder Speed", desc: "No complex onboarding or bloated settings. Open the app, hit scan, and optimize your system in one click." }
        ].map((feat, i) => (
          <div key={i} className="p-8 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--border-hover)] transition-all hover:bg-[var(--bg-card-hover)] group">
            <h3 className="text-xl font-bold mb-3 text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">{feat.title}</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">{feat.desc}</p>
          </div>
        ))}
      </section>

      {/* VXMZ Signature Footer */}
      <footer className="w-full py-12 flex flex-col items-center justify-center border-t border-[var(--border-color)]">
        <div className="vxmz-footer flex flex-col items-center gap-2 cursor-default">
          <span className="vxmz-text font-bold">A @VXMZ PRODUCT</span>
          <span className="vxmz-version font-mono">DCLUTTER v2.1.7</span>
        </div>
      </footer>
    </div>
  );
}
