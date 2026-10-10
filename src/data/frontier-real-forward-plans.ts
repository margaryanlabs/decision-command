/** Unreviewed private GitHub scientific precommitment, NOT the public evidence ledger. */
export const stagedRealForwardPlans = {
  "title": "Real-market preregistration",
  "evidenceClass": "PRIVATE_GITHUB_PREREGISTRATION_NOT_PUBLIC_RESULT",
  "sourceCommit": "14107b2af8637d25f1eeaa172c304e843dd69a2c",
  "independentTimestampAttested": false,
  "verifiedDiscoveries": 0,
  "productionTradingAuthority": "BLOCKED",
  "dataStatus": "OBSERVED_HISTORICAL_BARS_ONLY_NO_FUTURE_LABELS",
  "plans": [
    {
      "symbol": "BTCUSDT",
      "planSha256": "0a503fdd8e2e0570d001e0d195823e1861472066300cb7227ff7a3a4154a376f",
      "trainingDataSha256": "dc6d5ae758d8ee668e6978b0f005e080467c60b4844fe141f57d1394b6a63cc8",
      "trainingBars": 999,
      "frozenAtUtc": "2026-10-10T18:19:20.671Z",
      "holdoutStartUtc": "2026-10-11T18:30:00.000Z",
      "firstEligibleResultUtc": "2026-10-12T18:45:00.000Z",
      "horizonBars": 96,
      "resultsAvailable": false
    },
    {
      "symbol": "ETHUSDT",
      "planSha256": "c237502db53f68364b0c6bd70f269d1e21d101df76f402b4fdcabd40bc2be096",
      "trainingDataSha256": "98584f76dcfc0bc4f5c718f7b8ce3d293903ca0ee33626088b8daba9a5421699",
      "trainingBars": 999,
      "frozenAtUtc": "2026-10-10T18:19:20.671Z",
      "holdoutStartUtc": "2026-10-11T18:30:00.000Z",
      "firstEligibleResultUtc": "2026-10-12T18:45:00.000Z",
      "horizonBars": 96,
      "resultsAvailable": false
    },
    {
      "symbol": "SOLUSDT",
      "planSha256": "cc3227d439839cebec83d9f8ffd7e91309dfea551c1672cef444bc1d7136385c",
      "trainingDataSha256": "ae92ccde05a72cb1a330670dede95658b7647fa3d4f0dbeafad1a4fc0dc563ed",
      "trainingBars": 999,
      "frozenAtUtc": "2026-10-10T18:19:20.671Z",
      "holdoutStartUtc": "2026-10-11T18:30:00.000Z",
      "firstEligibleResultUtc": "2026-10-12T18:45:00.000Z",
      "horizonBars": 96,
      "resultsAvailable": false
    }
  ]
} as const;
