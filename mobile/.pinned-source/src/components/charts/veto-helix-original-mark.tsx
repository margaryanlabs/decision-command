/** Original HELIX vertical intertwined-strand identity, reconstructed from
 * HELIX_Instagram_Profile_1080.png (approved November 19 2026).
 * Pure vector for sharp mobile rendering; decorative, not a market graphic. */
export function VetoHelixOriginalMark() {
  const rungs = [
    [59,84,168],[70,75,179],[82,68,185],
    [147,72,179],[158,67,185],[170,65,181],
    [235,71,182],[246,64,185],[258,65,181],
    [322,71,181],[335,66,185],[348,69,178],
  ] as const;
  return <svg className="vl-helix-original-mark" viewBox="0 0 245 410" role="img"
    aria-label="HELIX — original burgundy and white double-strand symbol"
    focusable="false">
    <g className="vl-helix-mark-rungs" stroke="#77717a" strokeWidth="1.7" opacity=".42">
      {rungs.map(([y,x1,x2]) => <line key={y} x1={x1} x2={x2} y1={y} y2={y}/>)}
    </g>
    <path className="vl-helix-mark-red"
      d="M124 20 C207 47 216 73 180 93 C137 118 56 130 52 161
         C48 191 113 207 161 228 C212 249 210 278 176 296
         C135 318 55 327 52 353 C49 377 95 391 108 399"
      fill="none" stroke="#801E34" strokeWidth="9.5" strokeLinecap="round"/>
    <path className="vl-helix-mark-white"
      d="M124 20 C47 46 28 75 65 97 C105 121 192 137 191 163
         C190 190 126 209 79 230 C34 252 38 278 72 296
         C114 318 187 327 190 351 C192 377 152 391 140 399"
      fill="none" stroke="#F5F5F6" strokeWidth="9.5" strokeLinecap="round"/>
  </svg>;
}
