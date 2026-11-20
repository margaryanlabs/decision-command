import { definePlugin } from "nitro";
import { startChartsPaperResearch } from "../src/lib/charts-paper-research.server";

export default definePlugin(() => startChartsPaperResearch());
