import { Screen } from "~/components/screen";
import { WebOnly } from "~/components/web-only";

export default function Progress() {
  return (
    <Screen>
      <WebOnly title="Progress" path="/progress" body="Your streak, study activity and badges are coming to the app next. Every note you write here already counts toward them." />
    </Screen>
  );
}
