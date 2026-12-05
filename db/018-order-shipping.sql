ALTER TABLE quotes
  DROP CONSTRAINT quotes_flow_state_check,
  ADD CONSTRAINT quotes_flow_state_check CHECK (
    (flow_state IS NULL AND accepted_invitation_id IS NULL)
    OR (flow_state IS NOT NULL AND (
      (flow_state IN ('draft', 'sent', 'bidding') AND accepted_invitation_id IS NULL)
      OR (flow_state IN ('accepted', 'in-production', 'shipping', 'delivered') AND accepted_invitation_id IS NOT NULL)
    ))
  );

ALTER TABLE retail_orders
  DROP CONSTRAINT retail_orders_status_check,
  DROP CONSTRAINT retail_orders_check,
  ADD CONSTRAINT retail_orders_status_check CHECK (
    status IN ('placed', 'confirmed', 'in-production', 'shipping', 'delivered', 'declined', 'cancelled')
  ),
  ADD CONSTRAINT retail_orders_completion_date_check CHECK (
    status NOT IN ('confirmed', 'in-production', 'shipping', 'delivered') OR completion_date IS NOT NULL
  );
