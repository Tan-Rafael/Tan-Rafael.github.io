import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Console } from './components/Console';
import { Controls } from './components/Controls';
import { Hud } from './components/Hud';
import { PrintCv } from './components/PrintCv';
import { ProjectDialog } from './components/ProjectDialog';
import { SceneCanvas, type SceneStatus } from './components/SceneCanvas';
import { Arcade } from './components/sections/Arcade';
import { About, Contact, Hero, Journey, Roadmap, Skills } from './components/sections/basic';
import { Github } from './components/sections/Github';
import { Projects } from './components/sections/Projects';
import { siteConfig } from './config/site';
import { profile } from './data/profile';
import { manualProjects, sampleProjects } from './data/projects';
import { roadmap } from './data/roadmap';
import { SECTION_IDS } from './data/sections';
import type { Project, SectionId } from './data/types';
import { useFx } from './fx/useFx';
import { t, type Key } from './i18n';
import { listCommands, type Action } from './lib/commands';
import { formatHash, parseHash } from './lib/hash';
import { buildProjects, findProject, projectSlug, toSceneActivity } from './lib/projects';
import { createTracker, scrollTargetFor, type Tracker } from './lib/progress';
import type { SceneApi, SceneData } from './scene';
import { AppContext, type AppApi, type ArcadeTab } from './state/app';
import { SettingsProvider, useSettings } from './state/settings';
import { useGithub } from './state/useGithub';

interface GoOptions {
  /** Keluar dari mode intip supaya konten terlihat. */
  exitPeek?: boolean;
  /** Lompat tanpa animasi (tautan dalam saat dimuat, atau gerak dimatikan). */
  instant?: boolean;
  /** Bagian setelah garis miring pada hash, mis. slug proyek atau tab arcade. */
  sub?: string | null;
  /** Jangan ubah hash alamat. */
  keepHash?: boolean;
}

const isTab = (v: string | null): v is ArcadeTab => v === 'snake' || v === 'python';

function Shell() {
  const { tr, lang, motion, peek, setPeek, set } = useSettings();
  const gh = useGithub();
  const [arcadeTab, setArcadeTab] = useState<ArcadeTab>('snake');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [dialogProject, setDialogProject] = useState<Project | null>(null);
  const [active, setActive] = useState(0);
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>('loading');
  // Fitur yang bergantung pada adegan (mode intip, reset kamera) tidak berarti bila adegan gagal atau hilang.
  const sceneOk = sceneStatus === 'loading' || sceneStatus === 'ready';
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [toast, setToast] = useState('');

  const sceneRef = useRef<SceneApi | null>(null);
  const tracker = useRef<Tracker | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const holoRef = useRef<HTMLCanvasElement>(null);
  const laserRef = useRef<HTMLCanvasElement>(null);
  const toastTimer = useRef(0);
  const deepLink = useRef(false);
  const pendingProject = useRef<string | null>(null);
  const dialogOpen = useRef(false);
  dialogOpen.current = dialogProject !== null || consoleOpen;

  /* ---------- data ---------- */
  const projects = useMemo(
    () =>
      buildProjects({
        repos: gh.state.data?.repos ?? null,
        pinnedNames: siteConfig.pinnedRepos,
        hiddenNames: siteConfig.hiddenRepos,
        manual: manualProjects,
        samples: sampleProjects,
        showSamples: siteConfig.showSamples,
      }),
    [gh.state.data],
  );
  const roadmapStatuses = useMemo(() => roadmap.filter((r) => !r.sample || siteConfig.showSamples).map((r) => r.status), []);
  const captions = useMemo(() => SECTION_IDS.map((id) => t(lang, `holo.${id}` as Key)), [lang]);
  const coreLabel = t(lang, 'about.fact.goalValue');
  const sceneData = useMemo<SceneData>(
    () => ({
      cassettes: projects.slice(0, 4).map((p) => ({ id: projectSlug(p), title: p.title, sub: p.language ?? '' })),
      activity: toSceneActivity(gh.state.data?.activity ?? null),
      roadmap: roadmapStatuses,
      captions,
      coreLabel,
      language: profile.primaryLanguage,
    }),
    [projects, gh.state.data, roadmapStatuses, captions, coreLabel],
  );

  /* ---------- pelacak scroll ---------- */
  const sectionEls = useCallback(
    (): HTMLElement[] => Array.from(mainRef.current?.children ?? []).filter((e): e is HTMLElement => e instanceof HTMLElement && e.dataset.k !== undefined),
    [],
  );
  useLayoutEffect(() => {
    const trk = createTracker(sectionEls);
    tracker.current = trk;
    return () => {
      trk.dispose();
      tracker.current = null;
    };
  }, [sectionEls]);
  const getProgress = useCallback(() => tracker.current?.get() ?? 0, []);

  /* ---------- hash ---------- */
  const onSection = useCallback((k: number) => {
    setActive(k);
    if (dialogOpen.current || deepLink.current) return;
    try {
      history.replaceState(null, '', k === 0 ? `${location.pathname}${location.search}` : formatHash(SECTION_IDS[k] as SectionId));
    } catch {
      /* konteks tanpa History API: abaikan */
    }
  }, []);
  useFx({ holo: holoRef, laser: laserRef, tracker, sceneRef, captions, onSection });

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3800);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const goTo = useCallback(
    (id: SectionId, o: GoOptions = {}) => {
      const k = SECTION_IDS.indexOf(id);
      tracker.current?.refresh(); // ukur ulang: tinggi seksi bisa berubah sejak pengukuran terakhir (data GitHub, font)
      const box = tracker.current?.boxes()[k];
      if (!box) return;
      window.scrollTo({ top: scrollTargetFor(box, window.innerHeight), behavior: motion && !o.instant ? 'smooth' : 'auto' });
      if (!o.keepHash) {
        try {
          history.replaceState(null, '', formatHash(id, o.sub));
        } catch {
          /* abaikan */
        }
      }
      if (o.exitPeek) setPeek(false);
      sectionEls()[k]?.focus({ preventScroll: true });
    },
    [motion, setPeek, sectionEls],
  );
  const goToRef = useRef(goTo);
  goToRef.current = goTo;

  const openProject = useCallback((p: Project) => {
    setDialogProject(p);
    try {
      history.replaceState(null, '', formatHash('projects', projectSlug(p)));
    } catch {
      /* abaikan */
    }
  }, []);
  const closeProject = useCallback(() => {
    setDialogProject(null);
    if (parseHash(location.hash)?.section === 'projects') {
      try {
        history.replaceState(null, '', formatHash('projects'));
      } catch {
        /* abaikan */
      }
    }
  }, []);

  const applyHash = useCallback((hash: string, instant: boolean) => {
    const target = parseHash(hash);
    if (!target) return;
    if (target.section === 'arcade' && isTab(target.sub)) setArcadeTab(target.sub);
    pendingProject.current = target.section === 'projects' ? target.sub : null;
    goToRef.current(target.section, { instant, keepHash: true });
  }, []);

  // buka dialog proyek dari tautan dalam begitu datanya tersedia
  useEffect(() => {
    const key = pendingProject.current;
    if (!key) return;
    const p = findProject(projects, key);
    if (p) {
      pendingProject.current = null;
      setDialogProject(p);
    } else if (gh.state.status !== 'loading' && gh.state.status !== 'idle') {
      pendingProject.current = null;
    }
  }, [projects, gh.state.status]);

  // tautan dalam saat dimuat: lompat langsung, dan koreksi bila tata letak bergeser (font, data GitHub)
  useEffect(() => {
    if (!parseHash(location.hash)) return;
    deepLink.current = true;
    applyHash(location.hash, true);
    const stop = () => {
      deepLink.current = false;
    };
    const timer = window.setTimeout(stop, 5000);
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    events.forEach((n) => window.addEventListener(n, stop, { passive: true, once: true }));
    const ro = typeof ResizeObserver === 'function' && mainRef.current ? new ResizeObserver(() => deepLink.current && applyHash(location.hash, true)) : null;
    if (ro && mainRef.current) ro.observe(mainRef.current);
    return () => {
      window.clearTimeout(timer);
      events.forEach((n) => window.removeEventListener(n, stop));
      ro?.disconnect();
    };
  }, [applyHash]);

  useEffect(() => {
    const on = (e: HashChangeEvent) => {
      // Pakai alamat saat perubahan terjadi, bukan location.hash. Event ini dikirim sebagai task terpisah,
      // dan penanda seksi aktif bisa sudah menulis ulang hash sebelum pengendali ini berjalan (perangkat lambat).
      let next = location.hash;
      try {
        next = new URL(e.newURL).hash;
      } catch {
        /* pakai location.hash */
      }
      applyHash(next, false);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [applyHash]);

  /* ---------- cetak ---------- */
  useEffect(() => {
    let prev = document.title;
    const before = () => {
      prev = document.title;
      document.title = `${profile.name} - ${t(lang, 'cv.title')}`;
    };
    const after = () => {
      document.title = prev;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [lang]);
  const printCv = useCallback(() => window.print(), []);

  /* ---------- perintah ---------- */
  const perform = useCallback(
    (a: Action) => {
      switch (a.type) {
        case 'go':
          goTo(a.section, { exitPeek: true });
          break;
        case 'theme':
          set('theme', a.value);
          break;
        case 'lang':
          set('lang', a.value);
          break;
        case 'motion':
          set('motion', a.value);
          break;
        case 'peek':
          if (sceneOk) setPeek(!peek);
          else flash(tr('scene.noWebgl'));
          break;
        case 'reset':
          if (sceneOk) sceneRef.current?.resetView();
          else flash(tr('scene.noWebgl'));
          break;
        case 'print':
          printCv();
          break;
        case 'snake':
        case 'python':
          setArcadeTab(a.type);
          goTo('arcade', { exitPeek: true, sub: a.type });
          break;
        case 'github':
          window.open(siteConfig.githubUrl, '_blank', 'noopener,noreferrer');
          break;
        case 'open': {
          const p = findProject(projects, a.project);
          if (p) {
            goTo('projects', { exitPeek: true, keepHash: true });
            openProject(p);
          } else {
            flash(tr('console.projectMissing', { name: a.project }));
          }
          break;
        }
        case 'help':
          break;
      }
    },
    [goTo, set, setPeek, peek, sceneOk, printCv, projects, openProject, flash, tr],
  );
  const commandItems = useMemo(() => listCommands(lang, projects), [lang, projects]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setConsoleOpen((v) => !v);
      } else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
        setPeek(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPeek]);

  useEffect(() => {
    const el = document.documentElement;
    el.dataset.peek = peek ? 'on' : 'off';
    el.dataset.scene = sceneStatus;
  }, [peek, sceneStatus]);

  // Bila adegan hilang saat mode intip aktif, kembalikan konten agar halaman tidak kosong.
  useEffect(() => {
    if (!sceneOk && peek) setPeek(false);
  }, [sceneOk, peek, setPeek]);

  const onPick = useCallback(
    (id: string) => {
      const p = findProject(projects, id);
      if (p) openProject(p);
    },
    [projects, openProject],
  );

  const api = useMemo<AppApi>(
    () => ({
      projects,
      gh,
      openProject,
      arcadeTab,
      setArcadeTab,
      openConsole: () => setConsoleOpen(true),
      goTo: (id) => goTo(id),
      print: printCv,
      showSamples: siteConfig.showSamples,
    }),
    [projects, gh, openProject, arcadeTab, goTo, printCv],
  );

  const notice = (sceneStatus === 'nowebgl' || sceneStatus === 'lost') && !noticeDismissed ? tr(sceneStatus === 'lost' ? 'scene.lost' : 'scene.noWebgl') : '';

  return (
    <AppContext.Provider value={api}>
      <a className="skip" href="#content">
        {tr('meta.skip')}
      </a>
      <div className="layers" aria-hidden="true">
        <SceneCanvas getProgress={getProgress} sceneRef={sceneRef} data={sceneData} onPick={onPick} onStatus={setSceneStatus} />
        <canvas ref={holoRef} className="fx fx--holo" />
      </div>
      <main id="content" ref={mainRef} tabIndex={-1}>
        <Hero />
        <About />
        <Skills />
        <Projects />
        <Github />
        <Roadmap />
        <Arcade />
        <Journey />
        <Contact />
      </main>
      <canvas ref={laserRef} className="fx fx--laser" aria-hidden="true" />
      <Hud active={active} goTo={(id) => goTo(id)} />
      <Controls sceneRef={sceneRef} sceneOk={sceneOk} onConsole={() => setConsoleOpen(true)} onPrint={printCv} />
      {sceneStatus === 'loading' && (
        <p className="loading" role="status">
          {tr('scene.loading')}
        </p>
      )}
      {peek && (
        <button type="button" className="peekexit" onClick={() => setPeek(false)} data-testid="peek-exit">
          {tr('controls.peekExit')}
        </button>
      )}
      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button type="button" className="link" onClick={() => setNoticeDismissed(true)}>
            {tr('dialog.close')}
          </button>
        </div>
      )}
      <p className={`toast${toast ? ' is-on' : ''}`} role="status" aria-live="polite">
        {toast}
      </p>
      <Console open={consoleOpen} onClose={() => setConsoleOpen(false)} items={commandItems} onRun={perform} />
      <ProjectDialog project={dialogProject} onClose={closeProject} />
      <PrintCv projects={projects} />
    </AppContext.Provider>
  );
}

export function App() {
  return (
    <SettingsProvider>
      <Shell />
    </SettingsProvider>
  );
}
