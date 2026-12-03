import { useLayoutEffect, useMemo, useState } from "react";
import { advanceChartSetup, type TrackedChartSetup } from "@/domain/chart-decision-cockpit";
import type { ChartContext } from "@/domain/chart-intelligence";

type Observation = {
  scope: string;
  track: TrackedChartSetup;
  showInAsk: boolean;
};

/** The parent chart owns the observation even when one of its views is hidden. */
export function useChartSetupObservation(
  context: ChartContext, owner: string | null, marketReady: boolean, askVisible: boolean,
) {
  const { symbol, interval, asOf, result, replaying } = context;
  const scope = JSON.stringify([symbol, interval, owner]);
  const [observation, setObservation] = useState<Observation | null>(null);
  const current = observation?.scope === scope ? observation : null;
  const track = current?.track;
  const review = useMemo(() => track && !replaying
    ? advanceChartSetup(track, { symbol, interval, asOf, result, replaying }, marketReady)
    : null, [track, symbol, interval, asOf, result, replaying, marketReady]);
  const reviewedTrack = review?.track;
  const showInAsk = !!current?.showInAsk && askVisible && !replaying;

  useLayoutEffect(() => {
    if (!observation) return;
    if (!current) {
      setObservation(previous => previous === observation ? null : previous);
      return;
    }
    const track = reviewedTrack ?? current.track;
    if (track !== current.track || current.showInAsk !== showInAsk) {
      setObservation(previous => previous === current ? { ...current, track, showInAsk } : previous);
    }
  }, [observation, current, reviewedTrack, showInAsk]);

  function setTrack(track: TrackedChartSetup | null) {
    if (replaying || (track && (track.symbol !== symbol || track.interval !== interval))) return;
    setObservation(track ? { scope, track, showInAsk: false } : null);
  }

  function openInAsk() {
    if (!review) return false;
    setObservation(previous => previous?.scope === scope && !previous.showInAsk
      ? { ...previous, showInAsk: true }
      : previous);
    return true;
  }

  return { review, askReview: showInAsk ? review : null, setTrack, openInAsk };
}
