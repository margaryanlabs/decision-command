import React from "react";
import { createRoot } from "react-dom/client";
import { VetoHelixDecisionTheatre } from "../../src/components/charts/veto-helix-decision-theatre";
const lang = new URLSearchParams(location.search).get("lang")==="ru";
document.documentElement.lang=lang?"ru":"en";
createRoot(document.getElementById("root")!).render(<main className="vl-flagship"><VetoHelixDecisionTheatre ru={lang}/></main>);
