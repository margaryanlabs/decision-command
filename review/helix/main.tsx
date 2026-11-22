/**
 * Isolated visual-review entry. Uses the production HELIX Nexus component
 * unchanged. No trading, account, billing or exchange API integration.
 */
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { VetoHelixIntelligenceNexus } from "../../src/components/charts/veto-helix-intelligence-nexus";
import { runHelixQaSelfTest } from "./selftest";
import baseStyles from "../../src/components/charts/veto-helix-intelligence-nexus.css?inline";
import premiumStyles from "../../src/components/charts/veto-helix-nexus-premium.css?inline";
import previewStyles from "./preview.css?inline";
import "./preview.css";

// QA-only: CSS is repeated inline because some content-extraction browsers
// disable remote stylesheet requests, making otherwise valid layouts appear
// 4800px tall. This does not change the production bundle.
const isolatedStyles=document.createElement("style");
isolatedStyles.dataset["helixInlineQa"]="true";
isolatedStyles.textContent=[baseStyles,premiumStyles,previewStyles].join("\n");
document.head.appendChild(isolatedStyles);

function Preview() {
  const [ru, setRu] = useState(false);
  return <main className="vi-platform-landing vl-flagship vn-isolated-review">
    <header className="vn-review-banner">
      <div><strong>VETO / HELIX NEXUS — INTERACTIVE QA</strong>
        <span>ISOLATED FEATURE PREVIEW · NOT PRODUCTION · NO LIVE MARKET DATA</span>
      </div>
      <div className="vn-review-tools">
        <button type="button" aria-label="English" aria-pressed={!ru}
          onClick={() => setRu(false)}>EN</button>
        <button type="button" aria-label="Русский" aria-pressed={ru}
          onClick={() => setRu(true)}>RU</button>
      </div>
    </header>
    <section className="vn-review-context" aria-label="Existing chart placement">
      <span>01 / EXISTING CHART SECTION (NOT MODIFIED)</span>
      <p>The production chart stays above HELIX. This area is only a placement reference in the isolated QA.</p>
    </section>
    <VetoHelixIntelligenceNexus ru={ru}/>
    <section className="vn-review-context" aria-label="Existing decision section placement">
      <span>03 / EXISTING PRODUCT SECTIONS (NOT MODIFIED)</span>
      <p>Other landing sections remain unchanged in the real site.</p>
    </section>
  </main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
if (new URLSearchParams(window.location.search).get("selftest") === "1") {
  // Run as soon as React commits the component, before content-extraction
  // browsers snapshot the initial client-rendered DOM.
  const root=document.getElementById("root")!;
  const observer=new MutationObserver(() => {
    if (!document.getElementById("inside-helix")) return;
    observer.disconnect();
    void runHelixQaSelfTest();
  });
  observer.observe(root,{childList:true,subtree:true});
}

