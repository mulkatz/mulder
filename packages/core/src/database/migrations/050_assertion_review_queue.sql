-- Enrich creates pending assertion_classification artifacts, but no queue listed them.
INSERT INTO review_queues (queue_key, name, artifact_types, priority_rules)
VALUES (
  'assertion_classifications',
  'Assertion classifications',
  ARRAY['assertion_classification'],
  '{"default_statuses":["pending"]}'::jsonb
)
ON CONFLICT (queue_key) DO NOTHING;
