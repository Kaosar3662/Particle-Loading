import { useEffect, useRef, useState } from 'react';
import DotSvg from './assets/Dot.svg?react';

interface Particle {
  x: number; y: number;
  homeX: number; homeY: number;
  vx: number; vy: number;
  lit: boolean;
  brightness: number;
  targetBrightness: number;
}

const DEFAULTS = { influence: 20, force: 80, spring: 0.018, damping: 0.8, swapMs: 1400 };

function Control({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 70, fontSize: 11, color: '#888', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{ width: 140, accentColor: '#8B8B8B', cursor: 'pointer' }}
      />
      <input
        type="number" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{
          width: 60, background: '#111', border: '1px solid #2a2a2a', borderRadius: 4,
          color: '#ccc', fontSize: 12, padding: '3px 6px', textAlign: 'right',
        }}
      />
    </div>
  );
}

export default function App() {
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const svgRef     = useRef<HTMLDivElement>(null);
  const mouseRef   = useRef({ x: -9999, y: -9999, active: false });

  // Live refs — animation loop reads these every frame
  const valRef = useRef({ ...DEFAULTS });

  const [vals, setVals] = useState({ ...DEFAULTS });

  // Keep ref in sync with state
  useEffect(() => { valRef.current = vals; }, [vals]);

  const set = (key: keyof typeof DEFAULTS) => (v: number) =>
    setVals(prev => ({ ...prev, [key]: v }));

  useEffect(() => {
    const container = svgRef.current;
    const canvas    = canvasRef.current;
    if (!container || !canvas) return;
    const svg = container.querySelector('svg');
    if (!svg) return;

    const ctx = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    ctx.scale(dpr, dpr);

    interface DotTarget { x: number; y: number; lit: boolean; }
    const targets: DotTarget[] = [];
    svg.querySelectorAll<SVGPathElement>('path[fill="#8B8B8B"]').forEach(path => {
      const r = path.getBoundingClientRect();
      targets.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, lit: true });
    });
    svg.querySelectorAll<SVGPathElement>('path[fill="#202020"]').forEach(path => {
      const r = path.getBoundingClientRect();
      targets.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, lit: false });
    });
    if (targets.length === 0) return;

    const particles: Particle[] = targets.map(t => ({
      x: t.x, y: t.y, homeX: t.x, homeY: t.y,
      vx: 0, vy: 0, lit: t.lit,
      brightness: t.lit ? 1 : 0, targetBrightness: t.lit ? 1 : 0,
    }));

    // Swap interval — restarts when swapMs changes
    let swapped = false;
    let swapTimer = setInterval(() => {
      swapped = !swapped;
      particles.forEach(p => { p.targetBrightness = swapped ? (p.lit ? 0 : 1) : (p.lit ? 1 : 0); });
    }, valRef.current.swapMs);

    // Watch swapMs changes and restart interval
    let lastSwapMs = valRef.current.swapMs;
    const swapWatcher = setInterval(() => {
      if (valRef.current.swapMs !== lastSwapMs) {
        lastSwapMs = valRef.current.swapMs;
        clearInterval(swapTimer);
        swapTimer = setInterval(() => {
          swapped = !swapped;
          particles.forEach(p => { p.targetBrightness = swapped ? (p.lit ? 0 : 1) : (p.lit ? 1 : 0); });
        }, valRef.current.swapMs);
      }
    }, 200);

    const onMove  = (e: MouseEvent) => { mouseRef.current = { x: e.clientX, y: e.clientY, active: true }; };
    const onLeave = () => { mouseRef.current.active = false; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseleave', onLeave);

    let raf: number;
    const draw = () => {
      const { influence, force, spring, damping } = valRef.current;
      ctx.clearRect(0, 0, W, H);
      const { x: mx, y: my, active } = mouseRef.current;
      particles.forEach(p => {
        p.vx += (p.homeX - p.x) * spring;
        p.vy += (p.homeY - p.y) * spring;
        if (active) {
          const dx = p.x - mx, dy = p.y - my;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < influence && dist > 0) {
            const push = ((influence - dist) / influence) * force;
            p.vx += (dx / dist) * push;
            p.vy += (dy / dist) * push;
          }
        }
        p.vx *= damping; p.vy *= damping;
        p.x += p.vx; p.y += p.vy;
        p.brightness += (p.targetBrightness - p.brightness) * 0.04;
        const c = Math.round(0x20 + (0x8b - 0x20) * p.brightness);
        ctx.fillStyle = `rgb(${c},${c},${c})`;
        ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(swapTimer);
      clearInterval(swapWatcher);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000' }}>
      <div ref={svgRef} style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', opacity: 0, pointerEvents: 'none' }}>
        <DotSvg />
      </div>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Controls */}
      <div style={{
        position: 'fixed', bottom: 32, left: '50%', transform: 'translateX(-50%)',
        background: 'rgba(10,10,10,0.85)', border: '1px solid #222',
        borderRadius: 10, padding: '16px 20px',
        display: 'flex', flexDirection: 'column', gap: 10,
        backdropFilter: 'blur(8px)', zIndex: 10,
      }}>
        <Control label="Influence" value={vals.influence} min={5}    max={200}  step={1}      onChange={set('influence')} />
        <Control label="Force"     value={vals.force}     min={1}    max={300}  step={1}      onChange={set('force')}     />
        <Control label="Spring"    value={vals.spring}    min={0.001} max={0.2} step={0.001}  onChange={set('spring')}    />
        <Control label="Damping"   value={vals.damping}   min={0.1}  max={0.99} step={0.01}   onChange={set('damping')}   />
        <Control label="Swap ms"   value={vals.swapMs}    min={100}  max={5000} step={100}    onChange={set('swapMs')}    />
      </div>
    </div>
  );
}
