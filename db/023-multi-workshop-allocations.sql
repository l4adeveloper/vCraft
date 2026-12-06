-- Phương án BQL đề xuất cần khách chấp nhận trước khi sản xuất.
ALTER TABLE quotes ADD COLUMN allocation_plan BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE quotes DROP CONSTRAINT quotes_flow_state_check;
ALTER TABLE quotes ADD CONSTRAINT quotes_flow_state_check CHECK (
  (flow_state IS NULL AND accepted_invitation_id IS NULL AND NOT allocation_plan)
  OR (flow_state IN ('draft', 'sent', 'bidding') AND accepted_invitation_id IS NULL
    AND (flow_state <> 'draft' OR NOT allocation_plan))
  OR (flow_state IN ('accepted', 'in-production', 'delivered') AND (
    (accepted_invitation_id IS NOT NULL AND NOT allocation_plan)
    OR (accepted_invitation_id IS NULL AND allocation_plan)
  ))
);

CREATE TABLE quote_assignments (
  quote_id UUID NOT NULL,
  invitation_id UUID NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 1000000),
  unit_price INTEGER NOT NULL CHECK (unit_price BETWEEN 1 AND 1000000000),
  completion_date DATE NOT NULL,
  offer_version INTEGER NOT NULL CHECK (offer_version >= 0),
  state TEXT NOT NULL DEFAULT 'proposed'
    CHECK (state IN ('proposed', 'accepted', 'in-production', 'delivered')),
  delivered_at TIMESTAMPTZ,
  PRIMARY KEY (quote_id, invitation_id),
  FOREIGN KEY (quote_id, invitation_id) REFERENCES quote_invitations (quote_id, id) ON DELETE CASCADE,
  CHECK ((state = 'delivered') = (delivered_at IS NOT NULL))
);
CREATE INDEX quote_assignments_delivered ON quote_assignments (delivered_at) WHERE state = 'delivered';

-- Tiến độ của phần việc thuộc riêng từng xưởng; các mốc cũ giữ nguyên.
ALTER TABLE quote_progress ADD COLUMN invitation_id UUID,
  ADD CONSTRAINT quote_progress_invitation_fk FOREIGN KEY (quote_id, invitation_id)
    REFERENCES quote_invitations (quote_id, id) ON DELETE CASCADE;
