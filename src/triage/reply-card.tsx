/** @jsxImportSource chat */

import {
  Actions,
  Button,
  Card,
  CardText as Text,
  Divider,
  Field,
  Fields,
} from "chat";

import { TRIAGE_ACTION_IDS } from "./constants";
import type { TriageThreadState } from "./types";

export function renderTriageReply(
  state: TriageThreadState,
  isUpdate: boolean,
) {
  const title = isUpdate ? "Support triage updated" : "Support triage ready";
  const labels =
    state.labels.length > 0 ? state.labels.join(", ") : "none";

  return (
    <Card title={title}>
      <Text>{state.summary}</Text>
      <Fields>
        <Field label="Case" value={state.caseId} />
        <Field label="Status" value={state.status} />
        <Field label="Category" value={state.category} />
        <Field label="Priority" value={state.priority} />
      </Fields>
      <Divider />
      <Text>Labels: {labels}</Text>
      <Text>Next action: {state.nextAction}</Text>
      <Actions>
        <Button id={TRIAGE_ACTION_IDS.humanReview} style="primary">
          Hand off to human
        </Button>
        <Button id={TRIAGE_ACTION_IDS.close} style="danger">
          Close triage
        </Button>
      </Actions>
    </Card>
  );
}
