# Runtime integration note

V191 deliberately avoids importing heavyweight third-party model packages into the core worker. The runtime integration point is `multimodel_runtime_loop(pool, input_loader=...)`. A canonical loader must be built from already-versioned VETO evidence plus optional endpoint results before starting the loop. If no optional provider is enabled, VETO core behavior is unchanged.
