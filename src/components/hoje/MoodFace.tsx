/** Tons sem julgamento: nenhum rosto usa vermelho. Na mesa, todos ficam no mesmo amarelo (styles/mesa.css). */
const FACE_TONES = [
  { fill: "var(--wf-indigo-50)", ink: "var(--wf-indigo-500)" },
  { fill: "var(--wf-violet-50)", ink: "var(--wf-violet-600)" },
  { fill: "var(--wf-surface-2)", ink: "var(--wf-text-muted)" },
  { fill: "var(--wf-mint-100)", ink: "var(--wf-green-600)" },
  { fill: "var(--wf-mint-200)", ink: "var(--wf-green-700)" },
];

/** Rosto desenhado: a boca vai de triste (1) a sorrindo (5). */
export function MoodFace({ rating, size = 40 }: { rating: number; size?: number }) {
  const tone = FACE_TONES[Math.min(5, Math.max(1, rating)) - 1];
  const curve = (rating - 3) * 4;
  return (
    <svg className="mood-art" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill={tone.fill} stroke={tone.ink} strokeWidth="1.5" />
      <circle cx="14" cy="16" r="2" fill={tone.ink} />
      <circle cx="26" cy="16" r="2" fill={tone.ink} />
      <path
        d={`M12 ${26 - curve / 2} Q20 ${26 + curve} 28 ${26 - curve / 2}`}
        fill="none"
        stroke={tone.ink}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
