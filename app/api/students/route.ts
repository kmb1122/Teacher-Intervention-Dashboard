import { getStudents } from "@/lib/queries";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) {
    return Response.json({ error: "Sign in first" }, { status: 401 });
  }
  return Response.json({ students: await getStudents(user) });
}
