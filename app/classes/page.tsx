import { requireUser } from "@/lib/session";
import ClassList from "../components/classList";

export default async function ClassesPage() {
  await requireUser();
  return <ClassList />;
}
