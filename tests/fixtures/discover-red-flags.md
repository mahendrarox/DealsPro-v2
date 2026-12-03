# TEST-ONLY fixture: invented merchants with nonempty red flags (Issue #44). Not production data.

Area: Texas > Dallas-Fort Worth Metroplex > Frisco. Cuisine: Indian.
Ranking (in order): no red flags first; takeout fit yes before no; higher rating; higher review volume; alphabetical by name.

| # | Name | Cuisine | Rating | Reviews | Takeout fit | Red flags | Reason to talk to them |
|---|------|---------|--------|---------|-------------|-----------|------------------------|
| 1 | Fixture Clean Kitchen | Indian | 4.6 ([source](https://example.test/clean)) | 120 ([source](https://example.test/clean)) | Yes: Offers pickup ([source](https://example.test/clean/takeout)) | None found | Tidy fixture entry with no flags ([source](https://example.test/clean/why)) |
| 2 | Fixture Flagged Grill | Indian | 4.0 ([source](https://example.test/flagged)) | 80 ([source](https://example.test/flagged)) | No: Dine-in only ([source](https://example.test/flagged/takeout)) | Health inspection score 71 in 2026 ([source](https://example.test/flagged/health)); Owner dispute reported ([source](https://example.test/flagged/dispute-2026)); Closed Mondays without notice ([source](https://example.test/flagged/hours)) | Busy lunch crowd ([source](https://example.test/flagged/why)) |
| 3 | Fixture Single Flag Cafe | Indian | 3.8 ([source](https://example.test/single)) | 40 ([source](https://example.test/single)) | Yes: Takeout window ([source](https://example.test/single/takeout)) | Recent recall notice ([source](https://example.test/single/recall)) | Quick service ([source](https://example.test/single/why)) |
