import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

const CHANNEL_INDEX = {
  telegram: 0,
  shopee: 1,
  zalo: 2,
  webchat: 3,
};

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

export default function SignalCanvasBg({
  theme = "light",
  pulseEvent = null,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const burstsRef = useRef([]);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!pulseEvent || !pulseEvent.id) return;
    const lane = CHANNEL_INDEX[pulseEvent.channel] ?? 0;
    burstsRef.current.push({
      lane,
      progress: 0,
      speed: 0.022,
      live: pulseEvent.channel === "telegram",
    });
    if (burstsRef.current.length > 10) {
      burstsRef.current.shift();
    }
  }, [pulseEvent]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let inView = true;
    let tabVisible = document.visibilityState !== "hidden";
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    const ambientPackets = [
      { lane: 0, t: 0.08, speed: 0.0034, live: true },
      { lane: 0, t: 0.56, speed: 0.0034, live: true },
      { lane: 1, t: 0.24, speed: 0.0026, live: false },
      { lane: 2, t: 0.42, speed: 0.0029, live: false },
      { lane: 3, t: 0.72, speed: 0.0024, live: false },
    ];

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(480, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reduced) drawFrame(false);
    };

    const getLanes = (ox, oy) => {
      const targetX = width * 0.5 + ox * 0.5;
      const targetY = Math.min(height * 0.58, 520) + oy * 0.35;
      return [
        // Lane 0: Telegram Live (upper-left converging smoothly)
        {
          p0: { x: -24, y: height * 0.19 },
          p1: { x: width * 0.22 + ox, y: height * 0.17 + oy },
          p2: { x: width * 0.36 + ox * 0.6, y: targetY - 70 },
          p3: { x: targetX - 42, y: targetY },
          live: true,
        },
        // Lane 1: Shopee Simulated (mid-left)
        {
          p0: { x: -24, y: height * 0.44 },
          p1: { x: width * 0.18 + ox, y: height * 0.45 + oy * 0.8 },
          p2: { x: width * 0.34 + ox * 0.5, y: targetY - 12 },
          p3: { x: targetX - 18, y: targetY + 14 },
          live: false,
        },
        // Lane 2: Zalo Simulated (upper-right)
        {
          p0: { x: width + 24, y: height * 0.21 },
          p1: { x: width * 0.78 + ox, y: height * 0.19 + oy },
          p2: { x: width * 0.64 + ox * 0.6, y: targetY - 64 },
          p3: { x: targetX + 42, y: targetY },
          live: false,
        },
        // Lane 3: WebChat Simulated (mid-right)
        {
          p0: { x: width + 24, y: height * 0.46 },
          p1: { x: width * 0.82 + ox, y: height * 0.47 + oy * 0.8 },
          p2: { x: width * 0.66 + ox * 0.5, y: targetY - 8 },
          p3: { x: targetX + 18, y: targetY + 14 },
          live: false,
        },
      ];
    };

    const drawFrame = (advance) => {
      ctx.clearRect(0, 0, width, height);

      if (advance) {
        smoothX += (pointerX - smoothX) * 0.06;
        smoothY += (pointerY - smoothY) * 0.06;
      }

      const isDark = theme === "dark";
      const lanes = getLanes(smoothX, smoothY);

      // Subtle architectural guide tracks
      lanes.forEach((lane) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(lane.p0.x, lane.p0.y);
        ctx.bezierCurveTo(
          lane.p1.x,
          lane.p1.y,
          lane.p2.x,
          lane.p2.y,
          lane.p3.x,
          lane.p3.y
        );
        if (lane.live) {
          ctx.strokeStyle = isDark
            ? "rgba(59, 130, 246, 0.28)"
            : "rgba(29, 78, 216, 0.20)";
          ctx.lineWidth = 1.4;
        } else {
          ctx.setLineDash([4, 6]);
          ctx.strokeStyle = isDark
            ? "rgba(148, 163, 184, 0.14)"
            : "rgba(100, 116, 139, 0.16)";
          ctx.lineWidth = 1;
        }
        ctx.stroke();
        ctx.restore();
      });

      // Ambient slow packets
      ambientPackets.forEach((pkt) => {
        if (advance) {
          pkt.t += pkt.speed;
          if (pkt.t > 1) pkt.t = 0;
        }
        const lane = lanes[pkt.lane];
        const pt = cubicPoint(lane.p0, lane.p1, lane.p2, lane.p3, pkt.t);
        const fade = Math.sin(pkt.t * Math.PI);
        const alpha = (pkt.live ? 0.85 : 0.45) * fade;

        ctx.save();
        const radius = pkt.live ? 12 : 8;
        const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, radius);
        if (pkt.live) {
          grad.addColorStop(
            0,
            isDark
              ? `rgba(96, 165, 250, ${alpha})`
              : `rgba(29, 78, 216, ${alpha})`
          );
          grad.addColorStop(1, "rgba(29, 78, 216, 0)");
        } else {
          grad.addColorStop(
            0,
            isDark
              ? `rgba(148, 163, 184, ${alpha})`
              : `rgba(71, 85, 105, ${alpha})`
          );
          grad.addColorStop(1, "rgba(100, 116, 139, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pkt.live
          ? isDark
            ? `rgba(147, 197, 253, ${alpha})`
            : `rgba(29, 78, 216, ${alpha})`
          : isDark
            ? `rgba(203, 213, 225, ${alpha})`
            : `rgba(71, 85, 105, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pkt.live ? 2.4 : 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Interactive bursts triggered by Hero dispatch button
      if (burstsRef.current.length > 0) {
        const nextBursts = [];
        for (const burst of burstsRef.current) {
          const lane = lanes[burst.lane] || lanes[0];
          const pt = cubicPoint(
            lane.p0,
            lane.p1,
            lane.p2,
            lane.p3,
            Math.min(1, burst.progress)
          );
          const tail = cubicPoint(
            lane.p0,
            lane.p1,
            lane.p2,
            lane.p3,
            Math.max(0, burst.progress - 0.12)
          );
          const fade = Math.sin(Math.min(1, burst.progress) * Math.PI);

          ctx.save();
          const lineGrad = ctx.createLinearGradient(tail.x, tail.y, pt.x, pt.y);
          lineGrad.addColorStop(0, "rgba(29, 78, 216, 0)");
          lineGrad.addColorStop(
            1,
            burst.live
              ? `rgba(16, 185, 129, ${0.9 * fade})`
              : `rgba(37, 99, 235, ${0.9 * fade})`
          );
          ctx.strokeStyle = lineGrad;
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();

          ctx.fillStyle = burst.live
            ? `rgba(16, 185, 129, ${fade})`
            : `rgba(37, 99, 235, ${fade})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (advance) {
            burst.progress += burst.speed;
          }
          if (burst.progress < 1) {
            nextBursts.push(burst);
          }
        }
        burstsRef.current = nextBursts;
      }
    };

    const tick = () => {
      if (!inView || !tabVisible || reduced) {
        rafId = 0;
        return;
      }
      drawFrame(true);
      rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (!rafId && inView && tabVisible && !reduced) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event) => {
      if (reduced) return;
      const nx = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      pointerX = nx * 12;
      pointerY = ny * 8;
    };

    const onVisibilityChange = () => {
      tabVisible = document.visibilityState !== "hidden";
      if (tabVisible) ensureLoop();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        if (inView) ensureLoop();
      },
      { threshold: 0.02 }
    );
    observer.observe(container);

    resize();
    drawFrame(false);
    ensureLoop();

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [theme, reduced]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Bespoke Architectural Frosted-Glass Prism & Daylight Caustic Sculpture */}
      <svg
        viewBox="0 0 1440 860"
        preserveAspectRatio="xMidYMin slice"
        className="absolute inset-0 h-full w-full"
        fill="none"
      >
        <defs>
          <radialGradient id="heroPrismLeft" cx="12%" cy="32%" r="44%">
            <stop
              offset="0%"
              stopColor={theme === "dark" ? "#1D4ED8" : "#DBEAFE"}
              stopOpacity={theme === "dark" ? "0.26" : "0.85"}
            />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heroPrismRight" cx="88%" cy="28%" r="42%">
            <stop
              offset="0%"
              stopColor={theme === "dark" ? "#0284C7" : "#E0F2FE"}
              stopOpacity={theme === "dark" ? "0.20" : "0.78"}
            />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="glassBaffleL" x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0%"
              stopColor={theme === "dark" ? "#3B82F6" : "#FFFFFF"}
              stopOpacity={theme === "dark" ? "0.14" : "0.9"}
            />
            <stop
              offset="100%"
              stopColor={theme === "dark" ? "#1E293B" : "#CBD5E1"}
              stopOpacity={theme === "dark" ? "0.02" : "0.18"}
            />
          </linearGradient>
          <linearGradient id="glassEdge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0" />
            <stop
              offset="50%"
              stopColor={theme === "dark" ? "#60A5FA" : "#1D4ED8"}
              stopOpacity={theme === "dark" ? "0.38" : "0.26"}
            />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Soft architectural side light washes — leaving upper center luminous and crisp */}
        <rect width="1440" height="860" fill="url(#heroPrismLeft)" />
        <rect width="1440" height="860" fill="url(#heroPrismRight)" />

        {/* Architectural drafting arcs & frosted glass baffles framing left/right flanks */}
        <g opacity={theme === "dark" ? "0.55" : "0.85"}>
          <path
            d="M-60 540 C 160 470, 320 340, 440 160"
            stroke="url(#glassEdge)"
            strokeWidth="1.2"
          />
          <path
            d="M1500 540 C 1280 470, 1120 340, 1000 160"
            stroke="url(#glassEdge)"
            strokeWidth="1.2"
          />
          {/* Left frosted glass architectural slab */}
          <path
            d="M-40 240 L 185 330 L 135 610 L -40 530 Z"
            fill="url(#glassBaffleL)"
            stroke={theme === "dark" ? "rgba(148,163,184,0.12)" : "rgba(148,163,184,0.22)"}
            strokeWidth="1"
          />
          {/* Right frosted glass architectural slab */}
          <path
            d="M1480 240 L 1255 330 L 1305 610 L 1480 530 Z"
            fill="url(#glassBaffleL)"
            stroke={theme === "dark" ? "rgba(148,163,184,0.12)" : "rgba(148,163,184,0.22)"}
            strokeWidth="1"
          />
          {/* Subtle architectural horizon datum line */}
          <line
            x1="0"
            y1="520"
            x2="1440"
            y2="520"
            stroke={theme === "dark" ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.05)"}
            strokeWidth="1"
          />
        </g>
      </svg>

      {/* 60fps HTML5 Signal Trajectory Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Micro fractal grain overlay to prevent gradient banding */}
      <div className="grain-overlay absolute inset-0" />
    </div>
  );
}
