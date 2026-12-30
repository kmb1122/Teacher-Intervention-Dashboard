import { requireUser } from "@/lib/session";
import StudentsDashboard from "./components/studentsDashboard";

export default async function Home() {
  await requireUser();
  return <StudentsDashboard />;
}
