import { LoginForm } from "@/components/login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/") ? params.next : "/dashboard";

  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="mb-8 text-center">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-900">
          Spending Tracker
        </h1>
        <p className="mt-2 text-sm text-zinc-600">Sign in with your password</p>
      </div>
      {params.error ? (
        <p className="mb-4 w-full max-w-sm rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {params.error}
        </p>
      ) : null}
      <LoginForm nextPath={nextPath} />
    </main>
  );
}
