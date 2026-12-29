import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/session";

const linkClass =
  "transition hover:text-teal-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300";

async function Navbar() {
  const user = await getCurrentUser();
  const links =
    user && !user.mustChangePassword
      ? [
          { href: "/", label: "Students" },
          { href: "/classes", label: "Classes" },
          ...(user.role === "admin"
            ? [{ href: "/admin", label: "Administration" }]
            : []),
          { href: "/account", label: "Account" },
        ]
      : [];

  return (
    <nav className="border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-base font-bold tracking-tight sm:text-lg">
          Teacher Dashboard
        </Link>
        {user && (
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-white">
            <li className="text-slate-300">{user.name}</li>
            {links.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className={linkClass}>
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <form action={logoutAction}>
                <button type="submit" className={`cursor-pointer ${linkClass}`}>
                  Log out
                </button>
              </form>
            </li>
          </ul>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
