ALTER TABLE quotes
  DROP CONSTRAINT quotes_flow_state_check,
  ADD CONSTRAINT quotes_flow_state_check CHECK (
    CASE
      WHEN flow_state IS NULL OR flow_state = 'draft'
        THEN accepted_invitation_id IS NULL AND NOT allocation_plan
      WHEN flow_state IN ('sent', 'bidding')
        THEN accepted_invitation_id IS NULL
      WHEN flow_state IN ('accepted', 'in-production', 'delivered')
        THEN (accepted_invitation_id IS NULL) = allocation_plan
      ELSE FALSE
    END
  );
