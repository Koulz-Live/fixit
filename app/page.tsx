import { photoCredits, photos } from "../src/lib/photos";

const projects = [
  { href: "/kitchen", title: "Kitchens", line: "New units fitted, flat-packs assembled, repairs and touch-ups.", photo: photos.kitchenUnits },
  { href: "/suits", title: "Suits", line: "Made to measure by local tailors, with fittings tracked.", photo: photos.suit },
  { href: "/furniture", title: "Furniture repairs", line: "Upholstery, wood, built-ins and restoration.", photo: photos.sofa },
];

const steps = [
  { title: "Send photos and sizes", line: "A few photos and rough measurements are enough to start." },
  { title: "See a mockup and a rough price", line: "An image-generation model shows the finish in your room, with a price range." },
  { title: "Compare local quotes", line: "Installers and tailors quote on the same clear brief." },
  { title: "Accept and track the job", line: "Every step, photo and payment stays in one place." },
];

function Img({ photo, className, eager }: { photo: (typeof photos)[keyof typeof photos]; className?: string; eager?: boolean }) {
  return <img className={className} src={photo.src} alt={photo.alt} loading={eager ? "eager" : "lazy"} decoding="async" />;
}

export default function Home() {
  return <main className="fx-home" id="top">
    <div className="fx-utility"><span>Kitchen installation, suits and furniture repairs across South Africa</span><a href="/login">Sign in</a></div>
    <header className="fx-header">
      <div className="fx-header-row">
        <a className="fx-wordmark" href="#top" aria-label="Fixit home">FIXIT</a>
        <nav className="fx-nav" aria-label="Main"><a href="/kitchen">Kitchens</a><a href="/suits">Suits</a><a href="/furniture">Furniture repairs</a><a href="#makers">For installers</a></nav>
        <div className="fx-header-actions"><a className="fx-link" href="/login">Sign in</a><a className="fx-btn fx-btn-dark" href="/login?mode=signup">Get started</a></div>
      </div>
      <ul className="fx-trust" aria-label="Why Fixit"><li>Mockup and rough price before quotes</li><li>Compare local quotes side by side</li><li>Every job tracked step by step</li></ul>
    </header>

    <section className="fx-hero">
      <div className="fx-hero-copy">
        <span className="fx-eyebrow">Kitchens · Installation · Repairs</span>
        <h1>Your kitchen,<br />fitted properly.</h1>
        <p>Send a few photos of your room. See your new kitchen and a rough price, then choose from local installers who quote on the same clear brief.</p>
        <div className="fx-actions"><a className="fx-btn fx-btn-dark" href="/kitchen">Start a kitchen request <span aria-hidden="true">→</span></a><a className="fx-btn fx-btn-line" href="/suits">Order a suit</a></div>
      </div>
      <div className="fx-hero-media"><Img photo={photos.kitchenDark} eager /></div>
    </section>

    <section className="fx-section" aria-labelledby="fx-projects">
      <div className="fx-section-head"><h2 id="fx-projects">Start a project</h2><p>Pick what you need. Each one starts with photos and ends with the work done.</p></div>
      <div className="fx-cards">{projects.map((item) => <a key={item.href} className="fx-card" href={item.href}>
        <div className="fx-card-media"><Img photo={item.photo} /></div>
        <div className="fx-card-body"><b>{item.title}</b><small>{item.line}</small><em>Start <span aria-hidden="true">→</span></em></div>
      </a>)}</div>
    </section>

    <section className="fx-section fx-sand" aria-labelledby="fx-how">
      <div className="fx-section-head"><h2 id="fx-how">How Fixit works</h2><p>Clear from the first photo to the final fitting.</p></div>
      <ol className="fx-steps">{steps.map((step, i) => <li key={step.title}><span>{i + 1}</span><b>{step.title}</b><small>{step.line}</small></li>)}</ol>
    </section>

    <section className="fx-band" id="makers" aria-labelledby="fx-makers">
      <div className="fx-band-media"><Img photo={photos.carpenter} /></div>
      <div className="fx-band-copy">
        <span className="fx-eyebrow">For installers and tailors</span>
        <h2 id="fx-makers">Quote on clear briefs. Build your track record.</h2>
        <p>Every request arrives with photos, sizes and a model-drafted work card, so you can price it properly. Each finished job adds to a record your clients and lenders can trust.</p>
        <a className="fx-btn fx-btn-light" href="/login?mode=signup&amp;role=artisan">Join as an installer <span aria-hidden="true">→</span></a>
      </div>
    </section>

    <footer className="fx-footer">
      <div className="fx-footer-row">
        <a className="fx-wordmark" href="#top">FIXIT</a>
        <nav aria-label="Footer"><a href="/kitchen">Kitchens</a><a href="/suits">Suits</a><a href="/furniture">Furniture repairs</a><a href="/marketplace">Marketplace</a><a href="/login">Sign in</a><a href="/privacy">Privacy</a><a href="/data-deletion">Delete your data</a></nav>
      </div>
      <p className="fx-credits">Photos: {photoCredits.map((photo, i) => <span key={photo.page}>{i ? ", " : ""}<a href={photo.page} rel="noopener noreferrer" target="_blank">{photo.credit}</a> ({photo.source})</span>)}.</p>
      <small>© 2026 Fixit · South Africa</small>
    </footer>
  </main>;
}
