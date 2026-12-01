import {createRoot} from "react-dom/client";
import {VetoAiDialogue} from "../../src/components/ai/veto-ai-dialogue";
const locale=new URLSearchParams(location.search).get("lang");
createRoot(document.getElementById("root")!).render(<VetoAiDialogue ru={locale==="ru"} initialAsset="BTCUSDT"/>);
