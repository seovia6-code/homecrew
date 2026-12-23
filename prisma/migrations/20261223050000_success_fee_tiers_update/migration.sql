-- Success fee bands: £1–£100 = £2, £101–£1,000 = £10 (higher bands unchanged).
UPDATE "pricing_config"
SET "successFeeTiers" = '[
  {"min":1,"max":100,"fee":2},
  {"min":101,"max":1000,"fee":10},
  {"min":1001,"max":5000,"fee":25},
  {"min":5001,"max":10000,"fee":50},
  {"min":10001,"max":25000,"fee":100},
  {"min":25001,"max":null,"fee":250}
]'::jsonb
WHERE "successFeeTiers" IS NOT NULL;
