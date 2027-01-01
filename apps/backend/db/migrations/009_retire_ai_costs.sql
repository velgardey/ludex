-- A title chat keeps a short-lived request ID for concurrency and replay
-- protection without persisting the user's question or Luna's reply.
ALTER TABLE assistant_requests ALTER COLUMN user_message_id DROP NOT NULL;
ALTER TABLE assistant_requests ADD CONSTRAINT assistant_message_or_title
    CHECK (user_message_id IS NOT NULL OR starts_with(request_id, 'title-chat:'));
CREATE INDEX assistant_requests_recent_idx ON assistant_requests(conversation_id, created_at);
DROP TABLE assistant_budget_reservations, assistant_budget_windows, assistant_monthly_usage;
