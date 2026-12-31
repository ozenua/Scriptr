import { Screen } from "~/components/screen";
import { WebOnly } from "~/components/web-only";

export default function Community() {
  return (
    <Screen>
      <WebOnly title="Community" path="/community" body="Groups, friends and shared challenges are coming to the app next. For now they're on the web, with the same account." />
    </Screen>
  );
}
