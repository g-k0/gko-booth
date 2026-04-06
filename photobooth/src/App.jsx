import React, { useState, useRef, useEffect, useCallback } from 'react';
import Webcam from 'react-webcam';

/* ═══════════════════════════════════════════════════════
   FILTERS
═══════════════════════════════════════════════════════ */
const FILTERS = [
  { id:'normal', label:'Natural', css:'none',                                           icon:'○' },
  { id:'noir',   label:'Noir',    css:'grayscale(100%) contrast(115%)',                 icon:'◐' },
  { id:'sepia',  label:'Vintage', css:'sepia(80%) contrast(105%)',                      icon:'◑' },
  { id:'vivid',  label:'Vivid',   css:'saturate(180%) contrast(110%) brightness(105%)', icon:'◉' },
  { id:'dreamy', label:'Dreamy',  css:'brightness(115%) saturate(80%)',                 icon:'◎' },
  { id:'cold',   label:'Arctic',  css:'hue-rotate(190deg) saturate(120%)',              icon:'◈' },
  { id:'golden', label:'Golden',  css:'sepia(40%) saturate(150%) brightness(108%)',     icon:'◆' },
];

/* ═══════════════════════════════════════════════════════
   HAND SKELETON CONNECTIONS
═══════════════════════════════════════════════════════ */
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],
  [0,5],[5,6],[6,7],[7,8],
  [0,9],[9,10],[10,11],[11,12],
  [0,13],[13,14],[14,15],[15,16],
  [0,17],[17,18],[18,19],[19,20],
  [5,9],[9,13],[13,17],
];
const TIPS = [4,8,12,16,20];

/* ═══════════════════════════════════════════════════════
   GESTURE CLASSIFIER
   Gestures:
   - thumbs_up   → thumb extended, all fingers folded
   - peace_right → index + middle up, rest folded (→ swipe right in UI)
   - peace_left  → same shape but mirrored hand (→ swipe left)
   - palm        → all 4 fingers extended
═══════════════════════════════════════════════════════ */
function classifyHand(lm, handedness) {
  const wrist  = lm[0];
  const midMcp = lm[9];
  const axX = midMcp.x - wrist.x;
  const axY = midMcp.y - wrist.y;
  const axLen = Math.hypot(axX, axY) || 0.001;
  const proj  = p => ((p.x - wrist.x)*axX + (p.y - wrist.y)*axY) / axLen;
  
  // Lower threshold for better detection
  const T = 0.028;

  const ext = [
    proj(lm[4])  > proj(lm[3])  + T,
    proj(lm[8])  > proj(lm[6])  + T,
    proj(lm[12]) > proj(lm[10]) + T,
    proj(lm[16]) > proj(lm[14]) + T,
    proj(lm[20]) > proj(lm[18]) + T,
  ];
  const fold = [
    proj(lm[4])  < proj(lm[2])  + T,
    proj(lm[8])  < proj(lm[5])  + T,
    proj(lm[12]) < proj(lm[9])  + T,
    proj(lm[16]) < proj(lm[13]) + T,
    proj(lm[20]) < proj(lm[17]) + T,
  ];

  const [tExt,iExt,mExt,rExt,pExt]   = ext;
  const [tFold,iFold,mFold,rFold,pFold] = fold;

  // Thumbs up - thumb extended, all 4 fingers folded
  if (tExt && iFold && mFold && rFold && pFold) {
    return 'thumbs_up';
  }

  // Peace sign (index + middle extended, ring + pinky folded)
  // Right hand peace → swipe right; Left hand peace → swipe left
  if (iExt && mExt && rFold && pFold) {
    return handedness === 'Right' ? 'peace_left' : 'peace_right';
  }

  // Open palm - all fingers extended
  if (iExt && mExt && rExt && pExt) return 'palm';

  return '';
}

/* ═══════════════════════════════════════════════════════
   TOUCH DISTANCE HELPER
═══════════════════════════════════════════════════════ */
function ptDist(a, b) {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/* ═══════════════════════════════════════════════════════
   GLOBAL CSS
═══════════════════════════════════════════════════════ */
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;700;800&family=DM+Sans:wght@300;400;500;600&display=swap');
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  :root{
    --gold:#f5c842;--gold2:#e8601a;
    --surface:rgba(255,255,255,0.045);--border:rgba(255,255,255,0.09);
    --text:#f0ede8;--muted:#6e6a65;--bg:#0d0c0b;
  }
  html,body,#root{height:100%;background:var(--bg);color:var(--text);font-family:'DM Sans',sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden}
  ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#2a2a2a;border-radius:99px}
  input[type=range]{-webkit-appearance:none;height:3px;border-radius:99px;background:rgba(255,255,255,.12);outline:none}
  input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:var(--gold);cursor:pointer;box-shadow:0 0 6px rgba(245,200,66,.5)}

  @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  @keyframes flashBurst{0%{opacity:0}8%{opacity:1}100%{opacity:0}}
  @keyframes pulseRing{0%{transform:scale(1);opacity:.5}100%{transform:scale(1.7);opacity:0}}
  @keyframes ticker{0%{transform:scale(1.25);opacity:0}15%{transform:scale(1);opacity:1}85%{transform:scale(1);opacity:1}100%{transform:scale(.8);opacity:0}}
  @keyframes slideIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
  @keyframes zoomPop{from{opacity:0;transform:scale(.82)}to{opacity:1;transform:scale(1)}}
  @keyframes gesturePop{0%,100%{box-shadow:0 0 0 0 rgba(245,200,66,.7)}60%{box-shadow:0 0 0 8px rgba(245,200,66,0)}}
  @keyframes ringGlow{0%,100%{opacity:.7}50%{opacity:1}}
  @keyframes swipeAnim{0%{opacity:0;transform:translateX(0)}20%{opacity:1}80%{opacity:1}100%{opacity:0;transform:translateX(var(--sdx))}}

  .fu{animation:fadeUp .4s ease both}
  .fu2{animation:fadeUp .4s .07s ease both}
  .fu3{animation:fadeUp .4s .14s ease both}
  .snap-btn:not(:disabled):hover{transform:scale(1.06)!important;box-shadow:0 0 52px rgba(245,200,66,.55)!important}
  .snap-btn:not(:disabled):active{transform:scale(.94)!important}
  .tab-btn{position:relative;transition:color .2s}
  .tab-btn::after{content:'';position:absolute;bottom:-1px;left:50%;right:50%;height:2px;background:var(--gold);border-radius:2px;transition:left .2s,right .2s}
  .tab-btn.active::after{left:0;right:0}
  .fdot{border:none;padding:0;cursor:pointer;transition:all .18s ease}
  .gc-img{transition:transform .28s ease}
  .gc:hover .gc-img{transform:scale(1.06)}
  .gc-ov{position:absolute;inset:0;opacity:0;transition:opacity .2s;background:linear-gradient(to top,rgba(0,0,0,.84) 0%,transparent 58%);display:flex;flex-direction:column;justify-content:flex-end;padding:9px;gap:5px}
  .gc:hover .gc-ov{opacity:1!important}
  .ctrl-btn{transition:all .15s ease;border:1px solid var(--border);background:var(--surface);color:var(--text);cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(10px)}
  .ctrl-btn:hover{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.18)}
  .ctrl-btn.active{background:rgba(245,200,66,.15);border-color:rgba(245,200,66,.5);color:var(--gold)}
`;

function injectCSS() {
  if (document.getElementById('gb-css')) return;
  const s = document.createElement('style');
  s.id = 'gb-css'; s.textContent = CSS;
  document.head.appendChild(s);
}

/* ═══════════════════════════════════════════════════════
   RING LIGHT COMPONENT
   Rendered as an absolutely positioned SVG oval around
   the camera viewfinder — CSS-animated warm glow.
═══════════════════════════════════════════════════════ */
function RingLight({ on, intensity, width: rlWidth }) {
  if (!on) return null;
  // intensity 1-5, width 1-5
  const opacity  = 0.18 + (intensity - 1) * 0.16;   // 0.18 → 0.82
  const blur     = 8 + (rlWidth - 1) * 14;           // 8px → 64px spread
  const spread   = 4 + (rlWidth  - 1) * 8;           // stroke 4 → 36

  return (
    <div style={{
      position: 'absolute',
      inset: -spread,
      borderRadius: 20 + spread,
      zIndex: 2,
      pointerEvents: 'none',
      boxShadow: `inset 0 0 ${blur}px ${spread}px rgba(255,230,160,${opacity}),
                  0 0 ${blur * 1.5}px ${spread}px rgba(255,210,100,${opacity * 0.6})`,
      border: `${Math.max(1, rlWidth)}px solid rgba(255,220,130,${opacity * 0.8})`,
      animation: 'ringGlow 2.5s ease-in-out infinite',
    }} />
  );
}

/* ═══════════════════════════════════════════════════════
   APP
═══════════════════════════════════════════════════════ */
export default function App() {
  injectCSS();

  /* ── Refs ── */
  const webcamRef  = useRef(null);
  const canvasRef  = useRef(null);
  const wrapRef    = useRef(null);
  const lmkRef     = useRef(null);
  const animRef    = useRef(null);

  /* ── State ── */
  const [filterIdx,   setFilterIdx]   = useState(0);
  const [countdown,   setCountdown]   = useState(null);    // 10 → 0
  const [photos,      setPhotos]      = useState([]);
  const [flash,       setFlash]       = useState(false);
  const [tab,         setTab]         = useState('camera');
  const [lightbox,    setLightbox]    = useState(null);
  const [gesture,     setGesture]     = useState('');
  const [mpReady,     setMpReady]     = useState(false);
  const [mpError,     setMpError]     = useState(false);
  const [zoom,        setZoom]        = useState(1);
  const [showZoom,    setShowZoom]    = useState(false);
  const [showFilter,  setShowFilter]  = useState(false);

  // Ring light
  const [rlOn,        setRlOn]        = useState(false);
  const [rlIntensity, setRlIntensity] = useState(3);       // 1-5
  const [rlWidth,     setRlWidth]     = useState(2);       // 1-5
  const [showRlPanel, setShowRlPanel] = useState(false);

  /* ── Mutable refs ── */
  const zoomR       = useRef(1);
  const filterIdxR  = useRef(0);
  const countdownR  = useRef(null);
  const zoomTimer   = useRef(null);
  const filterTimer = useRef(null);

  useEffect(() => { zoomR.current      = zoom;      }, [zoom]);
  useEffect(() => { filterIdxR.current = filterIdx; }, [filterIdx]);
  useEffect(() => { countdownR.current = countdown; }, [countdown]);

  const MIN_ZOOM = 1, MAX_ZOOM = 4;
  const currentFilter = FILTERS[filterIdx];

  /* ── Draw hand landmarks on canvas ── */
  const drawLandmarks = useCallback((lm) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lm) return;
    const W = canvas.width, H = canvas.height;
    const px = p => ({ x: (1 - p.x) * W, y: p.y * H });

    ctx.strokeStyle = 'rgba(0,255,120,.5)';
    ctx.lineWidth = 1.8;
    for (const [a, b] of CONNECTIONS) {
      const pa = px(lm[a]), pb = px(lm[b]);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
    for (let i = 0; i < lm.length; i++) {
      const p = px(lm[i]);
      const isTip = TIPS.includes(i), isWrist = i === 0;
      ctx.beginPath(); ctx.arc(p.x, p.y, isTip ? 6 : isWrist ? 6 : 4, 0, Math.PI*2);
      ctx.fillStyle = isTip ? 'rgba(0,255,100,.22)' : 'rgba(255,255,255,.1)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, isTip ? 4 : isWrist ? 4 : 2.5, 0, Math.PI*2);
      ctx.fillStyle = isTip ? '#00ff78' : isWrist ? '#f5c842' : '#fff'; ctx.fill();
    }
  }, []);

  const syncCanvas = useCallback(() => {
    const v = webcamRef.current?.video, c = canvasRef.current;
    if (!v || !c) return;
    if (c.width !== v.clientWidth || c.height !== v.clientHeight) {
      c.width = v.clientWidth; c.height = v.clientHeight;
    }
  }, []);

  /* ── MediaPipe init ── */
  useEffect(() => {
    let dead = false, rafId = null;
    let pending = '', pendingN = 0;
    const CONFIRM = 3; // Reduced for faster detection

    (async () => {
      try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
        );
        const lmk = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO', numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence:  0.55,
          minTrackingConfidence:      0.45,
        });
        if (dead) return;
        lmkRef.current = lmk;
        setMpReady(true);

        const loop = () => {
          if (dead) return;
          const video = webcamRef.current?.video;
          if (video && video.readyState >= 2 && video.videoWidth > 0) {
            syncCanvas();
            const result = lmk.detectForVideo(video, performance.now());
            const lm = result.landmarks?.[0] ?? null;
            const handedness = result.handedness?.[0]?.[0]?.categoryName ?? 'Right';
            drawLandmarks(lm);
            const raw = lm ? classifyHand(lm, handedness) : '';
            if (raw === pending) {
              pendingN++;
              if (pendingN === CONFIRM) setGesture(raw);
            } else {
              pending = raw; pendingN = 1;
              if (!raw) setGesture('');
            }
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch (err) {
        console.error('MediaPipe:', err);
        if (!dead) setMpError(true);
      }
    })();
    return () => { dead = true; if (rafId) cancelAnimationFrame(rafId); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Gesture → action ── */
  const lastFired = useRef('');
  const coolRef   = useRef(false);

  useEffect(() => {
    if (!gesture) { lastFired.current = ''; return; }
    if (gesture === lastFired.current || coolRef.current) return;
    lastFired.current = gesture;
    coolRef.current = true;

    if (gesture === 'thumbs_up') {
      console.log('🫡 Thumbs Up detected - starting 3s countdown');
      if (countdownR.current === null) setCountdown(3); // 3-second countdown
    }

    if (gesture === 'peace_right') {
      // Peace right hand = swipe right (next filter)
      console.log('✌️ Peace Right detected - next filter');
      setFilterIdx(i => { const n=(i+1)%FILTERS.length; filterIdxR.current=n; return n; });
      setShowFilter(true);
      clearTimeout(filterTimer.current);
      filterTimer.current = setTimeout(() => setShowFilter(false), 1200);
    }

    if (gesture === 'peace_left') {
      // Peace left hand = swipe left (prev filter)
      console.log('✌️ Peace Left detected - prev filter');
      setFilterIdx(i => { const n=(i-1+FILTERS.length)%FILTERS.length; filterIdxR.current=n; return n; });
      setShowFilter(true);
      clearTimeout(filterTimer.current);
      filterTimer.current = setTimeout(() => setShowFilter(false), 1200);
    }

    setTimeout(() => {
      coolRef.current = false;
      lastFired.current = '';
    }, gesture === 'thumbs_up' ? 5000 : 2000);
  }, [gesture]);

  /* ── Capture ── */
  const capturePhoto = useCallback(() => {
    const raw = webcamRef.current?.getScreenshot();
    if (!raw) return;
    const f = FILTERS[filterIdxR.current];
    const save = (src) => {
      setPhotos(p => [{ src, filter: f.label, ts: Date.now() }, ...p]);
      setFlash(true);
      setTimeout(() => setFlash(false), 650);
    };
    if (!f.css || f.css === 'none') { save(raw); return; }
    const img = new Image();
    img.src = raw;
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.filter = f.css; ctx.drawImage(img, 0, 0);
      save(c.toDataURL('image/jpeg', 0.93));
    };
  }, []);

  /* ── Countdown (3s) ── */
  const triggerSnap = useCallback(() => {
    if (countdownR.current !== null) return;
    console.log('📷 Manual capture triggered');
    setCountdown(3);
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) { capturePhoto(); setCountdown(null); return; }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, capturePhoto]);

  /* ── Zoom helper ── */
  const applyZoom = useCallback((v) => {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v));
    zoomR.current = z; setZoom(z); setShowZoom(true);
    clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => setShowZoom(false), 1400);
  }, []);

  /* ── Filter helper ── */
  const goToFilter = useCallback((idx) => {
    setFilterIdx(idx); filterIdxR.current = idx;
    setShowFilter(true);
    clearTimeout(filterTimer.current);
    filterTimer.current = setTimeout(() => setShowFilter(false), 1200);
  }, []);

  /* ── Touch engine (pinch zoom + swipe filter) ── */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const G = { mode:'idle', sx:0, sy:0, pd0:0, pz0:1 };

    const beginPinch = e => {
      G.mode = 'pinch';
      G.pd0  = ptDist(e.touches[0], e.touches[1]);
      G.pz0  = zoomR.current;
    };
    const onStart = e => {
      if (e.touches.length === 1) { G.mode='swipe'; G.sx=e.touches[0].pageX; G.sy=e.touches[0].pageY; }
      else if (e.touches.length >= 2) { e.preventDefault(); beginPinch(e); }
    };
    const onMove = e => {
      if (e.touches.length >= 2) {
        if (G.mode !== 'pinch') beginPinch(e);
        e.preventDefault();
        const d = ptDist(e.touches[0], e.touches[1]);
        if (G.pd0 < 1) return;
        const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, G.pz0 * (d / G.pd0)));
        zoomR.current = nz; setZoom(nz); setShowZoom(true);
        clearTimeout(zoomTimer.current);
        zoomTimer.current = setTimeout(() => setShowZoom(false), 1400);
      } else if (G.mode === 'swipe') {
        const dx = e.touches[0].pageX - G.sx;
        const dy = e.touches[0].pageY - G.sy;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) e.preventDefault();
      }
    };
    const onEnd = e => {
      if (e.touches.length > 0) { if (G.mode==='swipe') G.mode='idle'; return; }
      if (G.mode === 'pinch') { G.mode='idle'; return; }
      if (G.mode === 'swipe') {
        const dx = e.changedTouches[0].pageX - G.sx;
        const dy = e.changedTouches[0].pageY - G.sy;
        if (Math.abs(dx) > Math.abs(dy)*1.3 && Math.abs(dx) > 38) {
          const dir  = dx < 0 ? 1 : -1;
          const next = (filterIdxR.current + dir + FILTERS.length) % FILTERS.length;
          goToFilter(next);
        }
        G.mode = 'idle';
      }
    };
    const onWheel = e => {
      e.preventDefault();
      const mag = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY)*0.004, 0.14);
      applyZoom(zoomR.current - mag);
    };

    el.addEventListener('touchstart',  onStart, { passive:false });
    el.addEventListener('touchmove',   onMove,  { passive:false });
    el.addEventListener('touchend',    onEnd,   { passive:false });
    el.addEventListener('touchcancel', onEnd,   { passive:false });
    el.addEventListener('wheel',       onWheel, { passive:false });
    return () => {
      el.removeEventListener('touchstart',  onStart);
      el.removeEventListener('touchmove',   onMove);
      el.removeEventListener('touchend',    onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('wheel',       onWheel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const videoFilter = (currentFilter.css && currentFilter.css !== 'none') ? currentFilter.css : 'none';

  /* ════════════════════════════════════════════
     GESTURE LABEL
  ════════════════════════════════════════════ */
  const gestureLabel = {
    thumbs_up:   { icon:'👍', text:'Snap! (3s countdown)' },
    peace_right: { icon:'✌️→', text:'Next Filter' },
    peace_left:  { icon:'←✌️', text:'Prev Filter' },
    palm:        { icon:'✋', text:'Open Palm' },
  }[gesture] || null;

  /* ════════════════════════════════════════════
     RENDER
  ════════════════════════════════════════════ */
  return (
    <div style={{
      height:'100vh', 
      overflow:'hidden',
      background:'radial-gradient(ellipse 80% 50% at 50% 0%,#1b1610 0%,#0d0c0b 60%)',
      display:'flex', flexDirection:'column', 
      alignItems:'center',
      padding:'0 12px 8px',
    }}>

      {/* ── Grain overlay ── */}
      <div style={{
        position:'fixed', inset:0, pointerEvents:'none', zIndex:0,
        backgroundImage:`url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.028'/%3E%3C/svg%3E")`,
        backgroundSize:'200px',
      }} />

      {/* ════════════════ HEADER ════════════════ */}
      <header className="fu" style={{
        width:'100%', maxWidth:700,
        display:'flex', justifyContent:'space-between', alignItems:'center',
        padding:'10px 0 8px', position:'relative', zIndex:10, flexShrink:0,
      }}>
        {/* Logo */}
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <div style={{
            width:32, height:32, borderRadius:9,
            background:'linear-gradient(135deg,#f5c842,#e8601a)',
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:17, boxShadow:'0 4px 14px rgba(245,200,66,.3)',
          }}>⬡</div>
          <div>
            <div style={{ fontFamily:'Syne,sans-serif', fontWeight:800, fontSize:16, letterSpacing:'-0.3px', lineHeight:1 }}>
              G_k0<span style={{ color:'var(--gold)' }}>BOOTH</span>
            </div>
            <div style={{ fontSize:9, color:'var(--muted)', letterSpacing:'0.14em', marginTop:2 }}>AI PHOTO STUDIO</div>
          </div>
        </div>

        {/* Right side: AI status + photo count */}
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          {photos.length > 0 && (
            <div style={{
              background:'var(--surface)', border:'1px solid var(--border)',
              borderRadius:99, padding:'4px 10px',
              fontSize:10, fontWeight:700, color:'var(--muted)',
              fontFamily:'Syne,sans-serif', letterSpacing:'0.06em',
            }}>
              🗂 {photos.length}
            </div>
          )}
          <div style={{
            display:'flex', alignItems:'center', gap:6,
            background:'var(--surface)', border:'1px solid var(--border)',
            backdropFilter:'blur(12px)', borderRadius:99,
            padding:'5px 10px', fontSize:10, fontWeight:500,
            color: mpError ? '#f87171' : mpReady ? '#86efac' : '#fcd34d',
          }}>
            <span style={{
              width:6, height:6, borderRadius:'50%', flexShrink:0,
              background: mpError ? '#ef4444' : mpReady ? '#22c55e' : '#f59e0b',
              boxShadow: mpReady ? '0 0 7px #22c55e88' : 'none',
            }} />
            {mpError ? 'AI Off' : mpReady ? 'AI On' : 'Loading…'}
          </div>
        </div>
      </header>

      {/* ════════════════ TABS ════════════════ */}
      <div className="fu2" style={{
        display:'flex', gap:20,
        borderBottom:'1px solid var(--border)',
        marginBottom:10, width:'100%', maxWidth:700,
        position:'relative', zIndex:10, flexShrink:0,
      }}>
        {[['camera','📷','Camera'],['gallery','🗂',`Roll (${photos.length})`]].map(([id,ico,lbl]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`tab-btn ${tab===id?'active':''}`}
            style={{
              background:'none', border:'none', cursor:'pointer',
              fontFamily:'Syne,sans-serif', fontWeight:700, fontSize:11, letterSpacing:'0.05em',
              color: tab===id ? 'var(--gold)' : 'var(--muted)',
              padding:'0 2px 8px', transition:'color .2s',
              display:'flex', alignItems:'center', gap:5,
            }}>{ico} {lbl}</button>
        ))}
      </div>

      {/* ════════════════ CAMERA TAB ════════════════ */}
      {tab === 'camera' && (
        <div className="fu3" style={{
          width:'100%', maxWidth:700,
          display:'flex', flexDirection:'column', alignItems:'center', gap:6,
          position:'relative', zIndex:10, flex:1, minHeight:0, overflowY:'auto',
        }}>

          {/* ── Viewfinder (3:2 ratio, smaller to fit) ── */}
          <div style={{ position:'relative', width:'100%', flexShrink:0 }}>

            {/* Ring Light — surrounds the viewfinder */}
            <RingLight on={rlOn} intensity={rlIntensity} width={rlWidth} />

            <div
              ref={wrapRef}
              style={{
                position:'relative', width:'100%', aspectRatio:'3/2',
                borderRadius:16, overflow:'hidden', background:'#111',
                touchAction:'none', userSelect:'none', WebkitUserSelect:'none',
                cursor:'grab', zIndex:3,
                boxShadow:'0 0 0 1px rgba(255,255,255,0.07),0 12px 40px rgba(0,0,0,.75)',
              }}
            >
              {/* Corner brackets */}
              {[
                [{top:10,left:10},  {borderTopWidth:'2px',   borderLeftWidth:'2px',   borderRadius:'4px 0 0 0'}],
                [{top:10,right:10}, {borderTopWidth:'2px',   borderRightWidth:'2px',  borderRadius:'0 4px 0 0'}],
                [{bottom:10,left:10},  {borderBottomWidth:'2px',borderLeftWidth:'2px',  borderRadius:'0 0 0 4px'}],
                [{bottom:10,right:10}, {borderBottomWidth:'2px',borderRightWidth:'2px', borderRadius:'0 0 4px 0'}],
              ].map(([pos,brd],i) => (
                <div key={i} style={{
                  position:'absolute', zIndex:20, pointerEvents:'none',
                  width:20, height:20,
                  borderColor:'rgba(245,200,66,.7)', borderStyle:'solid', borderWidth:0,
                  ...pos, ...brd,
                }} />
              ))}

              {/* Video */}
              <div style={{
                position:'absolute', inset:0,
                filter: videoFilter,
                transform:`scale(${zoom})`,
                transformOrigin:'center center',
                transition:'filter .3s ease',
                willChange:'transform',
              }}>
                <Webcam
                  ref={webcamRef} audio={false} mirrored={true}
                  screenshotFormat="image/jpeg"
                  style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }}
                  videoConstraints={{ facingMode:'user', aspectRatio: 3/2 }}
                />
              </div>

              {/* Landmark canvas */}
              <canvas ref={canvasRef} style={{
                position:'absolute', top:0, left:0,
                width:'100%', height:'100%',
                pointerEvents:'none', zIndex:12,
              }} />

              {/* Flash */}
              {flash && (
                <div style={{
                  position:'absolute', inset:0, background:'#fff',
                  animation:'flashBurst .55s ease forwards',
                  zIndex:30, pointerEvents:'none',
                }} />
              )}

              {/* Countdown overlay */}
              {countdown !== null && (
                <div style={{
                  position:'absolute', inset:0, zIndex:25,
                  background:'rgba(0,0,0,.5)', backdropFilter:'blur(2px)',
                  display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:8,
                }}>
                  {/* Circular progress ring */}
                  <svg width="100" height="100" style={{ position:'absolute' }}>
                    <circle cx="50" cy="50" r="42"
                      fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="3" />
                    <circle cx="50" cy="50" r="42"
                      fill="none" stroke="var(--gold)" strokeWidth="3"
                      strokeDasharray={`${2*Math.PI*42}`}
                      strokeDashoffset={`${2*Math.PI*42 * (1 - (3-countdown)/3)}`}
                      strokeLinecap="round"
                      transform="rotate(-90 50 50)"
                      style={{ transition:'stroke-dashoffset .9s linear' }}
                    />
                  </svg>
                  <div key={countdown} style={{
                    fontFamily:'Syne,sans-serif', fontWeight:800,
                    fontSize: countdown > 0 ? 64 : 42,
                    color: countdown > 0 ? '#fff' : 'var(--gold)',
                    animation:'ticker .9s ease both',
                    textShadow:'0 0 40px rgba(245,200,66,.5)',
                    letterSpacing:'-2px', zIndex:1,
                  }}>
                    {countdown > 0 ? countdown : 'SMILE!'}
                  </div>
                  {countdown > 0 && (
                    <div style={{ fontSize:11, color:'rgba(255,255,255,.5)', fontWeight:500, zIndex:1 }}>
                      seconds remaining
                    </div>
                  )}
                </div>
              )}

              {/* Filter name flash */}
              {showFilter && (
                <div style={{
                  position:'absolute', inset:0, zIndex:22,
                  display:'flex', alignItems:'center', justifyContent:'center',
                  pointerEvents:'none',
                }}>
                  <div style={{
                    background:'rgba(0,0,0,.6)', backdropFilter:'blur(14px)',
                    border:'1px solid rgba(245,200,66,.35)', borderRadius:12,
                    padding:'10px 24px',
                    fontFamily:'Syne,sans-serif', fontWeight:800,
                    fontSize:20, letterSpacing:'0.08em', color:'var(--gold)',
                    textTransform:'uppercase', animation:'slideIn .2s ease both',
                  }}>
                    {currentFilter.icon}  {currentFilter.label}
                  </div>
                </div>
              )}

              {/* Zoom badge */}
              {showZoom && (
                <div style={{
                  position:'absolute', top:12, left:12, zIndex:18,
                  background:'rgba(0,0,0,.64)', backdropFilter:'blur(8px)',
                  border:'1px solid var(--border)', borderRadius:8,
                  padding:'4px 10px',
                  fontFamily:'Syne,sans-serif', fontWeight:700,
                  fontSize:12, color:'var(--text)',
                  animation:'zoomPop .18s ease both',
                }}>
                  🔍 {zoom.toFixed(1)}×
                </div>
              )}

              {/* Gesture badge */}
              {gestureLabel && (
                <div style={{
                  position:'absolute', bottom:12, left:12, zIndex:18,
                  background:'rgba(0,0,0,.7)', backdropFilter:'blur(10px)',
                  border:`1px solid ${gesture==='thumbs_up'?'rgba(245,200,66,.8)':'rgba(0,255,120,.4)'}`,
                  borderRadius:9, padding:'5px 12px',
                  fontSize:12, fontWeight:600, color:'var(--gold)',
                  display:'flex', alignItems:'center', gap:6,
                  animation: gesture==='thumbs_up' ? 'gesturePop 1s ease infinite' : 'none',
                }}>
                  <span style={{ fontSize:15 }}>{gestureLabel.icon}</span>
                  {gestureLabel.text}
                </div>
              )}

              {/* Filter label — top right */}
              <div style={{
                position:'absolute', top:12, right:12, zIndex:18,
                background:'rgba(0,0,0,.6)', backdropFilter:'blur(8px)',
                border:'1px solid var(--border)', borderRadius:7,
                padding:'4px 10px',
                fontSize:10, fontWeight:700, letterSpacing:'0.08em',
                color:'var(--text)', fontFamily:'Syne,sans-serif', textTransform:'uppercase',
              }}>
                {currentFilter.icon} {currentFilter.label}
              </div>

              {/* Swipe hint arrows */}
              <div style={{
                position:'absolute', inset:0, zIndex:14,
                display:'flex', alignItems:'center', justifyContent:'space-between',
                padding:'0 10px', pointerEvents:'none',
                opacity: showFilter ? 0 : 0.22, transition:'opacity .3s',
              }}>
                <div style={{ fontSize:26, color:'#fff', textShadow:'0 2px 8px #000' }}>‹</div>
                <div style={{ fontSize:26, color:'#fff', textShadow:'0 2px 8px #000' }}>›</div>
              </div>
            </div>
          </div>

          {/* ── Filter dots ── */}
          <div style={{ display:'flex', gap:5, alignItems:'center', flexShrink:0 }}>
            {FILTERS.map((f, i) => (
              <button key={f.id} className="fdot" title={f.label}
                onClick={() => goToFilter(i)}
                style={{
                  width: i===filterIdx ? 18 : 6, height:6, borderRadius:99,
                  background: i===filterIdx ? 'var(--gold)' : 'rgba(255,255,255,.18)',
                  boxShadow: i===filterIdx ? '0 0 6px rgba(245,200,66,.55)' : 'none',
                }}
              />
            ))}
          </div>

          {/* ── Controls row ── */}
          <div style={{
            width:'100%', display:'flex', alignItems:'center', gap:8, flexShrink:0,
          }}>

            {/* Zoom slider */}
            <div style={{
              flex:1, display:'flex', alignItems:'center', gap:8,
              background:'var(--surface)', border:'1px solid var(--border)',
              backdropFilter:'blur(12px)', borderRadius:10, padding:'7px 12px',
            }}>
              <span style={{ fontSize:12, color:'var(--muted)', flexShrink:0 }}>🔍</span>
              <input type="range" min={1} max={MAX_ZOOM} step={0.05} value={zoom}
                onChange={e => applyZoom(parseFloat(e.target.value))}
                style={{ flex:1 }}
              />
              <span style={{
                fontSize:10, fontFamily:'Syne,sans-serif', fontWeight:700,
                color:'var(--gold)', flexShrink:0, minWidth:26, textAlign:'right',
              }}>{zoom.toFixed(1)}×</span>
              {zoom > 1 && (
                <button onClick={() => applyZoom(1)} style={{
                  background:'rgba(255,255,255,.06)', border:'1px solid var(--border)',
                  borderRadius:5, padding:'2px 7px', fontSize:9,
                  color:'var(--muted)', cursor:'pointer', fontWeight:600, flexShrink:0,
                }}>↺</button>
              )}
            </div>

            {/* Ring light toggle */}
            <button
              onClick={() => { setRlOn(o => !o); setShowRlPanel(p => !p); }}
              className={`ctrl-btn ${rlOn ? 'active' : ''}`}
              style={{ width:38, height:38, borderRadius:10, fontSize:16 }}
              title="Ring Light"
            >💡</button>
          </div>

          {/* ── Ring light panel (expandable) ── */}
          {showRlPanel && (
            <div style={{
              width:'100%',
              background:'var(--surface)', border:'1px solid var(--border)',
              backdropFilter:'blur(14px)', borderRadius:12,
              padding:'10px 14px', flexShrink:0,
              animation:'slideIn .2s ease both',
            }}>
              <div style={{
                display:'flex', justifyContent:'space-between', alignItems:'center',
                marginBottom:10,
              }}>
                <span style={{ fontSize:11, fontFamily:'Syne,sans-serif', fontWeight:700, letterSpacing:'0.06em', color:'var(--text)' }}>
                  💡 RING LIGHT
                </span>
                <button
                  onClick={() => setRlOn(o => !o)}
                  className={`ctrl-btn ${rlOn ? 'active' : ''}`}
                  style={{ borderRadius:99, padding:'3px 10px', fontSize:10, fontWeight:700, fontFamily:'Syne,sans-serif' }}
                >
                  {rlOn ? 'ON' : 'OFF'}
                </button>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                {/* Intensity */}
                <div>
                  <div style={{ fontSize:9, color:'var(--muted)', fontWeight:600, letterSpacing:'0.08em', marginBottom:6, textTransform:'uppercase' }}>
                    Intensity
                  </div>
                  <div style={{ display:'flex', gap:4 }}>
                    {[1,2,3,4,5].map(n => (
                      <button key={n} onClick={() => setRlIntensity(n)}
                        style={{
                          flex:1, height:22, borderRadius:5, border:'none', cursor:'pointer',
                          background: n <= rlIntensity
                            ? `rgba(255,${220 - n*15},${80 - n*10},${0.3 + n*0.12})`
                            : 'rgba(255,255,255,.06)',
                          transition:'all .15s',
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Width */}
                <div>
                  <div style={{ fontSize:9, color:'var(--muted)', fontWeight:600, letterSpacing:'0.08em', marginBottom:6, textTransform:'uppercase' }}>
                    Width
                  </div>
                  <div style={{ display:'flex', gap:4 }}>
                    {[1,2,3,4,5].map(n => (
                      <button key={n} onClick={() => setRlWidth(n)}
                        style={{
                          flex:1, height:22, borderRadius:5, border:'none', cursor:'pointer',
                          background: n <= rlWidth
                            ? 'rgba(245,200,66,.35)'
                            : 'rgba(255,255,255,.06)',
                          transition:'all .15s',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Snap button + gesture cheat sheet ── */}
          <div style={{
            width:'100%', display:'flex', alignItems:'center', gap:10, flexShrink:0,
          }}>

            {/* Gesture hint card */}
            <div style={{
              flex:1,
              background:'var(--surface)', border:'1px solid var(--border)',
              backdropFilter:'blur(12px)', borderRadius:12, padding:'7px 10px',
              display:'grid', gridTemplateColumns:'1fr 1fr', gap:'4px 8px',
            }}>
              {[
                ['👍','Thumbs Up','3s → Photo'],
                ['✌️','Peace →','Next Filter'],
                ['←✌️','Peace ←','Prev Filter'],
                ['🤏','Pinch','Zoom'],
              ].map(([icon, g, a]) => (
                <div key={g} style={{ display:'flex', alignItems:'center', gap:5 }}>
                  <span style={{ fontSize:12, flexShrink:0 }}>{icon}</span>
                  <div>
                    <div style={{ fontSize:8, fontWeight:700, color:'var(--text)', fontFamily:'Syne,sans-serif' }}>{g}</div>
                    <div style={{ fontSize:7, color:'var(--muted)' }}>{a}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Snap button */}
            <div style={{ position:'relative', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              {countdown === null && (
                <div style={{
                  position:'absolute', width:62, height:62, borderRadius:'50%',
                  border:'2px solid rgba(245,200,66,.3)',
                  animation:'pulseRing 2s ease-out infinite',
                  pointerEvents:'none',
                }} />
              )}
              <button onClick={triggerSnap} disabled={countdown !== null}
                className="snap-btn"
                style={{
                  width:54, height:54, borderRadius:'50%', border:'none',
                  cursor: countdown !== null ? 'not-allowed' : 'pointer',
                  background: countdown !== null ? '#2a2a2a' : 'linear-gradient(145deg,#f5c842,#e8601a)',
                  boxShadow: countdown !== null ? 'none' : '0 0 22px rgba(245,200,66,.28)',
                  display:'flex', alignItems:'center', justifyContent:'center',
                  fontSize:22, transition:'all .18s ease', flexShrink:0,
                }}>
                {countdown !== null
                  ? <span style={{ fontFamily:'Syne,sans-serif', fontWeight:800, fontSize:22, color:'#555' }}>{countdown}</span>
                  : '📷'}
              </button>
            </div>
          </div>

        </div>
      )}

      {/* ════════════════ GALLERY TAB ════════════════ */}
      {tab === 'gallery' && (
        <div className="fu3" style={{
          width:'100%', maxWidth:700, position:'relative', zIndex:10,
          flex:1, display:'flex', flexDirection:'column', minHeight:0,
        }}>
          {photos.length === 0 ? (
            <div style={{
              display:'flex', flexDirection:'column', alignItems:'center',
              gap:8, flex:1, justifyContent:'center', color:'var(--muted)',
            }}>
              <div style={{ fontSize:44, opacity:.35 }}>🎞</div>
              <div style={{ fontFamily:'Syne,sans-serif', fontWeight:800, fontSize:14 }}>Roll is empty</div>
              <div style={{ fontSize:12 }}>Head to Camera and strike a pose</div>
              <button onClick={() => setTab('camera')} style={{
                marginTop:6, padding:'8px 20px', borderRadius:99,
                background:'linear-gradient(135deg,#f5c842,#e8601a)',
                border:'none', color:'#0d0c0b', fontWeight:700,
                fontFamily:'Syne,sans-serif', fontSize:12, cursor:'pointer', letterSpacing:'0.04em',
              }}>Open Camera</button>
            </div>
          ) : (
            <>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8, flexShrink:0 }}>
                <div style={{ fontFamily:'Syne,sans-serif', fontWeight:800, fontSize:13 }}>
                  📸 {photos.length} {photos.length===1?'Photo':'Photos'}
                </div>
                <button onClick={() => { if(window.confirm('Clear all?')) setPhotos([]); }}
                  style={{
                    background:'none', border:'1px solid #2e2e2e', color:'var(--muted)',
                    borderRadius:6, padding:'3px 9px', fontSize:10, cursor:'pointer', fontWeight:500,
                  }}>Clear all</button>
              </div>
              <div style={{
                display:'grid',
                gridTemplateColumns:'repeat(auto-fill,minmax(110px,1fr))',
                gap:7, flex:1, overflowY:'auto', alignContent:'start',
              }}>
                {photos.map((ph, i) => (
                  <div key={ph.ts} className="gc"
                    style={{ position:'relative', borderRadius:10, overflow:'hidden', aspectRatio:'3/2', cursor:'pointer' }}
                    onClick={() => setLightbox(ph)}>
                    <img src={ph.src} alt="" className="gc-img"
                      style={{ width:'100%', height:'100%', objectFit:'cover', display:'block' }} />
                    <div className="gc-ov">
                      <div style={{ fontSize:8, color:'rgba(255,255,255,.55)', fontWeight:600, letterSpacing:'0.06em', textTransform:'uppercase' }}>
                        {ph.filter}
                      </div>
                      <a href={ph.src} download={`gk0booth-${i+1}.jpg`}
                        onClick={e => e.stopPropagation()}
                        style={{
                          display:'block', textAlign:'center', padding:'5px',
                          background:'linear-gradient(135deg,#f5c842,#e8601a)',
                          borderRadius:6, fontSize:10, fontWeight:700,
                          color:'#0d0c0b', textDecoration:'none',
                          fontFamily:'Syne,sans-serif',
                        }}>↓ Save</a>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Lightbox ── */}
      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{
          position:'fixed', inset:0, zIndex:100,
          background:'rgba(0,0,0,.93)', backdropFilter:'blur(20px)',
          display:'flex', flexDirection:'column',
          alignItems:'center', justifyContent:'center', gap:14,
        }}>
          <img src={lightbox.src} alt=""
            style={{ maxWidth:'90vw', maxHeight:'78vh', borderRadius:14, objectFit:'contain', boxShadow:'0 0 80px rgba(0,0,0,.8)' }} />
          <div style={{ display:'flex', gap:10 }}>
            <a href={lightbox.src} download="gk0booth.jpg"
              onClick={e => e.stopPropagation()}
              style={{
                padding:'9px 22px', borderRadius:99,
                background:'linear-gradient(135deg,#f5c842,#e8601a)',
                color:'#0d0c0b', fontWeight:700, fontFamily:'Syne,sans-serif',
                fontSize:12, textDecoration:'none', letterSpacing:'0.04em',
              }}>↓ Download</a>
            <button onClick={() => setLightbox(null)} style={{
              padding:'9px 22px', borderRadius:99,
              background:'rgba(255,255,255,.07)', border:'1px solid var(--border)',
              color:'var(--text)', fontWeight:600, fontSize:12, cursor:'pointer',
            }}>✕ Close</button>
          </div>
          <div style={{ fontSize:10, color:'var(--muted)', letterSpacing:'0.08em', textTransform:'uppercase' }}>
            {lightbox.filter} · {new Date(lightbox.ts).toLocaleTimeString()}
          </div>
        </div>
      )}
    </div>
  );
}