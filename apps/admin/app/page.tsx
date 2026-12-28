import Link from "next/link";
import { redirect } from "next/navigation";
import LoginForm from "@/components/auth/LoginForm";
import { DEFAULT_ADMIN_HOME, sanitizeNextPath } from "@/lib/auth";
import { getAdminSession } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function Home({ searchParams }: HomePageProps) {
  const session = await getAdminSession();
  if (session) {
    redirect(DEFAULT_ADMIN_HOME);
  }

  const resolvedParams = await searchParams;
  const rawNext = Array.isArray(resolvedParams.next)
    ? resolvedParams.next[0]
    : resolvedParams.next;
  const nextPath = sanitizeNextPath(rawNext);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-zinc-950 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-blue-500/10 blur-[120px] mix-blend-multiply"></div>
        <div className="absolute top-[60%] -right-[10%] w-[40%] h-[40%] rounded-full bg-purple-500/10 blur-[120px] mix-blend-multiply"></div>
      </div>

      <main className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-8 z-10">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-800 mb-6">
            <svg
              className="w-8 h-8 text-blue-600 dark:text-blue-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            RoamCeylon Admin
          </h1>
          <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
            Sign in with your administrator account to access the dashboard.
          </p>
        </div>

        <LoginForm nextPath={nextPath} />

        <div className="mt-6 pt-6 border-t border-zinc-200 dark:border-zinc-800 text-center">
          <Link
            href="/privacy-policy"
            className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 underline underline-offset-4 transition-colors"
          >
            Privacy Policy &amp; Google Play Data Safety
          </Link>
        </div>
      </main>
    </div>
  );
}
