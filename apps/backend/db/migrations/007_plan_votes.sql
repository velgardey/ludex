CREATE TABLE plan_votes (
  plan_id text NOT NULL,
  user_id text NOT NULL,
  title_id text NOT NULL,
  PRIMARY KEY (plan_id, user_id),
  FOREIGN KEY (plan_id, user_id) REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id, title_id) REFERENCES plan_candidates(plan_id, title_id) ON DELETE CASCADE
);
