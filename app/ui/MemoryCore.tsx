import { useEffect, useRef } from "react";

type Props = {
  busy: boolean;
  mood?: import("../services/insight").Mood;
  calm?: boolean;
  passive?: boolean;
  length: number;
  label: string;
  inspire: () => void;
};

export function MemoryCore({ busy, length, label, inspire, calm, passive, mood = "curious" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const motion = useRef({ x: 0, y: 0, boost: 0, pace: 1, busy: false, calm, mood });
  useEffect(() => {
    if (motion.current.busy && !busy) motion.current.boost = calm ? .22 : .65;
    motion.current.busy = busy;
    motion.current.calm = calm;
    if (motion.current.mood !== mood) motion.current.boost = calm ? .3 : .9;
    motion.current.mood = mood;
  }, [busy, calm, mood]);
  useEffect(() => {
    if (length) motion.current.boost = 0.65;
  }, [length]);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const m = motion.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0,
      h = 0,
      frame = 0,
      last = 0,
      time = 0,
      x = 0,
      y = 0,
      visible = true;
    const dust = Array.from({ length: 108 }, () => [
      Math.random(),
      Math.random(),
      Math.random(),
    ]);
    function paint(now: number) {
      if (!ctx) return;
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      const target = m.calm ? (m.busy ? .62 : .42) : m.busy ? 1.85 : 1 + m.boost;
      m.pace += (target - m.pace) * (1 - Math.exp(-4 * dt));
      time += dt * m.pace;
      x += (m.x - x) * dt * 6;
      y += (m.y - y) * dt * 6;
      m.boost = Math.max(0, m.boost - dt * 1.3);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.globalCompositeOperation = "lighter";
      const radius = h * 0.45;
      for (const [a, b, c] of dust) {
        const u =
          (a - 0.5) * w + Math.sin(time * 0.65 + c * 9) * 12 + x * 20 * c;
        const v = (b - 0.5) * h + Math.cos(time * 0.7 + a * 9) * 7 + y * 12 * c;
        ctx.globalAlpha =
          0.18 + 0.64 * (0.5 + 0.5 * Math.sin(time * 2 + b * 30));
        ctx.fillStyle = a < 0.5 ? "#70eaff" : "#ceafff";
        ctx.fillRect(u, v, 1 + c, 1 + c);
      }
      ctx.translate(x * 9, y * 6);
      const focus = m.mood === "focused";
      const chat = m.mood === "chat";
      const wave = Math.sin(time * 1.6);
      ctx.scale(focus ? .78 : 1, m.calm ? .72 : chat ? 1 + .09 * wave : 1);
      for (let j = 0; j < 3; j++) {
        ctx.save();
        ctx.rotate(
          (focus ? (j - 1) * .07 : chat ? (j - 1) * .3 * wave : [-0.18, 0.19, -0.36][j]) + 0.06 * Math.sin(time * 0.8 + j) + y * 0.12,
        );
        const rx = Math.min(w * 0.45, radius * (3.3 - j * 0.63)),
          ry = radius * (0.45 + j * 0.1) + x * 7;
        const color = m.calm ? "#aebcff" : m.busy ? "#c28aff" :
          chat ? ["#ff9ddb", "#ac88ff", "#8aeaff"][j] :
          focus ? "#44ffe3" : ["#20edff", "#b886ff", "#6da7ff"][j];
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 2; k++) {
          const angle = time * (0.88 + j * 0.4) + j * 2 + k * Math.PI;
          for (let i = 0; i < 42; i++) {
            const theta = angle - i * 0.017;
            const u = rx * Math.cos(theta),
              v = ry * Math.sin(theta);
            if (v < 0 && Math.hypot(u, v) < radius) continue;
            ctx.globalAlpha = (1 - i / 42) ** 2;
            ctx.fillStyle = i === 0 ? "#fff" : color;
            ctx.beginPath();
            ctx.arc(u, v, i === 0 ? 2.6 : 1.5, 0, Math.PI * 2);
            ctx.fill();
            if (i === 0) {
              const halo = ctx.createRadialGradient(u, v, 0, u, v, 14);
              halo.addColorStop(0, color);
              halo.addColorStop(1, "transparent");
              ctx.fillStyle = halo;
              ctx.fillRect(u - 14, v - 14, 28, 28);
            }
          }
        }
        ctx.restore();
      }
      if (m.boost > 0) {
        ctx.globalAlpha = m.boost;
        ctx.strokeStyle = "#aefaff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          radius * (3 - 2 * m.boost),
          radius * (1 - 0.7 * m.boost),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      ctx.restore();
      frame = requestAnimationFrame(paint);
    }
    function restart() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !reduced.matches)
        frame = requestAnimationFrame(paint);
    }
    const size = new ResizeObserver(() => {
      const d = Math.min(2, devicePixelRatio);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = w * d;
      el.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    observer.observe(el);
    size.observe(el);
    reduced.addEventListener("change", restart);
    document.addEventListener("visibilitychange", restart);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      observer.disconnect();
      reduced.removeEventListener("change", restart);
      document.removeEventListener("visibilitychange", restart);
    };
  }, []);
  const classes = "core tone-" + mood + (busy ? " thinking" : "") + (calm ? " calm" : "");
  if (passive) return (
    <div className={classes} aria-hidden="true">
      <span />
      <canvas ref={canvas} />
    </div>
  );
  return (
    <button
      className={classes}
      aria-label={label}
      title={label}
      onFocus={() => { motion.current.boost = .45; }}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        motion.current.x = (2 * (e.clientX - box.left)) / box.width - 1;
        motion.current.y = (2 * (e.clientY - box.top)) / box.height - 1;
      }}
      onPointerLeave={() => {
        motion.current.x = motion.current.y = 0;
      }}
      onClick={() => {
        motion.current.boost = 1;
        inspire();
      }}
    >
      <span aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
    </button>
  );
}
