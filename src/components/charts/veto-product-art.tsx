import "./veto-product-motion.css";

export function VetoProductArt({ kind }: {
  kind: "field" | "helix" | "lanes" | "eye" | "layers" | "network";
}) {
  return <svg className="vi-product-art" data-art={kind} viewBox="0 0 600 300"
    preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    {kind === "field" && <>
      <g className="vi-art-grid">
        <path d="M0 55H600M0 105H600M0 155H600M0 205H600M0 255H600M50 0V300M100 0V300M150 0V300M200 0V300M250 0V300M300 0V300M350 0V300M400 0V300M450 0V300M500 0V300M550 0V300"/>
      </g>
      <g className="vi-art-contour">
        {Array.from({ length: 13 }, (_, i) =>
          <path key={i} transform={`translate(0 ${i * 11})`}
            d="M-30 161C34 159 88 210 157 174S243 70 314 104S405 178 472 117S520 35 628 58"/>)}
      </g>
      <path className="vi-art-trace" pathLength="1" d="M-30 161C34 159 88 210 157 174S243 70 314 104S405 178 472 117S520 35 628 58"/>
      <g className="vi-art-nodes"><path d="M314 78v52m-26-26h52m158-51v44m-22-22h44"/><circle cx="314" cy="104" r="4"/><circle cx="498" cy="75" r="3"/></g>
    </>}
    {kind === "helix" && <>
      <g className="vi-art-grid"><path d="M12 150H588M12 65H588M12 235H588M30 35V265M160 35V265M300 35V265M440 35V265M570 35V265"/></g>
      <g className="vi-art-contour">
        <path d="M95 102v96m30-118v140m35-166v192m35-166v140m30-118v96m130-96v96m30-118v140m35-166v192m35-166v140m30-118v96"/>
        <path transform="translate(0 8)" d="M30 150C83 150 105 54 160 54S236 150 290 150 365 246 420 246 498 150 570 150M30 150C83 150 105 246 160 246S236 150 290 150 365 54 420 54 498 150 570 150"/>
        <path transform="translate(0 -8)" d="M30 150C83 150 105 54 160 54S236 150 290 150 365 246 420 246 498 150 570 150M30 150C83 150 105 246 160 246S236 150 290 150 365 54 420 54 498 150 570 150"/>
      </g>
      <path className="vi-art-trace" pathLength="1" d="M30 150C83 150 105 54 160 54S236 150 290 150 365 246 420 246 498 150 570 150"/>
      <path className="vi-art-secondary" d="M30 150C83 150 105 246 160 246S236 150 290 150 365 54 420 54 498 150 570 150"/>
      <g className="vi-art-nodes"><circle cx="160" cy="54" r="4"/><circle cx="290" cy="150" r="4"/><circle cx="420" cy="246" r="4"/></g>
    </>}
    {kind === "lanes" && <>
      <g className="vi-art-grid"><path d="M40 75H560M40 150H560M40 225H560M80 50V250M200 50V250M330 50V250M460 50V250M550 50V250"/></g>
      <path className="vi-art-secondary" d="M80 150H200L275 225H550" strokeDasharray="5 6"/>
      <path className="vi-art-trace" pathLength="1" d="M80 150H200L275 75H550"/>
      <g className="vi-art-contour"><path d="M92 164H196L270 239H535M92 136H196L270 61H535"/><rect x="311" y="56" width="38" height="38" rx="7"/><rect x="441" y="206" width="38" height="38" rx="7"/></g>
      <g className="vi-art-nodes"><circle cx="80" cy="150" r="5"/><circle cx="330" cy="75" r="5"/><circle cx="550" cy="75" r="5"/><circle cx="460" cy="225" r="5"/></g>
    </>}
    {kind === "eye" && <>
      <g className="vi-art-grid"><path d="M90 150H510M300 6V294M130 80H470M130 220H470"/></g>
      <g className="vi-art-contour"><ellipse cx="300" cy="150" rx="141" ry="129"/><ellipse cx="300" cy="150" rx="103" ry="129"/><ellipse cx="300" cy="150" rx="50" ry="129"/><ellipse cx="300" cy="150" rx="141" ry="47"/><ellipse cx="300" cy="150" rx="141" ry="93"/></g>
      <path className="vi-art-trace" pathLength="1" d="M177 181Q295 38 412 120Q320 229 235 215"/>
      <g className="vi-art-nodes"><circle cx="177" cy="181" r="4"/><circle cx="412" cy="120" r="4"/><circle cx="235" cy="215" r="4"/></g>
    </>}
    {kind === "layers" && <>
      <g className="vi-art-grid"><path d="M65 150H535M300 18V282M116 229L484 71M116 71L484 229"/></g>
      <g className="vi-art-contour"><path d="M108 170L300 253l192-83-192-83-192 83Z M108 190l192 83 192-83 M108 130l192 83 192-83 M108 110l192 83 192-83"/></g>
      <path className="vi-art-trace" pathLength="1" d="M108 107L300 190l192-83-192-83-192 83Z"/>
      <g className="vi-art-nodes"><circle cx="108" cy="107" r="4"/><circle cx="300" cy="190" r="4"/><circle cx="492" cy="107" r="4"/></g>
    </>}
    {kind === "network" && <>
      <g className="vi-art-grid"><path d="M45 58H555M45 150H555M45 242H555M140 32V268M230 32V268M300 32V268M370 32V268M460 32V268"/></g>
      <g className="vi-art-contour"><path d="M95 150H140L230 58l70 92 70 92 90-92h45M140 150l90 92 70-92 70-92 90 92M230 58h140m-140 184h140"/><circle cx="300" cy="150" r="32"/><circle cx="300" cy="150" r="59"/></g>
      <path className="vi-art-trace" pathLength="1" d="M140 150l90-92 70 92 70 92 90-92"/>
      <g className="vi-art-nodes"><circle cx="140" cy="150" r="5"/><circle cx="230" cy="58" r="5"/><circle cx="300" cy="150" r="5"/><circle cx="370" cy="242" r="5"/><circle cx="460" cy="150" r="5"/></g>
    </>}
  </svg>;
}
