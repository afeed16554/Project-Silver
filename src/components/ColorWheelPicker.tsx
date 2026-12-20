import { useEffect, useRef, useState } from 'react';
import {
  getHsvTriangleVertices,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  hsvToTrianglePoint,
  trianglePointToSv,
} from '../utils/colorWheel';

export type ColorWheelMode = 'square' | 'triangle';

/**
 * Professional native-canvas HSV Square (Hue Ring + Sat/Val Square) and
 * Triangle (Hue Ring + Inscribed Equilateral Triangle) color wheel picker.
 */
export function ColorWheelPicker({
  color,
  wheelMode,
  onChangeMode,
  onChangeColor,
}: {
  color: string;
  wheelMode: ColorWheelMode;
  onChangeMode: (mode: ColorWheelMode) => void;
  onChangeColor: (hex: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragZoneRef = useRef<'none' | 'hue' | 'sv'>('none');
  const [hsv, setHsv] = useState(() => hexToHsv(color));

  // Sync external color updates (Hex/RGB/swatch clicks) without resetting hue on black/white
  useEffect(() => {
    const next = hexToHsv(color);
    setHsv((prev) => ({
      h: next.s < 0.01 ? prev.h : next.h,
      s: next.s,
      v: next.v,
    }));
  }, [color]);

  const size = 236;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 108;
  const innerR = 88;
  const sqHalf = Math.floor((innerR - 9) * Math.SQRT1_2);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // 1. Crisp 360-degree Hue Ring
    const ringMidR = (outerR + innerR) / 2;
    const ringW = outerR - innerR;
    for (let deg = 0; deg < 360; deg += 2) {
      const a0 = ((deg - 1) * Math.PI) / 180;
      const a1 = ((deg + 2) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(cx, cy, ringMidR, a0, a1);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = ringW;
      ctx.stroke();
    }

    // Subtle inner/outer hairlines for crisp separation on dark glass
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.stroke();

    // Hue thumb indicator on ring
    const hueRad = (hsv.h * Math.PI) / 180;
    const htx = cx + Math.cos(hueRad) * ringMidR;
    const hty = cy + Math.sin(hueRad) * ringMidR;
    ctx.beginPath();
    ctx.arc(htx, hty, ringW * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = hsvToHex(hsv.h, 1, 1);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    if (wheelMode === 'square') {
      // 2A. Inscribed HSV Square (x: Saturation, y: Value)
      const x0 = cx - sqHalf;
      const y0 = cy - sqHalf;
      const sqSize = sqHalf * 2;
      ctx.fillStyle = hsvToHex(hsv.h, 1, 1);
      ctx.fillRect(x0, y0, sqSize, sqSize);

      const whiteGrad = ctx.createLinearGradient(x0, y0, x0 + sqSize, y0);
      whiteGrad.addColorStop(0, '#FFFFFF');
      whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = whiteGrad;
      ctx.fillRect(x0, y0, sqSize, sqSize);

      const blackGrad = ctx.createLinearGradient(x0, y0, x0, y0 + sqSize);
      blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
      blackGrad.addColorStop(1, '#000000');
      ctx.fillStyle = blackGrad;
      ctx.fillRect(x0, y0, sqSize, sqSize);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, y0, sqSize, sqSize);

      // SV thumb
      const sx = x0 + hsv.s * sqSize;
      const sy = y0 + (1 - hsv.v) * sqSize;
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fillStyle = hsvToHex(hsv.h, hsv.s, hsv.v);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 8.2, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.stroke();
    } else {
      // 2B. Inscribed HSV Equilateral Triangle (Procreate / Infinite Painter style)
      const triR = innerR - 4;
      const verts = getHsvTriangleVertices(cx, cy, triR, hsv.h);

      // Rasterize smooth triangle into offscreen pixel buffer
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const octx = off.getContext('2d');
      if (octx) {
        const img = octx.createImageData(size, size);
        const data = img.data;
        const minX = Math.max(0, Math.floor(Math.min(verts.pHue.x, verts.pWhite.x, verts.pBlack.x) - 1));
        const maxX = Math.min(size - 1, Math.ceil(Math.max(verts.pHue.x, verts.pWhite.x, verts.pBlack.x) + 1));
        const minY = Math.max(0, Math.floor(Math.min(verts.pHue.y, verts.pWhite.y, verts.pBlack.y) - 1));
        const maxY = Math.min(size - 1, Math.ceil(Math.max(verts.pHue.y, verts.pWhite.y, verts.pBlack.y) + 1));

        const { pHue: A, pWhite: B, pBlack: C } = verts;
        const denom = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y) || 1;
        for (let py = minY; py <= maxY; py++) {
          for (let px = minX; px <= maxX; px++) {
            const wA = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / denom;
            const wB = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / denom;
            const wC = 1 - wA - wB;
            if (wA < -0.01 || wB < -0.01 || wC < -0.01) continue;
            const cA = Math.max(0, wA);
            const cB = Math.max(0, wB);
            const cC = Math.max(0, wC);
            const sum = cA + cB + cC || 1;
            const nA = cA / sum;
            const nB = cB / sum;
            const v = Math.max(0, Math.min(1, nA + nB));
            const s = v <= 1e-5 ? 0 : Math.max(0, Math.min(1, nA / v));
            const rgb = hsvToRgb(hsv.h, s, v);
            const idx = (py * size + px) * 4;
            data[idx] = rgb.r;
            data[idx + 1] = rgb.g;
            data[idx + 2] = rgb.b;
            data[idx + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(off, 0, 0);
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.closePath();
        ctx.stroke();
      }

      // SV thumb inside triangle
      const pt = hsvToTrianglePoint(verts, hsv.s, hsv.v);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = hsvToHex(hsv.h, hsv.s, hsv.v);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 8.2, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.stroke();
    }
  }, [hsv, innerR, outerR, sqHalf, wheelMode]);

  const applyPointer = (e: React.PointerEvent<HTMLCanvasElement>, initialDown: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * size;
    const py = ((e.clientY - rect.top) / rect.height) * size;
    const dist = Math.hypot(px - cx, py - cy);

    if (initialDown) {
      if (dist >= innerR - 6 && dist <= outerR + 8) {
        dragZoneRef.current = 'hue';
      } else {
        dragZoneRef.current = 'sv';
      }
    }

    if (dragZoneRef.current === 'hue') {
      const deg = ((Math.atan2(py - cy, px - cx) * 180) / Math.PI + 360) % 360;
      const next = { ...hsv, h: deg };
      setHsv(next);
      onChangeColor(hsvToHex(next.h, next.s, next.v));
    } else if (dragZoneRef.current === 'sv') {
      if (wheelMode === 'square') {
        const x0 = cx - sqHalf;
        const y0 = cy - sqHalf;
        const sqSize = sqHalf * 2;
        const s = Math.max(0, Math.min(1, (px - x0) / sqSize));
        const v = Math.max(0, Math.min(1, 1 - (py - y0) / sqSize));
        const next = { ...hsv, s, v };
        setHsv(next);
        onChangeColor(hsvToHex(next.h, next.s, next.v));
      } else {
        const verts = getHsvTriangleVertices(cx, cy, innerR - 4, hsv.h);
        const { s, v } = trianglePointToSv(verts, px, py);
        const next = { ...hsv, s, v };
        setHsv(next);
        onChangeColor(hsvToHex(next.h, next.s, next.v));
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="grid grid-cols-2 w-full p-0.5 rounded-full bg-white/[0.05] border border-white/10">
        {(['square', 'triangle'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChangeMode(m)}
            className={`py-1 rounded-full font-label text-[11px] capitalize transition-colors ${
              wheelMode === m
                ? 'bg-dark-surface-container-highest text-dark-primary shadow-xs'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            {m === 'square' ? 'Square Wheel' : 'Triangle Wheel'}
          </button>
        ))}
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          applyPointer(e, true);
        }}
        onPointerMove={(e) => {
          if (dragZoneRef.current !== 'none') applyPointer(e, false);
        }}
        onPointerUp={(e) => {
          dragZoneRef.current = 'none';
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {}
        }}
        onPointerCancel={() => {
          dragZoneRef.current = 'none';
        }}
        className="w-[236px] h-[236px] touch-none cursor-crosshair select-none"
      />
    </div>
  );
}
