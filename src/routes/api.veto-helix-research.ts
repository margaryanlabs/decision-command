import {createFileRoute} from "@tanstack/react-router";
import {handleHelixResearchQaRead} from "@/lib/veto-helix-research-host.server";
// Local QA only; production returns 404 even if the host flags are present.
export const Route=createFileRoute("/api/veto-helix-research")({
 server:{handlers:{GET:({request})=>handleHelixResearchQaRead(request)}},
});
