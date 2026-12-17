import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/navbar';
import Home from './components/Home';
import AboutMe from './components/AboutMe';
import Projects from './components/Projects';
import FeaturedWriting from './components/FeaturedWriting';
import ContactMe from './components/ContactMe';
import ChatBot from "./components/ChatBot";
import CursorTrail from "./components/CursorTrail";
import RouteWipe from "./components/RouteWipe";
import ArticlePage from './components/ArticlePage';
import ProjectPage from './components/ProjectPage';
import UCLAPage from './components/UCLAPage';
import UCSDPage from './components/UCSDPage';
import { SceneActiveContext } from "./components/SceneContext";

/** The home page reads as a deck of scenes rather than a scrolling page. */
const SECTIONS = [
  { id: "home", Panel: Home },
  { id: "about", Panel: AboutMe },
  { id: "projects", Panel: Projects },
  { id: "writing", Panel: FeaturedWriting },
  { id: "contact", Panel: ContactMe },
];

/* One scene's content. The panel element is memoized, so a scene change only
   re-renders the components that read SceneActiveContext (reveals, the hero
   grid, the games) in the two scenes that swap, not all five sections. */
const SceneContent = memo(function SceneContent({ active, children }) {
  return <SceneActiveContext.Provider value={active}>{children}</SceneActiveContext.Provider>;
});

/* Each scene change picks one of three camera moves at random (never the same
   one twice in a row). All of them keep the directional zoom; see index.css. */
const TRANSITIONS = ["depth", "aperture", "sweep"];
const pickTransition = (previous) => {
  const options = TRANSITIONS.filter((t) => t !== previous);
  return options[Math.floor(Math.random() * options.length)];
};

function Portfolio() {
  // Index, the transition used to reach it, the direction of travel, and a
  // counter that restarts the sweep line, all updated together.
  const [scene, setScene] = useState({ index: 0, transition: "depth", direction: "down", seq: 0 });
  const activeIndex = scene.index;
  const setActiveIndex = useCallback((index) => {
    setScene((s) =>
      s.index === index
        ? s
        : {
            index,
            transition: pickTransition(s.transition),
            direction: index > s.index ? "down" : "up",
            seq: s.seq + 1,
          }
    );
  }, []);
  // Set while a section jump is in flight, so the slots scrolling past on the
  // way do not each activate their scene.
  const jumping = useRef(false);
  // Neither depends on the active scene; keep them out of scene-change renders.
  const widgets = useMemo(() => (<><ChatBot /><CursorTrail /></>), []);
  // Created once, so SceneContent's memo holds across scene changes.
  const panels = useMemo(() => SECTIONS.map(({ id, Panel }) => <Panel key={id} />), []);

  const goToSection = useCallback((id) => {
    const index = SECTIONS.findIndex((section) => section.id === id);
    if (index < 0) return;

    jumping.current = true;
    setActiveIndex(index);

    // Jump the scroll cursor rather than sweeping through the deck. The
    // content never moves with the scroll, so nothing is lost by cutting
    // straight to the target, and the scenes in between never come up.
    document
      .getElementById(`${id}-slot`)
      ?.scrollIntoView({ behavior: "instant" });

    const panel = document.getElementById(id)?.querySelector(".stage__panel");
    if (panel) panel.scrollTop = 0;

    // IntersectionObserver reports the new position on the next frame or two.
    setTimeout(() => {
      jumping.current = false;
    }, 250);
  }, [setActiveIndex]);

  useEffect(() => {
    const target = sessionStorage.getItem("scrollTarget");
    if (!target) return;
    sessionStorage.removeItem("scrollTarget");
    const timer = setTimeout(() => goToSection(target), 150);
    return () => clearTimeout(timer);
  }, [goToSection]);

  // Scroll snapping is scoped to the home page: the long-form article and
  // case-study pages should scroll freely.
  useEffect(() => {
    document.documentElement.classList.add("snap-on");
    return () => document.documentElement.classList.remove("snap-on");
  }, []);

  // The scroll slots are invisible full-height placeholders that carry the
  // scroll length. Whichever one holds the middle of the viewport decides
  // which scene is showing, so the content swaps in place instead of sliding.
  // If this never runs, the deck simply stays on the first scene.
  useEffect(() => {
    const slots = Array.from(document.querySelectorAll(".deck__slot"));
    if (!slots.length || typeof IntersectionObserver === "undefined") return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || jumping.current) return;
          setActiveIndex(Number(entry.target.dataset.index));
        });
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 }
    );

    slots.forEach((slot) => io.observe(slot));
    return () => io.disconnect();
  }, [setActiveIndex]);

  return (
    <div
      className="page-home"
      style={{ background: "var(--bg-primary)", transition: "background 0.25s ease" }}
    >
      <Navbar activeSection={SECTIONS[activeIndex].id} onNavigate={goToSection} />
      {widgets}

      {/* Scroll length only. Nothing here is ever painted. */}
      <div className="deck" aria-hidden="true">
        {SECTIONS.map(({ id }, i) => (
          <div key={id} id={`${id}-slot`} className="deck__slot" data-index={i} />
        ))}
      </div>

      {/* The scenes. Stacked and fixed, so a change swaps content in place
          rather than moving the page. */}
      <div className="deck__view" data-t={scene.transition}>
        {scene.transition === "sweep" && scene.seq > 0 && (
          <span key={scene.seq} className={`deck__sweep deck__sweep--${scene.direction}`} aria-hidden="true" />
        )}
        {SECTIONS.map(({ id }, i) => {
          // Where a scene rests depends on which side of the current one it
          // sits, which is what makes the zoom directional: coming down from
          // a smaller scale reads as a push in, coming back up from a larger
          // scale reads as a pull out. No direction state needed.
          const relation =
            i === activeIndex ? "is-active" : i < activeIndex ? "is-above" : "is-below";

          return (
            <section
              key={id}
              id={id}
              className={`stage ${relation}`}
              inert={i !== activeIndex}
            >
              <div className="stage__panel">
                <SceneContent active={i === activeIndex}>{panels[i]}</SceneContent>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function App() {
  return (
    <>
      <RouteWipe />
      <Routes>
        <Route path="/" element={<Portfolio />} />
        <Route path="/article/:slug" element={<ArticlePage />} />
        <Route path="/project/:slug" element={<ProjectPage />} />
        <Route path="/education/ucla" element={<UCLAPage />} />
        <Route path="/education/ucsd" element={<UCSDPage />} />
      </Routes>
    </>
  );
}

export default App;
